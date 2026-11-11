"""Read-only inventory and configuration checks for a repository snapshot."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.bundles import collect_source_files, extract_source_archive, source_digest


MANIFESTS = {
    "package.json": "JavaScript",
    "pyproject.toml": "Python",
    "requirements.txt": "Python",
    "go.mod": "Go",
    "Cargo.toml": "Rust",
    "pom.xml": "Java",
    "composer.json": "PHP",
}
LOCKFILES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "uv.lock", "poetry.lock", "Cargo.lock", "composer.lock"}


def audit_repository(root: Path) -> dict:
    files = collect_source_files(root)
    paths = [Path(name) for _, name in files]
    manifests = [path.as_posix() for path in paths if path.name in MANIFESTS]
    stacks = {MANIFESTS[path.name] for path in paths if path.name in MANIFESTS}
    lockfiles = [path.as_posix() for path in paths if path.name in LOCKFILES]
    findings = []
    for path in paths:
        if path.name in {".env", ".env.local", ".env.production"}:
            findings.append({
                "title": "Environment file included in source snapshot",
                "path": path.as_posix(),
                "next_action": "Review the file for credentials and move sensitive values to the deployment secret store.",
            })
    return {
        "schema_version": 1,
        "kind": "audit",
        "source_digest": source_digest(files),
        "stacks": sorted(stacks),
        "manifests": manifests,
        "lockfiles": lockfiles,
        "findings": findings,
        "coverage": {
            "repository_inventory": "assessed",
            "configuration": "partially_assessed",
            "authorization": "unassessed",
            "runtime": "unassessed",
            "dependency_advisories": "unassessed",
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("destination", type=Path, help="Fresh scratch directory inside the guest")
    args = parser.parse_args()
    args.destination.mkdir(mode=0o700, exist_ok=False)
    source = extract_source_archive(args.archive, args.destination)
    print(json.dumps(audit_repository(source), ensure_ascii=True))


if __name__ == "__main__":
    main()
