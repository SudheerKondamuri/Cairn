"""Safe source-bundle inspection for dynamic investigations and static audits."""

from __future__ import annotations

import hashlib
import os
import posixpath
import struct
import tarfile
from pathlib import Path, PurePosixPath
from typing import BinaryIO, Iterable


class BundleValidationError(ValueError):
    """Raised when a source bundle cannot be safely inspected or uploaded."""


class ArchiveTooLargeError(BundleValidationError):
    """Raised when compressed or expanded source exceeds permitted limits."""


MAX_ARCHIVE_COMPRESSED_BYTES = 10 * 1024 * 1024
MAX_SOURCE_BYTES = 250 * 1024 * 1024
MAX_SOURCE_FILES = 10_000
DIGEST_VERSION_LEGACY_V1 = "legacy-v1"
DIGEST_VERSION_FRAMED_V2 = "sha256-framed-v2"


def collect_source_files(root: str | os.PathLike[str]) -> list[tuple[Path, str]]:
    """Return regular files and relative POSIX names from a source directory."""

    base = Path(root).resolve()
    if not base.is_dir():
        raise BundleValidationError("source path must be a directory")
    files: list[tuple[Path, str]] = []
    total_bytes = 0
    for path in sorted(base.rglob("*")):
        if path.is_symlink():
            raise BundleValidationError(f"source symlink is not allowed: {path.relative_to(base)}")
        if not path.is_file():
            continue
        relative = path.relative_to(base).as_posix()
        # Generated Python caches, build artifacts, git internals, and package
        # trees are excluded to keep the bundle small and prevent tool exhaustion.
        parts = Path(relative).parts
        ignored_parts = {"__pycache__", ".git", "node_modules", ".next", ".venv", "venv", ".turbo", "dist", "build"}
        if any(p in ignored_parts for p in parts) or path.suffix == ".pyc":
            continue
        size = path.stat().st_size
        total_bytes += size
        files.append((path, relative))
        if len(files) > MAX_SOURCE_FILES:
            raise BundleValidationError("source bundle contains too many files")
        if total_bytes > MAX_SOURCE_BYTES:
            raise ArchiveTooLargeError("source bundle exceeds the size limit")
    if not files:
        raise BundleValidationError("source bundle contains no regular files")
    return files


def source_digest(files: Iterable[tuple[Path, str]]) -> str:
    """Hash relative names and bytes in stable order for legacy report identity."""

    digest = hashlib.sha256()
    for path, relative in sorted(files, key=lambda item: item[1]):
        digest.update(relative.encode("utf-8"))
        digest.update(b"\x00")
        digest.update(path.read_bytes())
        digest.update(b"\x00")
    return digest.hexdigest()


def framed_source_digest(files: Iterable[tuple[Path, str]]) -> str:
    """Length-prefixed unambiguous SHA-256 digest over normalized POSIX names and bytes."""

    digest = hashlib.sha256()
    normalized = sorted(
        ((posixpath.normpath(rel), Path(path)) for path, rel in files),
        key=lambda item: item[0].encode("utf-8"),
    )
    digest.update(b"cairn-source-v2\n")
    digest.update(struct.pack(">Q", len(normalized)))
    for rel, path in normalized:
        rel_bytes = rel.encode("utf-8")
        data = path.read_bytes()
        digest.update(struct.pack(">Q", len(rel_bytes)))
        digest.update(rel_bytes)
        digest.update(struct.pack(">Q", len(data)))
        digest.update(data)
    return digest.hexdigest()


def archive_file_sha256(path: str | os.PathLike[str]) -> str:
    """Streamed SHA-256 digest over the compressed archive bytes."""

    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def stream_bounded_to_file(
    stream: BinaryIO,
    destination: str | os.PathLike[str],
    *,
    max_bytes: int = MAX_ARCHIVE_COMPRESSED_BYTES,
) -> int:
    """Copy a binary stream to disk while counting exact bytes read."""

    dest = Path(destination)
    written = 0
    try:
        with dest.open("wb") as handle:
            while True:
                chunk = stream.read(65536)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    raise ArchiveTooLargeError("source archive exceeds the compressed size limit")
                handle.write(chunk)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    return written


def validate_source_archive(
    path: str | os.PathLike[str],
    *,
    max_compressed_bytes: int = MAX_ARCHIVE_COMPRESSED_BYTES,
) -> list[tarfile.TarInfo]:
    """Validate a tar archive without extracting or executing its contents."""

    archive = Path(path)
    if not archive.is_file():
        raise BundleValidationError("source archive must be a readable tar file")
    if archive.stat().st_size > max_compressed_bytes:
        raise ArchiveTooLargeError("source archive exceeds the compressed size limit")
    if not tarfile.is_tarfile(archive):
        raise BundleValidationError("source archive must be a readable tar file")

    members: list[tarfile.TarInfo] = []
    seen_paths: set[str] = set()
    file_paths: set[str] = set()
    dir_paths: set[str] = set()

    try:
        with tarfile.open(archive, "r:*") as stream:
            total = 0
            for member in stream:
                norm_path = _validate_member(member)
                if norm_path in seen_paths:
                    raise BundleValidationError(
                        f"source archive contains duplicate normalized path: {norm_path!r}"
                    )
                seen_paths.add(norm_path)
                parts = PurePosixPath(norm_path).parts
                for idx in range(1, len(parts)):
                    ancestor = "/".join(parts[:idx])
                    if ancestor in file_paths:
                        raise BundleValidationError(
                            f"source archive has file/directory collision at {ancestor!r}"
                        )
                    dir_paths.add(ancestor)
                if member.isfile():
                    if norm_path in dir_paths:
                        raise BundleValidationError(
                            f"source archive has file/directory collision at {norm_path!r}"
                        )
                    file_paths.add(norm_path)
                    total += member.size
                else:
                    if norm_path in file_paths:
                        raise BundleValidationError(
                            f"source archive has file/directory collision at {norm_path!r}"
                        )
                    dir_paths.add(norm_path)

                members.append(member)
                if len(members) > MAX_SOURCE_FILES or total > MAX_SOURCE_BYTES:
                    raise ArchiveTooLargeError("source archive exceeds the size or member limit")
    except BundleValidationError:
        raise
    except (OSError, tarfile.TarError) as exc:
        raise BundleValidationError("source archive cannot be read") from exc

    if not members or not file_paths:
        raise BundleValidationError("source archive is empty")
    return members


def extract_source_archive(
    archive: str | os.PathLike[str], destination: str | os.PathLike[str]
) -> Path:
    """Validate and extract a safe tar archive into a fresh directory."""

    members = validate_source_archive(archive)
    target = Path(destination).resolve()
    target.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:*") as stream:
        stream.extractall(target, members=members, filter="data")
    return target


def _validate_member(member: tarfile.TarInfo) -> str:
    if "\\" in member.name:
        raise BundleValidationError(f"archive member has an unsafe path: {member.name!r}")
    if member.issym() or member.islnk():
        raise BundleValidationError(f"archive links are not allowed: {member.name!r}")
    if not (member.isdir() or member.isfile()):
        raise BundleValidationError(
            f"archive member is not a regular file or directory: {member.name!r}"
        )
    raw = member.name.rstrip("/") if member.isdir() else member.name
    if not raw or raw.startswith("/"):
        raise BundleValidationError(f"archive member has an unsafe path: {member.name!r}")
    parts = raw.split("/")
    if any(part in {"", ".", ".."} for part in parts):
        raise BundleValidationError(f"archive member has an unsafe path: {member.name!r}")
    normalized = posixpath.normpath(raw)
    if normalized in {"", ".", ".."} or normalized.startswith("/"):
        raise BundleValidationError(f"archive member has an unsafe path: {member.name!r}")
    return normalized
