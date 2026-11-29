"""Deterministic read-only static source analyzer for Cairn application audits.

Every input file is parsed strictly as untrusted data. No repository scripts,
hooks, package managers, or network lookups run inside this module.
"""

from __future__ import annotations

import ast
import hashlib
import json
import os
import posixpath
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from core.bundles import (
    DIGEST_VERSION_FRAMED_V2,
    MAX_SOURCE_BYTES,
    MAX_SOURCE_FILES,
    framed_source_digest,
)
from core.redaction import redact_text

ANALYZER_BUILD = "cairn-static/1.1.0"
RULE_PROFILE_VERSION = "1.0"
MAX_FILE_PARSE_BYTES = 1 * 1024 * 1024
MAX_PERSISTED_FINDINGS = 500
MAX_EXCERPT_LINES = 6

V1_RULES = (
    "CFG-ENV-FILE",
    "SRC-FLASK-COOKIE",
    "SRC-EXPRESS-COOKIE",
    "CFG-TLS-VERIFY",
    "CFG-KEY-MATERIAL",
    "DEP-ADVISORY",
)

MANIFESTS = {
    "package.json": "JavaScript",
    "pyproject.toml": "Python",
    "requirements.txt": "Python",
    "go.mod": "Go",
    "Cargo.toml": "Rust",
    "pom.xml": "Java",
    "composer.json": "PHP",
}

LOCKFILES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "uv.lock",
    "poetry.lock",
    "Cargo.lock",
    "composer.lock",
}

EXTENSION_LANGUAGES = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".php": "PHP",
    ".rb": "Ruby",
}

IGNORED_DIRS = frozenset(
    {"__pycache__", ".git", "node_modules", ".next", ".venv", "venv", ".turbo", "dist", "build"}
)

OPERATIONAL_ENV_FILES = frozenset(
    {
        ".env",
        ".env.local",
        ".env.development",
        ".env.production",
        ".env.staging",
        ".env.prod",
        ".env.test",
    }
)

TEMPLATE_ENV_FILES = frozenset(
    {
        ".env.example",
        ".env.sample",
        ".env.template",
        ".env.dist",
        ".env.schema",
    }
)

FLASK_COOKIE_SETTINGS = ("SESSION_COOKIE_SECURE", "SESSION_COOKIE_HTTPONLY")
EXPRESS_COOKIE_KEYS = ("secure", "httpOnly")
REQUESTS_HTTP_FUNCS = frozenset({"get", "post", "put", "delete", "patch", "head", "options", "request"})
PRIVATE_KEY_HEADER_RE = re.compile(
    r"-----BEGIN ([A-Z0-9 ]*?PRIVATE KEY)-----"
)
REQ_EXACT_PIN_RE = re.compile(
    r"^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]+\])?\s*==\s*([A-Za-z0-9.+!_-]+)(?:\s*;.*)?$"
)

SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2, "informational": 3}
CONFIDENCE_ORDER = {"high": 0, "medium": 1, "low": 2}


@dataclass(frozen=True)
class SourceInventory:
    included_files: list[tuple[Path, str]]
    excluded_paths: list[dict[str, str]]
    oversized_paths: list[dict[str, Any]]
    languages: list[str]
    manifests: list[str]
    lockfiles: list[str]


def compute_finding_fingerprint(
    *,
    rule_id: str,
    rule_version: str,
    project_key: str,
    path: str,
    symbol: str,
    discriminator: str = "",
) -> tuple[int, str]:
    """Stable versioned fingerprint excluding line numbers, run IDs, and Git SHAs."""

    major = rule_version.split(".", 1)[0]
    norm_path = posixpath.normpath(path)
    parts = [
        "fp-v1",
        rule_id,
        major,
        project_key,
        norm_path,
        symbol,
        discriminator,
    ]
    raw = "\0".join(parts).encode("utf-8")
    return 1, hashlib.sha256(raw).hexdigest()


def _is_test_path(rel_path: str) -> bool:
    parts = tuple(p for p in rel_path.split("/") if p)
    name = parts[-1] if parts else ""
    return (
        any(p in {"tests", "test", "__tests__", "spec", "fixtures"} for p in parts[:-1])
        or name.startswith("test_")
        or name.endswith("_test.py")
        or ".test." in name
        or ".spec." in name
    )


def _walk_snapshot(root: Path) -> SourceInventory:
    included: list[tuple[Path, str]] = []
    excluded: list[dict[str, str]] = []
    oversized: list[dict[str, Any]] = []
    languages: set[str] = set()
    manifests: list[str] = []
    lockfiles: list[str] = []
    total_bytes = 0

    for current_root, dirs, filenames in os.walk(root):
        dirs.sort()
        kept_dirs: list[str] = []
        for dname in dirs:
            full_dir = Path(current_root) / dname
            rel_dir = full_dir.relative_to(root).as_posix()
            if full_dir.is_symlink():
                excluded.append({"path": rel_dir, "reason": "symlink_excluded"})
                continue
            if dname in IGNORED_DIRS:
                excluded.append({"path": rel_dir, "reason": f"generated_or_vendor_dir:{dname}"})
                continue
            kept_dirs.append(dname)
        dirs[:] = kept_dirs

        for fname in sorted(filenames):
            full_file = Path(current_root) / fname
            rel_file = full_file.relative_to(root).as_posix()
            if full_file.is_symlink() or not full_file.is_file():
                excluded.append({"path": rel_file, "reason": "non_regular_file"})
                continue
            if fname.endswith(".pyc"):
                excluded.append({"path": rel_file, "reason": "compiled_bytecode"})
                continue
            size = full_file.stat().st_size
            total_bytes += size
            if len(included) >= MAX_SOURCE_FILES or total_bytes > MAX_SOURCE_BYTES:
                raise ValueError("Source snapshot exceeds maximum file or byte bounds.")
            included.append((full_file, rel_file))
            if fname in MANIFESTS:
                manifests.append(rel_file)
                languages.add(MANIFESTS[fname])
            if fname in LOCKFILES:
                lockfiles.append(rel_file)
            ext = Path(fname).suffix.lower()
            if ext in EXTENSION_LANGUAGES:
                languages.add(EXTENSION_LANGUAGES[ext])
            if size > MAX_FILE_PARSE_BYTES:
                oversized.append({"path": rel_file, "size_bytes": size, "limit_bytes": MAX_FILE_PARSE_BYTES})

    return SourceInventory(
        included_files=included,
        excluded_paths=excluded,
        oversized_paths=oversized,
        languages=sorted(languages),
        manifests=sorted(manifests),
        lockfiles=sorted(lockfiles),
    )


def _snippet(lines: list[str], start: int, end: int) -> str:
    lo = max(1, start)
    hi = min(len(lines), max(lo, end), lo + MAX_EXCERPT_LINES - 1)
    chunk = [f"{idx}: {lines[idx - 1]}" for idx in range(lo, hi + 1)]
    return redact_text("\n".join(chunk))


def _bool_literal(node: ast.AST) -> bool | None:
    if isinstance(node, ast.Constant) and isinstance(node.value, bool):
        return node.value
    return None


def _extract_subscript_key(target: ast.AST) -> tuple[str | None, str | None]:
    if not isinstance(target, ast.Subscript):
        return None, None
    key_node = target.slice
    if not (isinstance(key_node, ast.Constant) and isinstance(key_node.value, str)):
        return None, None
    key_str = key_node.value
    if key_str not in FLASK_COOKIE_SETTINGS:
        return None, None
    owner = target.value
    if isinstance(owner, ast.Attribute) and owner.attr == "config":
        obj_name = owner.value.id if isinstance(owner.value, ast.Name) else "app"
        return key_str, f"{obj_name}.config[{key_str!r}]"
    if isinstance(owner, ast.Name) and owner.id in {"config", "cfg", "settings"}:
        return key_str, f"{owner.id}[{key_str!r}]"
    return None, None


class _PythonAstCollector(ast.NodeVisitor):
    """Collect Flask cookie configs and Requests TLS verify calls from Python AST."""

    def __init__(self, rel_path: str, lines: list[str]) -> None:
        self.rel_path = rel_path
        self.lines = lines
        self.in_test = _is_test_path(rel_path)
        self.class_stack: list[str] = []
        self.func_depth = 0
        self.cookie_assignments: list[dict[str, Any]] = []
        self.cookie_ambiguous: list[dict[str, Any]] = []
        self.requests_aliases: set[str] = set()
        self.requests_func_aliases: dict[str, str] = {}
        self.requests_session_aliases: set[str] = set()
        self.session_vars: set[str] = set()
        self.tls_calls: list[dict[str, Any]] = []
        self.tls_ambiguous: list[dict[str, Any]] = []

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            if alias.name == "requests":
                self.requests_aliases.add(alias.asname or "requests")
        self.generic_visit(node)

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        if node.module == "requests" and node.level == 0:
            for alias in node.names:
                local = alias.asname or alias.name
                if alias.name in REQUESTS_HTTP_FUNCS:
                    self.requests_func_aliases[local] = alias.name
                elif alias.name == "Session":
                    self.requests_session_aliases.add(local)
        self.generic_visit(node)

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        self.class_stack.append(node.name)
        self.generic_visit(node)
        self.class_stack.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self.func_depth += 1
        self.generic_visit(node)
        self.func_depth -= 1

    visit_AsyncFunctionDef = visit_FunctionDef

    def _record_cookie(self, *, setting: str, value_node: ast.AST, node: ast.AST, symbol: str) -> None:
        lit = _bool_literal(value_node)
        scope_label = (
            self.class_stack[-1] if self.class_stack else ("module" if self.func_depth == 0 else "function")
        )
        if lit is None:
            self.cookie_ambiguous.append(
                {
                    "path": self.rel_path,
                    "line_start": getattr(node, "lineno", 1),
                    "line_end": getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                    "setting": setting,
                    "symbol": symbol,
                    "reason": "non_literal_expression",
                }
            )
            return
        self.cookie_assignments.append(
            {
                "path": self.rel_path,
                "line_start": getattr(node, "lineno", 1),
                "line_end": getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                "setting": setting,
                "value": lit,
                "symbol": symbol,
                "scope": scope_label,
                "in_test": self.in_test,
                "excerpt": _snippet(
                    self.lines,
                    getattr(node, "lineno", 1),
                    getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                ),
            }
        )

    def _is_session_constructor(self, call_node: ast.AST) -> bool:
        if not isinstance(call_node, ast.Call):
            return False
        fn = call_node.func
        if isinstance(fn, ast.Name) and fn.id in self.requests_session_aliases:
            return True
        if (
            isinstance(fn, ast.Attribute)
            and fn.attr == "Session"
            and isinstance(fn.value, ast.Name)
            and fn.value.id in self.requests_aliases
        ):
            return True
        return False

    def visit_Assign(self, node: ast.Assign) -> None:
        for target in node.targets:
            if isinstance(target, ast.Name) and self._is_session_constructor(node.value):
                self.session_vars.add(target.id)
            if (
                isinstance(target, ast.Attribute)
                and target.attr == "verify"
                and isinstance(target.value, ast.Name)
                and target.value.id in self.session_vars
            ):
                self._record_tls(
                    value_node=node.value,
                    node=node,
                    symbol=f"{target.value.id}.verify",
                )
            if isinstance(target, ast.Name) and target.id in FLASK_COOKIE_SETTINGS:
                prefix = f"{self.class_stack[-1]}." if self.class_stack else ""
                self._record_cookie(
                    setting=target.id,
                    value_node=node.value,
                    node=node,
                    symbol=f"{prefix}{target.id}",
                )
            else:
                setting, symbol = _extract_subscript_key(target)
                if setting and symbol:
                    self._record_cookie(
                        setting=setting,
                        value_node=node.value,
                        node=node,
                        symbol=symbol,
                    )
        self.generic_visit(node)

    def visit_AnnAssign(self, node: ast.AnnAssign) -> None:
        if node.value is not None and isinstance(node.target, ast.Name) and node.target.id in FLASK_COOKIE_SETTINGS:
            prefix = f"{self.class_stack[-1]}." if self.class_stack else ""
            self._record_cookie(
                setting=node.target.id,
                value_node=node.value,
                node=node,
                symbol=f"{prefix}{node.target.id}",
            )
        self.generic_visit(node)

    def _record_tls(self, *, value_node: ast.AST, node: ast.AST, symbol: str) -> None:
        lit = _bool_literal(value_node)
        if lit is None:
            self.tls_ambiguous.append(
                {
                    "path": self.rel_path,
                    "line_start": getattr(node, "lineno", 1),
                    "line_end": getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                    "symbol": symbol,
                    "reason": "non_literal_verify",
                }
            )
            return
        self.tls_calls.append(
            {
                "path": self.rel_path,
                "line_start": getattr(node, "lineno", 1),
                "line_end": getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                "value": lit,
                "symbol": symbol,
                "in_test": self.in_test,
                "excerpt": _snippet(
                    self.lines,
                    getattr(node, "lineno", 1),
                    getattr(node, "end_lineno", getattr(node, "lineno", 1)),
                ),
            }
        )

    def visit_Call(self, node: ast.Call) -> None:
        if (
            isinstance(node.func, ast.Attribute)
            and node.func.attr == "update"
            and isinstance(node.func.value, ast.Attribute)
            and node.func.value.attr == "config"
        ):
            for kw in node.keywords:
                if kw.arg and kw.arg in FLASK_COOKIE_SETTINGS:
                    self._record_cookie(
                        setting=kw.arg,
                        value_node=kw.value,
                        node=node,
                        symbol=f"config.update({kw.arg})",
                    )
            for arg in node.args:
                if isinstance(arg, ast.Dict):
                    for k_node, v_node in zip(arg.keys, arg.values):
                        if (
                            isinstance(k_node, ast.Constant)
                            and isinstance(k_node.value, str)
                            and k_node.value in FLASK_COOKIE_SETTINGS
                        ):
                            self._record_cookie(
                                setting=k_node.value,
                                value_node=v_node,
                                node=node,
                                symbol=f"config.update({k_node.value!r})",
                            )

        # Requests direct module/function/session verify check
        req_symbol = None
        fn = node.func
        if isinstance(fn, ast.Attribute) and fn.attr in REQUESTS_HTTP_FUNCS:
            if isinstance(fn.value, ast.Name) and fn.value.id in self.requests_aliases:
                req_symbol = f"{fn.value.id}.{fn.attr}"
            elif isinstance(fn.value, ast.Name) and fn.value.id in self.session_vars:
                req_symbol = f"{fn.value.id}.{fn.attr}"
            elif self._is_session_constructor(fn.value):
                req_symbol = f"Session().{fn.attr}"
        elif isinstance(fn, ast.Name) and fn.id in self.requests_func_aliases:
            req_symbol = f"requests.{self.requests_func_aliases[fn.id]}"

        if req_symbol:
            for kw in node.keywords:
                if kw.arg == "verify":
                    self._record_tls(value_node=kw.value, node=node, symbol=req_symbol)
        self.generic_visit(node)


def _check_env_files(
    inventory: SourceInventory,
    *,
    project_key: str,
    findings: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
) -> dict[str, Any]:
    env_hits: list[str] = []
    skipped_templates: list[str] = []
    for _path, rel_path in inventory.included_files:
        name = posixpath.basename(rel_path)
        lower = name.lower()
        if lower in TEMPLATE_ENV_FILES or ".example" in lower or ".sample" in lower or ".template" in lower:
            if lower.startswith(".env"):
                skipped_templates.append(rel_path)
            continue
        if lower in OPERATIONAL_ENV_FILES or (lower.startswith(".env.") and len(lower) > 5):
            env_hits.append(rel_path)

    for rel_path in sorted(env_hits):
        ev_id = f"e-{len(evidence) + 1:02d}"
        _, fp = compute_finding_fingerprint(
            rule_id="CFG-ENV-FILE",
            rule_version="1.0",
            project_key=project_key,
            path=rel_path,
            symbol=posixpath.basename(rel_path),
        )
        evidence.append(
            {
                "id": ev_id,
                "type": "filename_observation",
                "rule_id": "CFG-ENV-FILE",
                "observed_value": True,
                "path": rel_path,
                "line_start": None,
                "line_end": None,
                "observation": f"Operational environment filename {rel_path!r} is included in the snapshot.",
                "excerpt": None,
                "redacted": True,
                "shareable": True,
            }
        )
        findings.append(
            {
                "id": f"f-{len(findings) + 1:02d}",
                "fingerprint": fp,
                "fingerprint_version": 1,
                "rule_id": "CFG-ENV-FILE",
                "rule_version": "1.0",
                "title": "Operational environment file included in source snapshot",
                "severity": "informational",
                "confidence": "high",
                "path": rel_path,
                "line_start": None,
                "line_end": None,
                "evidence_ids": [ev_id],
                "observation": f"Included snapshot contains the non-template environment filename `{rel_path}`.",
                "impact": "Operational .env files commonly hold deployment secrets or environment overrides when committed or packaged.",
                "limitation": "A filename match alone does not prove secret material is present; file contents are intentionally not copied.",
                "remediation": "Exclude operational .env files from shared source archives and keep template files (.env.example) strictly free of real secrets.",
            }
        )

    return {
        "rule_id": "CFG-ENV-FILE",
        "rule_version": "1.0",
        "status": "assessed",
        "reason": (
            f"Inspected {len(inventory.included_files)} snapshot paths against documented env filename allowlist"
            + (f"; excluded {len(skipped_templates)} template file(s)." if skipped_templates else ".")
        ),
        "files_examined": len(inventory.included_files),
        "files_skipped": 0,
    }


def _evaluate_python_checks(
    inventory: SourceInventory,
    *,
    project_key: str,
    enabled_rules: tuple[str, ...],
    findings: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
    parser_failures: list[dict[str, str]],
) -> list[dict[str, Any]]:
    want_flask = "SRC-FLASK-COOKIE" in enabled_rules
    want_tls = "CFG-TLS-VERIFY" in enabled_rules
    if not (want_flask or want_tls):
        return []

    py_files = [(p, rel) for p, rel in inventory.included_files if rel.lower().endswith(".py")]
    if not py_files:
        out = []
        if want_flask:
            out.append(
                {
                    "rule_id": "SRC-FLASK-COOKIE",
                    "rule_version": "1.0",
                    "status": "skipped",
                    "reason": "No Python source files in snapshot.",
                    "files_examined": 0,
                    "files_skipped": 0,
                }
            )
        if want_tls:
            out.append(
                {
                    "rule_id": "CFG-TLS-VERIFY",
                    "rule_version": "1.0",
                    "status": "skipped",
                    "reason": "No Python source files in snapshot.",
                    "files_examined": 0,
                    "files_skipped": 0,
                }
            )
        return out

    oversized_set = {item["path"] for item in inventory.oversized_paths}
    examined = 0
    skipped = 0
    failed = 0
    cookie_assigns: list[dict[str, Any]] = []
    cookie_ambig: list[dict[str, Any]] = []
    tls_calls: list[dict[str, Any]] = []
    tls_ambig: list[dict[str, Any]] = []

    for full_path, rel_path in py_files:
        if rel_path in oversized_set:
            skipped += 1
            continue
        raw = full_path.read_bytes()
        text = raw.decode("utf-8", errors="replace")
        try:
            tree = ast.parse(text, filename=rel_path)
        except SyntaxError as exc:
            failed += 1
            parser_failures.append(
                {
                    "path": rel_path,
                    "parser": "python-ast",
                    "reason": f"SyntaxError at line {exc.lineno or 1}: {exc.msg}",
                }
            )
            continue
        examined += 1
        collector = _PythonAstCollector(rel_path, text.splitlines())
        collector.visit(tree)
        cookie_assigns.extend(collector.cookie_assignments)
        cookie_ambig.extend(collector.cookie_ambiguous)
        tls_calls.extend(collector.tls_calls)
        tls_ambig.extend(collector.tls_ambiguous)

    out_checks: list[dict[str, Any]] = []

    if want_flask:
        by_path_setting: dict[tuple[str, str], list[dict[str, Any]]] = {}
        for item in cookie_assigns:
            by_path_setting.setdefault((item["path"], item["setting"]), []).append(item)

        for (rel_path, setting), items in sorted(by_path_setting.items()):
            values = {i["value"] for i in items}
            for occ_idx, item in enumerate(items):
                if item["in_test"]:
                    continue
                ev_id = f"e-{len(evidence) + 1:02d}"
                disc = "" if len(items) == 1 else f"occ-{occ_idx}"
                _, fp = compute_finding_fingerprint(
                    rule_id="SRC-FLASK-COOKIE",
                    rule_version="1.0",
                    project_key=project_key,
                    path=rel_path,
                    symbol=setting,
                    discriminator=disc,
                )
                if item["value"] is False:
                    short_name = "Secure" if setting == "SESSION_COOKIE_SECURE" else "HttpOnly"
                    ambig_note = (
                        " Multiple assignments appear in this file or test configuration."
                        if len(values) > 1
                        or any(a["path"] == rel_path and a["setting"] == setting for a in cookie_ambig)
                        else ""
                    )
                    evidence.append(
                        {
                            "id": ev_id,
                            "type": "source_config_literal",
                            "rule_id": "SRC-FLASK-COOKIE",
                            "setting": setting,
                            "observed_value": False,
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "symbol": item["symbol"],
                            "observation": f"The inspected configuration assigns False to {setting}.",
                            "excerpt": item["excerpt"],
                            "redacted": True,
                            "shareable": True,
                        }
                    )
                    findings.append(
                        {
                            "id": f"f-{len(findings) + 1:02d}",
                            "fingerprint": fp,
                            "fingerprint_version": 1,
                            "rule_id": "SRC-FLASK-COOKIE",
                            "rule_version": "1.0",
                            "title": f"Session cookie {short_name} is explicitly disabled",
                            "severity": "medium",
                            "confidence": "high",
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "evidence_ids": [ev_id],
                            "observation": f"The inspected configuration assigns False to {setting}.{ambig_note}",
                            "impact": (
                                "Session cookies without Secure can travel over unencrypted HTTP."
                                if setting == "SESSION_COOKIE_SECURE"
                                else "Session cookies without HttpOnly can be accessed by client scripts."
                            ),
                            "limitation": "The deployment may select or override a different configuration.",
                            "remediation": f"Enable {short_name} ({setting}=True) for the HTTPS production configuration and verify the deployed cookie settings.",
                        }
                    )
                else:
                    evidence.append(
                        {
                            "id": ev_id,
                            "type": "source_config_safe_literal",
                            "rule_id": "SRC-FLASK-COOKIE",
                            "setting": setting,
                            "observed_value": True,
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "symbol": item["symbol"],
                            "observation": f"The inspected configuration assigns True to {setting}.",
                            "excerpt": item["excerpt"],
                            "redacted": True,
                            "shareable": True,
                        }
                    )

        for amb in cookie_ambig:
            ev_id = f"e-{len(evidence) + 1:02d}"
            evidence.append(
                {
                    "id": ev_id,
                    "type": "source_config_ambiguous",
                    "rule_id": "SRC-FLASK-COOKIE",
                    "setting": amb["setting"],
                    "observed_value": None,
                    "path": amb["path"],
                    "line_start": amb["line_start"],
                    "line_end": amb["line_end"],
                    "symbol": amb["symbol"],
                    "observation": f"Non-literal expression assigned to {amb['setting']} ({amb['reason']}).",
                    "excerpt": None,
                    "redacted": True,
                    "shareable": True,
                }
            )

        out_checks.append(
            _summarize_python_check("SRC-FLASK-COOKIE", examined, skipped, failed, len(cookie_ambig), "non-literal cookie assignment(s)")
        )

    if want_tls:
        by_path: dict[str, list[dict[str, Any]]] = {}
        for item in tls_calls:
            by_path.setdefault(item["path"], []).append(item)

        for rel_path, items in sorted(by_path.items()):
            for occ_idx, item in enumerate(items):
                ev_id = f"e-{len(evidence) + 1:02d}"
                disc = "" if len(items) == 1 else f"occ-{occ_idx}"
                _, fp = compute_finding_fingerprint(
                    rule_id="CFG-TLS-VERIFY",
                    rule_version="1.0",
                    project_key=project_key,
                    path=rel_path,
                    symbol=item["symbol"],
                    discriminator=disc,
                )
                if item["value"] is False:
                    is_test = bool(item["in_test"])
                    evidence.append(
                        {
                            "id": ev_id,
                            "type": "tls_verify_literal",
                            "rule_id": "CFG-TLS-VERIFY",
                            "setting": "verify",
                            "observed_value": False,
                            "in_test": is_test,
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "symbol": item["symbol"],
                            "observation": f"{item['symbol']} explicitly sets verify=False.",
                            "excerpt": item["excerpt"],
                            "redacted": True,
                            "shareable": True,
                        }
                    )
                    findings.append(
                        {
                            "id": f"f-{len(findings) + 1:02d}",
                            "fingerprint": fp,
                            "fingerprint_version": 1,
                            "rule_id": "CFG-TLS-VERIFY",
                            "rule_version": "1.0",
                            "title": (
                                "TLS verification disabled in test fixture"
                                if is_test
                                else "TLS certificate verification explicitly disabled"
                            ),
                            "severity": "informational" if is_test else "high",
                            "confidence": "high",
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "evidence_ids": [ev_id],
                            "observation": (
                                f"Test file `{rel_path}` calls `{item['symbol']}` with `verify=False`."
                                if is_test
                                else f"Application code `{rel_path}` calls `{item['symbol']}` with `verify=False`."
                            ),
                            "impact": "Disabling TLS verification allows active man-in-the-middle interception without certificate validation.",
                            "limitation": "Static AST inspection checks resolved `requests` imports only; custom HTTP client wrappers remain unassessed.",
                            "remediation": "Remove `verify=False`, use normal certificate verification, and pass a trusted CA bundle path if needed.",
                        }
                    )
                else:
                    evidence.append(
                        {
                            "id": ev_id,
                            "type": "tls_verify_safe_literal",
                            "rule_id": "CFG-TLS-VERIFY",
                            "setting": "verify",
                            "observed_value": True,
                            "path": rel_path,
                            "line_start": item["line_start"],
                            "line_end": item["line_end"],
                            "symbol": item["symbol"],
                            "observation": f"{item['symbol']} explicitly sets verify=True.",
                            "excerpt": item["excerpt"],
                            "redacted": True,
                            "shareable": True,
                        }
                    )

        for amb in tls_ambig:
            ev_id = f"e-{len(evidence) + 1:02d}"
            evidence.append(
                {
                    "id": ev_id,
                    "type": "source_config_ambiguous",
                    "rule_id": "CFG-TLS-VERIFY",
                    "setting": "verify",
                    "observed_value": None,
                    "path": amb["path"],
                    "line_start": amb["line_start"],
                    "line_end": amb["line_end"],
                    "symbol": amb["symbol"],
                    "observation": f"Non-literal expression passed to `verify` in {amb['symbol']}.",
                    "excerpt": None,
                    "redacted": True,
                    "shareable": True,
                }
            )

        out_checks.append(
            _summarize_python_check("CFG-TLS-VERIFY", examined, skipped, failed, len(tls_ambig), "non-literal TLS verification argument(s)")
        )

    return out_checks


def _summarize_python_check(
    rule_id: str,
    examined: int,
    skipped: int,
    failed: int,
    ambig_count: int,
    ambig_label: str,
) -> dict[str, Any]:
    if examined == 0 and failed > 0:
        status = "failed"
        reason = f"Python AST parsing failed on all {failed} Python file(s)."
    elif failed > 0 or skipped > 0 or ambig_count > 0:
        status = "partial"
        parts = [f"Parsed {examined} Python file(s)"]
        if failed:
            parts.append(f"{failed} syntax error(s)")
        if skipped:
            parts.append(f"{skipped} file(s) skipped over 1 MiB limit")
        if ambig_count:
            parts.append(f"{ambig_count} {ambig_label} skipped")
        reason = "; ".join(parts) + "."
    else:
        status = "assessed"
        reason = f"Parsed all {examined} Python file(s) with AST."
    return {
        "rule_id": rule_id,
        "rule_version": "1.0",
        "status": status,
        "reason": reason,
        "files_examined": examined,
        "files_skipped": skipped + failed,
    }


def _js_text(node: Any, source: bytes) -> str:
    return source[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _strip_js_quotes(raw: str) -> str:
    if len(raw) >= 2 and raw[0] in {"'", '"', "`"} and raw[-1] == raw[0]:
        return raw[1:-1]
    return raw


def _js_prop_name(key_node: Any, source: bytes) -> str | None:
    if key_node.type in ("property_identifier", "identifier"):
        return _js_text(key_node, source)
    if key_node.type == "string":
        return _strip_js_quotes(_js_text(key_node, source))
    return None


def _js_bool_value(val_node: Any, source: bytes) -> bool | None:
    if val_node.type == "true":
        return True
    if val_node.type == "false":
        return False
    txt = _js_text(val_node, source).strip()
    if txt == "true":
        return True
    if txt == "false":
        return False
    return None


def _inspect_express_object(
    obj_node: Any,
    source: bytes,
    lines: list[str],
    rel_path: str,
    symbol: str,
    in_test: bool,
    out_assigns: list[dict[str, Any]],
    out_ambig: list[dict[str, Any]],
) -> None:
    if obj_node.type != "object":
        out_ambig.append(
            {
                "path": rel_path,
                "line_start": obj_node.start_point[0] + 1,
                "line_end": obj_node.end_point[0] + 1,
                "setting": "cookie",
                "symbol": symbol,
                "reason": "dynamic_options_expression",
            }
        )
        return

    for child in obj_node.named_children:
        if child.type == "spread_element":
            out_ambig.append(
                {
                    "path": rel_path,
                    "line_start": child.start_point[0] + 1,
                    "line_end": child.end_point[0] + 1,
                    "setting": "cookie",
                    "symbol": symbol,
                    "reason": "spread_in_session_options",
                }
            )
            continue
        if child.type != "pair":
            continue
        key_node = child.child_by_field_name("key")
        val_node = child.child_by_field_name("value")
        if key_node is None or val_node is None:
            continue
        if _js_prop_name(key_node, source) != "cookie":
            continue
        if val_node.type != "object":
            out_ambig.append(
                {
                    "path": rel_path,
                    "line_start": val_node.start_point[0] + 1,
                    "line_end": val_node.end_point[0] + 1,
                    "setting": "cookie",
                    "symbol": f"{symbol}.cookie",
                    "reason": "non_literal_cookie_object",
                }
            )
            continue
        for cprop in val_node.named_children:
            if cprop.type == "spread_element":
                out_ambig.append(
                    {
                        "path": rel_path,
                        "line_start": cprop.start_point[0] + 1,
                        "line_end": cprop.end_point[0] + 1,
                        "setting": "cookie",
                        "symbol": f"{symbol}.cookie",
                        "reason": "spread_in_cookie_object",
                    }
                )
                continue
            if cprop.type != "pair":
                continue
            ck = cprop.child_by_field_name("key")
            cv = cprop.child_by_field_name("value")
            if ck is None or cv is None:
                continue
            pname = _js_prop_name(ck, source)
            if pname not in EXPRESS_COOKIE_KEYS:
                continue
            bval = _js_bool_value(cv, source)
            setting_name = f"cookie.{pname}"
            ls = cprop.start_point[0] + 1
            le = cprop.end_point[0] + 1
            if bval is None:
                out_ambig.append(
                    {
                        "path": rel_path,
                        "line_start": ls,
                        "line_end": le,
                        "setting": setting_name,
                        "symbol": f"{symbol}.{setting_name}",
                        "reason": "non_literal_boolean",
                    }
                )
            else:
                out_assigns.append(
                    {
                        "path": rel_path,
                        "line_start": ls,
                        "line_end": le,
                        "setting": setting_name,
                        "value": bval,
                        "symbol": f"{symbol}.{setting_name}",
                        "in_test": in_test,
                        "excerpt": _snippet(lines, ls, le),
                    }
                )


def _check_express_cookie(
    inventory: SourceInventory,
    *,
    project_key: str,
    findings: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
    parser_failures: list[dict[str, str]],
) -> dict[str, Any]:
    js_exts = {".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx"}
    js_files = [(p, rel) for p, rel in inventory.included_files if Path(rel).suffix.lower() in js_exts]
    if not js_files:
        return {
            "rule_id": "SRC-EXPRESS-COOKIE",
            "rule_version": "1.0",
            "status": "skipped",
            "reason": "No JavaScript or TypeScript source files in snapshot.",
            "files_examined": 0,
            "files_skipped": 0,
        }

    try:
        from tree_sitter import Language, Parser
        import tree_sitter_javascript as tsjs
        import tree_sitter_typescript as tsts

        js_lang = Language(tsjs.language())
        ts_lang = Language(tsts.language_typescript())
        tsx_lang = Language(tsts.language_tsx())
    except ImportError as exc:
        return {
            "rule_id": "SRC-EXPRESS-COOKIE",
            "rule_version": "1.0",
            "status": "failed",
            "reason": f"JS/TS parser package unavailable ({type(exc).__name__}).",
            "files_examined": 0,
            "files_skipped": len(js_files),
        }

    oversized_set = {item["path"] for item in inventory.oversized_paths}
    examined = 0
    skipped = 0
    failed = 0
    all_assigns: list[dict[str, Any]] = []
    all_ambig: list[dict[str, Any]] = []

    def _walk_nodes(node: Any):
        yield node
        for child in node.children:
            yield from _walk_nodes(child)

    for full_path, rel_path in js_files:
        if rel_path in oversized_set:
            skipped += 1
            continue
        raw = full_path.read_bytes()
        ext = Path(rel_path).suffix.lower()
        lang = tsx_lang if ext == ".tsx" else (ts_lang if ext == ".ts" else js_lang)
        parser = Parser(lang)
        tree = parser.parse(raw)
        if tree.root_node.has_error:
            failed += 1
            parser_failures.append(
                {
                    "path": rel_path,
                    "parser": "tree-sitter-js-ts",
                    "reason": "JS/TS syntax error prevented complete AST analysis.",
                }
            )
            continue

        examined += 1
        in_test = _is_test_path(rel_path)
        lines = raw.decode("utf-8", errors="replace").splitlines()
        session_aliases: set[str] = set()
        const_objects: dict[str, Any] = {}

        # Pass 1: discover direct `express-session` / `cookie-session` imports/requires & local config objects
        for node in _walk_nodes(tree.root_node):
            if node.type == "import_statement":
                src_node = node.child_by_field_name("source")
                mod_name = _strip_js_quotes(_js_text(src_node, raw)) if src_node else ""
                if mod_name in {"express-session", "cookie-session"}:
                    for sub in _walk_nodes(node):
                        if sub.type == "identifier" and sub.parent and sub.parent.type in ("import_clause", "import_specifier"):
                            session_aliases.add(_js_text(sub, raw))
            elif node.type == "variable_declarator":
                name_node = node.child_by_field_name("name")
                val_node = node.child_by_field_name("value")
                if name_node and val_node and name_node.type == "identifier":
                    vname = _js_text(name_node, raw)
                    if val_node.type == "object":
                        const_objects[vname] = val_node
                    elif val_node.type == "call_expression":
                        fn_n = val_node.child_by_field_name("function")
                        args_n = val_node.child_by_field_name("arguments")
                        if fn_n and args_n and _js_text(fn_n, raw) == "require":
                            first_arg = next((c for c in args_n.named_children), None)
                            if first_arg and _strip_js_quotes(_js_text(first_arg, raw)) in {"express-session", "cookie-session"}:
                                session_aliases.add(vname)

        if not session_aliases:
            continue

        # Pass 2: inspect `session(...)` calls
        for node in _walk_nodes(tree.root_node):
            if node.type != "call_expression":
                continue
            fn_node = node.child_by_field_name("function")
            args_node = node.child_by_field_name("arguments")
            if not fn_node or not args_node:
                continue
            fn_name = _js_text(fn_node, raw)
            if fn_name not in session_aliases:
                continue
            first_arg = next((c for c in args_node.named_children), None)
            if first_arg is None:
                continue
            target_obj = const_objects.get(_js_text(first_arg, raw), first_arg) if first_arg.type == "identifier" else first_arg
            _inspect_express_object(
                target_obj,
                raw,
                lines,
                rel_path,
                fn_name,
                in_test,
                all_assigns,
                all_ambig,
            )

    by_path_setting: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for item in all_assigns:
        by_path_setting.setdefault((item["path"], item["setting"]), []).append(item)

    for (rel_path, setting), items in sorted(by_path_setting.items()):
        for occ_idx, item in enumerate(items):
            if item["in_test"]:
                continue
            ev_id = f"e-{len(evidence) + 1:02d}"
            disc = "" if len(items) == 1 else f"occ-{occ_idx}"
            _, fp = compute_finding_fingerprint(
                rule_id="SRC-EXPRESS-COOKIE",
                rule_version="1.0",
                project_key=project_key,
                path=rel_path,
                symbol=setting,
                discriminator=disc,
            )
            if item["value"] is False:
                prop_short = setting.split(".")[-1]
                evidence.append(
                    {
                        "id": ev_id,
                        "type": "source_config_literal",
                        "rule_id": "SRC-EXPRESS-COOKIE",
                        "setting": setting,
                        "observed_value": False,
                        "path": rel_path,
                        "line_start": item["line_start"],
                        "line_end": item["line_end"],
                        "symbol": item["symbol"],
                        "observation": f"Recognized Express session middleware explicitly sets `{setting}: false`.",
                        "excerpt": item["excerpt"],
                        "redacted": True,
                        "shareable": True,
                    }
                )
                findings.append(
                    {
                        "id": f"f-{len(findings) + 1:02d}",
                        "fingerprint": fp,
                        "fingerprint_version": 1,
                        "rule_id": "SRC-EXPRESS-COOKIE",
                        "rule_version": "1.0",
                        "title": f"Express session cookie `{prop_short}` is explicitly disabled",
                        "severity": "medium",
                        "confidence": "high",
                        "path": rel_path,
                        "line_start": item["line_start"],
                        "line_end": item["line_end"],
                        "evidence_ids": [ev_id],
                        "observation": f"Session middleware configuration in `{rel_path}` explicitly assigns `false` to `{setting}`.",
                        "impact": (
                            "Cookies without `secure: true` may be sent over plain HTTP unless TLS is enforced externally."
                            if prop_short == "secure"
                            else "Cookies without `httpOnly: true` remain readable from browser scripts."
                        ),
                        "limitation": "Reverse-proxy TLS termination, `trust proxy`, and NODE_ENV config selection remain outside this file-level check.",
                        "remediation": f"Set `{prop_short}: true` for production Express session cookies and confirm TLS proxy headers match.",
                    }
                )
            else:
                evidence.append(
                    {
                        "id": ev_id,
                        "type": "source_config_safe_literal",
                        "rule_id": "SRC-EXPRESS-COOKIE",
                        "setting": setting,
                        "observed_value": True,
                        "path": rel_path,
                        "line_start": item["line_start"],
                        "line_end": item["line_end"],
                        "symbol": item["symbol"],
                        "observation": f"Recognized Express session middleware explicitly sets `{setting}: true`.",
                        "excerpt": item["excerpt"],
                        "redacted": True,
                        "shareable": True,
                    }
                )

    for amb in all_ambig:
        ev_id = f"e-{len(evidence) + 1:02d}"
        evidence.append(
            {
                "id": ev_id,
                "type": "source_config_ambiguous",
                "rule_id": "SRC-EXPRESS-COOKIE",
                "setting": amb["setting"],
                "observed_value": None,
                "path": amb["path"],
                "line_start": amb["line_start"],
                "line_end": amb["line_end"],
                "symbol": amb["symbol"],
                "observation": f"Express session option could not be statically resolved ({amb['reason']}).",
                "excerpt": None,
                "redacted": True,
                "shareable": True,
            }
        )

    if examined == 0 and failed > 0:
        status = "failed"
        reason = f"JS/TS parser failed on all {failed} JS/TS file(s)."
    elif failed > 0 or skipped > 0 or all_ambig:
        status = "partial"
        parts = [f"Parsed {examined} JS/TS file(s)"]
        if failed:
            parts.append(f"{failed} syntax error(s)")
        if skipped:
            parts.append(f"{skipped} file(s) over 1 MiB limit")
        if all_ambig:
            parts.append(f"{len(all_ambig)} dynamic/spread option object(s) skipped")
        reason = "; ".join(parts) + "."
    else:
        status = "assessed"
        reason = f"Parsed all {examined} JS/TS file(s) with pinned tree-sitter grammar."

    return {
        "rule_id": "SRC-EXPRESS-COOKIE",
        "rule_version": "1.0",
        "status": status,
        "reason": reason,
        "files_examined": examined,
        "files_skipped": skipped + failed,
    }


def _check_key_material(
    inventory: SourceInventory,
    *,
    project_key: str,
    findings: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
) -> dict[str, Any]:
    oversized_set = {item["path"] for item in inventory.oversized_paths}
    examined = 0
    skipped = 0

    for full_path, rel_path in inventory.included_files:
        if rel_path in oversized_set:
            skipped += 1
            continue
        try:
            raw = full_path.read_bytes()
        except OSError:
            skipped += 1
            continue
        if b"\x00" in raw[:8192]:
            # Binary file intentionally skipped
            skipped += 1
            continue
        examined += 1
        text = raw.decode("utf-8", errors="replace")
        for line_no, line in enumerate(text.splitlines(), 1):
            match = PRIVATE_KEY_HEADER_RE.search(line)
            if not match:
                continue
            key_type = match.group(1).strip()
            ev_id = f"e-{len(evidence) + 1:02d}"
            _, fp = compute_finding_fingerprint(
                rule_id="CFG-KEY-MATERIAL",
                rule_version="1.0",
                project_key=project_key,
                path=rel_path,
                symbol=key_type,
            )
            evidence.append(
                {
                    "id": ev_id,
                    "type": "private_key_header",
                    "rule_id": "CFG-KEY-MATERIAL",
                    "observed_value": True,
                    "key_type": key_type,
                    "path": rel_path,
                    "line_start": line_no,
                    "line_end": line_no,
                    "observation": f"File `{rel_path}` contains a `{key_type}` PEM header at line {line_no}.",
                    "excerpt": None,
                    "redacted": True,
                    "shareable": True,
                }
            )
            findings.append(
                {
                    "id": f"f-{len(findings) + 1:02d}",
                    "fingerprint": fp,
                    "fingerprint_version": 1,
                    "rule_id": "CFG-KEY-MATERIAL",
                    "rule_version": "1.0",
                    "title": f"Embedded {key_type} header detected",
                    "severity": "high",
                    "confidence": "high",
                    "path": rel_path,
                    "line_start": line_no,
                    "line_end": line_no,
                    "evidence_ids": [ev_id],
                    "observation": f"Detected a recognized `{key_type}` header in `{rel_path}` at line {line_no}. Key contents were redacted and never stored.",
                    "impact": "Committed or packaged private keys can grant unauthorized authentication or signing access if real credentials are present.",
                    "limitation": "Synthetic test fixtures or inert headers match the same header signature; Cairn intentionally avoids retaining private key material.",
                    "remediation": "Verify whether this header belongs to real key material; if real, revoke/rotate the credential and remove the file from source control.",
                }
            )
            # Coalesce multiple key headers in the same file cleanly on first hit per file & type unless distinct
            break

    status = "partial" if skipped > 0 and len(inventory.oversized_paths) > 0 else "assessed"
    return {
        "rule_id": "CFG-KEY-MATERIAL",
        "rule_version": "1.0",
        "status": status,
        "reason": f"Scanned {examined} bounded text file(s) locally with zero key body retention ({skipped} binary/oversized skipped).",
        "files_examined": examined,
        "files_skipped": skipped,
    }


def _extract_pinned_dependencies(
    inventory: SourceInventory,
) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """Extract only concrete exact-version npm lockfile v2/v3 and PyPI == pins."""

    pinned: list[dict[str, Any]] = []
    skipped_deps: list[dict[str, str]] = []
    oversized_set = {item["path"] for item in inventory.oversized_paths}

    for full_path, rel_path in inventory.included_files:
        base = posixpath.basename(rel_path)
        if rel_path in oversized_set:
            if base in {"package-lock.json", "requirements.txt"}:
                skipped_deps.append({"path": rel_path, "reason": "oversized_manifest"})
            continue

        if base == "package-lock.json":
            try:
                doc = json.loads(full_path.read_text(encoding="utf-8", errors="replace"))
            except (OSError, json.JSONDecodeError):
                skipped_deps.append({"path": rel_path, "reason": "unreadable_package_lock"})
                continue
            lver = doc.get("lockfileVersion")
            if lver not in (2, 3) or not isinstance(doc.get("packages"), dict):
                skipped_deps.append({"path": rel_path, "reason": f"unsupported_lockfile_version:{lver}"})
                continue
            for pkg_path, meta in sorted(doc["packages"].items()):
                if not pkg_path or not isinstance(meta, dict):
                    continue
                if "node_modules/" not in pkg_path:
                    continue
                pkg_name = pkg_path.split("node_modules/")[-1]
                ver = meta.get("version")
                resolved = str(meta.get("resolved") or "")
                if meta.get("link") or not isinstance(ver, str) or not ver:
                    skipped_deps.append({"path": f"{rel_path}:{pkg_name}", "reason": "linked_or_missing_version"})
                    continue
                if resolved.startswith(("file:", "git+", "git://")):
                    skipped_deps.append({"path": f"{rel_path}:{pkg_name}", "reason": "non_registry_source"})
                    continue
                if resolved and not resolved.startswith("https://registry.npmjs.org/"):
                    skipped_deps.append({"path": f"{rel_path}:{pkg_name}", "reason": "private_or_custom_registry"})
                    continue
                pinned.append(
                    {
                        "ecosystem": "npm",
                        "name": pkg_name,
                        "version": ver,
                        "manifest": rel_path,
                    }
                )

        elif base == "requirements.txt":
            try:
                lines = full_path.read_text(encoding="utf-8", errors="replace").splitlines()
            except OSError:
                skipped_deps.append({"path": rel_path, "reason": "unreadable_requirements"})
                continue
            for raw_line in lines:
                line = raw_line.split("#", 1)[0].strip()
                if not line:
                    continue
                if line.startswith(("-r", "--requirement", "-e", "--editable", "-f", "--index-url", "--extra-index-url", "./", "../", "/", "git+", "http://", "https://")):
                    skipped_deps.append({"path": rel_path, "entry": line[:80], "reason": "local_or_url_or_option_skipped"})
                    continue
                match = REQ_EXACT_PIN_RE.match(line)
                if not match:
                    skipped_deps.append({"path": rel_path, "entry": line[:80], "reason": "unpinned_or_version_range"})
                    continue
                norm_name = re.sub(r"[-_.]+", "-", match.group(1)).lower()
                pinned.append(
                    {
                        "ecosystem": "PyPI",
                        "name": norm_name,
                        "version": match.group(2),
                        "manifest": rel_path,
                    }
                )

    return pinned, skipped_deps


def summarize_audit_coverage(
    checks: list[dict[str, Any]],
    findings: list[dict[str, Any]],
) -> tuple[str, str]:
    """Compute truthful coverage headline and outcome discriminator.

    Distinguishes clean completion from partial coverage, failed checks, and
    snapshots where no supported checks applied.
    """
    assessed_clean = [c for c in checks if c.get("status") == "assessed"]
    partial_checks = [c for c in checks if c.get("status") == "partial"]
    failed_checks = [c for c in checks if c.get("status") == "failed"]
    applicable = assessed_clean + partial_checks
    incomplete_count = len(partial_checks) + len(failed_checks)

    if findings:
        f_word = "finding" if len(findings) == 1 else "findings"
        c_word = "check" if len(applicable) == 1 else "checks"
        if incomplete_count > 0:
            inc_word = "check" if incomplete_count == 1 else "checks"
            return (
                f"{len(findings)} {f_word} in {len(applicable)} assessed {c_word} ({incomplete_count} {inc_word} incomplete)",
                "findings_present",
            )
        return (
            f"{len(findings)} {f_word} in {len(applicable)} assessed {c_word}",
            "findings_present",
        )
    if failed_checks and not assessed_clean and not partial_checks:
        return "Audit checks failed to complete", "checks_failed"
    if partial_checks or failed_checks:
        return (
            "No findings in completed checks (incomplete coverage)",
            "no_findings_with_incomplete_coverage",
        )
    if assessed_clean:
        return "No findings in the assessed checks", "no_findings_in_assessed_checks"
    return "No supported checks applied", "no_supported_checks_applied"


def analyze_source_tree(
    root: Path,
    *,
    source_meta: dict[str, Any] | None = None,
    enabled_rules: tuple[str, ...] = V1_RULES,
    execution_backend: str = "local_scanner",
    wall_clock_s: float = 0.0,
) -> dict[str, Any]:
    """Run deterministic read-only static checks on an extracted directory."""

    meta = dict(source_meta or {})
    inventory = _walk_snapshot(root)
    digest = framed_source_digest(inventory.included_files)
    project_key = str(
        meta.get("project_key")
        or (f"gh_name:{meta['repository']}" if meta.get("repository") else f"arc:{meta.get('display_name', 'archive')}")
    )

    findings: list[dict[str, Any]] = []
    evidence: list[dict[str, Any]] = []
    parser_failures: list[dict[str, str]] = []
    checks: list[dict[str, Any]] = []

    if "CFG-ENV-FILE" in enabled_rules:
        checks.append(_check_env_files(inventory, project_key=project_key, findings=findings, evidence=evidence))

    checks.extend(
        _evaluate_python_checks(
            inventory,
            project_key=project_key,
            enabled_rules=enabled_rules,
            findings=findings,
            evidence=evidence,
            parser_failures=parser_failures,
        )
    )

    if "SRC-EXPRESS-COOKIE" in enabled_rules:
        checks.append(
            _check_express_cookie(
                inventory,
                project_key=project_key,
                findings=findings,
                evidence=evidence,
                parser_failures=parser_failures,
            )
        )

    if "CFG-KEY-MATERIAL" in enabled_rules:
        checks.append(
            _check_key_material(
                inventory,
                project_key=project_key,
                findings=findings,
                evidence=evidence,
            )
        )

    pinned_deps: list[dict[str, Any]] = []
    skipped_deps: list[dict[str, str]] = []
    if "DEP-ADVISORY" in enabled_rules:
        pinned_deps, skipped_deps = _extract_pinned_dependencies(inventory)
        checks.append(
            {
                "rule_id": "DEP-ADVISORY",
                "rule_version": "1.0",
                "status": "skipped",
                "reason": (
                    f"Extracted {len(pinned_deps)} exact pin(s); offline/OSV advisory lookup runs on coordinator."
                    if pinned_deps
                    else "No supported exact npm package-lock v2/v3 or PyPI == pins found."
                ),
                "files_examined": len(inventory.manifests) + len(inventory.lockfiles),
                "files_skipped": len(skipped_deps),
            }
        )

    findings.sort(
        key=lambda f: (
            SEVERITY_ORDER.get(f["severity"], 9),
            CONFIDENCE_ORDER.get(f["confidence"], 9),
            f["rule_id"],
            f["path"],
            f["line_start"] or 0,
        )
    )
    total_findings = len(findings)
    truncated_findings = 0
    if total_findings > MAX_PERSISTED_FINDINGS:
        truncated_findings = total_findings - MAX_PERSISTED_FINDINGS
        findings = findings[:MAX_PERSISTED_FINDINGS]
        for idx, item in enumerate(findings, 1):
            item["id"] = f"f-{idx:02d}"

    coverage_headline, outcome_status = summarize_audit_coverage(checks, findings)

    return {
        "schema_version": 1,
        "kind": "application_audit",
        "analyzer": {
            "build": ANALYZER_BUILD,
            "rule_profile_version": RULE_PROFILE_VERSION,
            "enabled_rules": list(enabled_rules),
            "execution_backend": execution_backend,
        },
        "source": {
            "kind": meta.get("kind", "archive"),
            "project_key": project_key,
            **({"project_id": str(meta["project_id"])} if meta.get("project_id") else {}),
            "display_name": meta.get("display_name") or meta.get("repository") or "Uploaded source archive",
            "repository_id": meta.get("repository_id"),
            "repository": meta.get("repository"),
            "submitted_ref": meta.get("submitted_ref") or meta.get("ref"),
            "resolved_sha": meta.get("resolved_sha") or meta.get("commit"),
            "content_digest": digest,
            "digest_version": DIGEST_VERSION_FRAMED_V2,
            "archive_sha256": meta.get("archive_sha256"),
        },
        "inventory": {
            "included_file_count": len(inventory.included_files),
            "included_paths": [rel for _, rel in inventory.included_files[:500]],
            "excluded_count": len(inventory.excluded_paths),
            "excluded_paths": inventory.excluded_paths[:200],
            "oversized_skipped_files": inventory.oversized_paths,
            "languages": inventory.languages,
            "manifests": inventory.manifests,
            "lockfiles": inventory.lockfiles,
            "pinned_dependencies": pinned_deps,
            "skipped_dependencies": skipped_deps[:200],
        },
        "checks": checks,
        "findings": findings,
        "evidence_catalog": evidence,
        "coverage": {
            "headline": coverage_headline,
            "outcome": outcome_status,
            "parser_failures": parser_failures,
            "limits": {
                "max_compressed_bytes": 10 * 1024 * 1024,
                "max_expanded_bytes": MAX_SOURCE_BYTES,
                "max_entries": MAX_SOURCE_FILES,
                "max_file_parse_bytes": MAX_FILE_PARSE_BYTES,
                "max_persisted_findings": MAX_PERSISTED_FINDINGS,
                "total_findings_detected": total_findings,
                "omitted_findings_count": truncated_findings,
                "truncated": truncated_findings > 0,
            },
            "advisory_freshness": {
                "status": "unassessed",
                "reason": "Dependency advisory enrichment has not run yet.",
            },
            "unassessed_categories": [
                "Runtime behavior and deployed web server settings",
                "Authentication architecture and authorization boundaries",
                "Business logic and full end-to-end exploitability",
            ],
        },
        "timings": {
            "wall_clock_s": round(float(wall_clock_s), 3),
        },
    }
