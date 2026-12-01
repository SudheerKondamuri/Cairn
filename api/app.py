"""Cairn ledger HTTP API."""

from __future__ import annotations

import os
import secrets
import hashlib
import re
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from flask import Flask, current_app, request

from core.bundles import BundleValidationError, validate_source_archive

from .investigation_validation import validate_investigation_form
from .repository import RepositoryError, RunRepository
from .security import ApiRequestGuard
from .validation import ValidationError, validate_run_payload


def create_app(
    config: Mapping[str, Any] | None = None,
    repository: RunRepository | Any | None = None,
) -> Flask:
    """Create an API app, optionally with an injected repository."""

    app = Flask(__name__)
    app.config.from_mapping(
        DATABASE_URL=os.getenv("DATABASE_URL"),
        UPLOAD_ROOT=os.getenv("CAIRN_UPLOAD_ROOT", "/var/lib/cairn/uploads"),
        MAX_CONTENT_LENGTH=250 * 1024 * 1024,
        JSON_SORT_KEYS=True,
        API_KEY=os.getenv("CAIRN_API_KEY", ""),
        CHAT_BASE_URL=os.getenv("CAIRN_CHAT_BASE_URL", ""),
        CHAT_MODEL=os.getenv("CAIRN_CHAT_MODEL", ""),
        CHAT_API_KEY=os.getenv("CAIRN_CHAT_API_KEY", ""),
        INVITED_IDENTITIES=os.getenv("CAIRN_INVITED_IDENTITIES", ""),
        LOCAL_ACCESS=os.getenv("CAIRN_ACCESS_MODE", "hosted") == "local",
        ADMIN_IDENTITIES=os.getenv("CAIRN_ADMIN_IDENTITIES", ""),
        PASSWORD_AUTH=os.getenv("CAIRN_PASSWORD_AUTH", "true").lower() in ("1", "true", "yes"),
        APP_ORIGIN=os.getenv("CAIRN_APP_ORIGIN", "http://localhost:3000"),
        EMAIL_PROVIDER=os.getenv("CAIRN_EMAIL_PROVIDER", "none"),
        EMAIL_FROM=os.getenv("CAIRN_EMAIL_FROM", ""),
        SMTP_HOST=os.getenv("CAIRN_SMTP_HOST", ""),
        SMTP_PORT=int(os.getenv("CAIRN_SMTP_PORT", "587") or "587"),
        SMTP_USER=os.getenv("CAIRN_SMTP_USER", ""),
        SMTP_PASSWORD=os.getenv("CAIRN_SMTP_PASSWORD", ""),
        SMTP_STARTTLS=os.getenv("CAIRN_SMTP_STARTTLS", "true").lower() in ("1", "true", "yes"),
        SMTP_SSL=os.getenv("CAIRN_SMTP_SSL", "false").lower() in ("1", "true", "yes"),
        MFA_ENCRYPTION_KEY=os.getenv("CAIRN_MFA_ENCRYPTION_KEY", ""),
        REQUIRE_EMAIL_VERIFICATION=os.getenv("CAIRN_REQUIRE_EMAIL_VERIFICATION", "false").lower() in ("1", "true", "yes"),
        FEATURE_APPLICATION_AUDIT=os.getenv("CAIRN_FEATURE_APPLICATION_AUDIT", "false").lower() in ("1", "true", "yes"),
        FEATURE_CLAIM_REVIEW=os.getenv("CAIRN_FEATURE_CLAIM_REVIEW", "true").lower() in ("1", "true", "yes"),
        CAPABILITY_LOCAL_SCANNER=os.getenv("CAIRN_LOCAL_SCANNER_ENABLED", "false").lower() in ("1", "true", "yes"),
        CAPABILITY_CLOUD_ISOLATION=bool(
            (val := (os.getenv("CELESTO_API_KEY") or os.getenv("CELESTO_API_TOKEN") or "").strip())
            and val != "replace-me"
        ),
        CAPABILITY_GITHUB_APP=bool((os.getenv("GITHUB_APP_ID") or os.getenv("GITHUB_APP_SLUG") or "").strip()),
        API_RATE_LIMIT=int(os.getenv("CAIRN_API_RATE_LIMIT", "60")),
        API_RATE_WINDOW_S=float(os.getenv("CAIRN_API_RATE_WINDOW_S", "60")),
    )
    if config:
        app.config.update(config)

    app.extensions["run_repository"] = (
        repository
        if repository is not None
        else RunRepository(dsn=app.config.get("DATABASE_URL"))
    )
    app.extensions["api_guard"] = ApiRequestGuard(
        api_key=str(app.config["API_KEY"]),
        require_auth=True,
        rate_limit=int(app.config["API_RATE_LIMIT"]),
        window_s=float(app.config["API_RATE_WINDOW_S"]),
    )

    @app.before_request
    def protect_api() -> tuple[dict[str, str], int] | tuple[dict[str, str], int, dict[str, str]] | None:
        if not request.path.startswith("/api/"):
            return None
        guard: ApiRequestGuard = app.extensions["api_guard"]
        supplied = request.headers.get("X-Cairn-API-Key")
        if not supplied:
            authorization = request.headers.get("Authorization", "")
            if authorization.startswith("Bearer "):
                supplied = authorization[7:].strip()
        message, status, retry_after = guard.check(
            client_id=(hashlib.sha256(request.headers.get("X-Cairn-Session", "").encode()).hexdigest() if request.headers.get("X-Cairn-Session") else request.remote_addr or "unknown"),
            supplied_key=supplied,
        )
        if status == 200:
            return None
        if retry_after is not None:
            return {"error": message}, status, {"Retry-After": str(retry_after)}
        return {"error": message}, status

    @app.get("/health")
    def health() -> tuple[dict[str, str], int]:
        # Health is intentionally process-level and does not force a lazy DB
        # connection. Database readiness is reported by /ready.
        return {"status": "ok"}, 200

    @app.get("/ready")
    def ready() -> tuple[dict[str, str], int]:
        """Report whether the API can reach its ledger dependency."""

        guard: ApiRequestGuard = app.extensions["api_guard"]
        if guard.configuration_error:
            return {"status": "not_ready", "error": "api authentication is not configured"}, 503
        try:
            _repository().list_runs()
        except RepositoryError:
            app.logger.exception("ledger is not ready")
            return {"status": "not_ready", "error": "database unavailable"}, 503
        return {"status": "ready"}, 200

    @app.get("/api/runs")
    def list_runs() -> tuple[list[dict[str, Any]], int]:
        try:
            runs = _repository().list_runs()
        except RepositoryError:
            app.logger.exception("unable to list ledger runs")
            return [{"error": "database unavailable"}], 503
        return runs, 200

    @app.post("/api/runs")
    def create_run() -> tuple[dict[str, Any], int]:
        if not request.is_json:
            return {"error": "request body must be JSON"}, 400

        payload = request.get_json(silent=True)
        try:
            values = validate_run_payload(payload)
        except ValidationError as exc:
            return {"error": "invalid request", **exc.as_dict()}, 400

        try:
            run = _repository().create_run(**values)
        except RepositoryError:
            app.logger.exception("unable to create ledger run")
            return {"error": "database unavailable"}, 503
        return run, 201

    @app.post("/api/investigations")
    def create_investigation() -> tuple[dict[str, Any], int]:
        source = request.files.get("source")
        if source is None:
            return {"error": "invalid request", "field": "source", "message": "file is required"}, 400
        try:
            spec = validate_investigation_form(
                request.form.get("report"),
                request.form.get("manifest"),
            )
        except ValueError as exc:
            return {"error": "invalid request", "field": "manifest", "message": str(exc)}, 400

        investigation_id = f"inv-{secrets.token_hex(12)}"
        upload_root = Path(app.config["UPLOAD_ROOT"])
        upload_root.mkdir(parents=True, exist_ok=True)
        temporary = upload_root / f".{investigation_id}.upload"
        final_path = upload_root / f"{investigation_id}.tar.gz"
        try:
            source.save(temporary)
            validate_source_archive(temporary)
            temporary.replace(final_path)
            _repository().create_investigation(
                investigation_id=investigation_id,
                report=spec.report,
                manifest=spec.as_dict(),
                source_path=final_path.name,
            )
        except BundleValidationError as exc:
            temporary.unlink(missing_ok=True)
            return {"error": "invalid source archive", "message": str(exc)}, 400
        except RepositoryError:
            temporary.unlink(missing_ok=True)
            final_path.unlink(missing_ok=True)
            app.logger.exception("unable to queue investigation")
            return {"error": "database unavailable"}, 503
        except OSError:
            temporary.unlink(missing_ok=True)
            final_path.unlink(missing_ok=True)
            app.logger.exception("unable to store investigation source")
            return {"error": "source storage unavailable"}, 503
        return {"investigation_id": investigation_id, "status": "queued"}, 202

    @app.get("/api/investigations")
    def list_investigations() -> tuple[dict[str, Any], int]:
        try:
            limit = int(request.args.get("limit", "25"))
        except ValueError:
            return {"error": "limit must be an integer"}, 400
        cursor = request.args.get("cursor", "")
        query = request.args.get("q", "")
        status = request.args.get("status", "")
        if not 1 <= limit <= 50 or len(query) > 100 or (cursor and not re.fullmatch(r"inv-[a-zA-Z0-9-]{1,100}", cursor)) or status not in {"", "queued", "running", "completed", "failed"}:
            return {"error": "invalid history filters"}, 400
        try:
            return _repository().list_investigations(limit=limit, cursor=cursor, query=query, status=status), 200
        except RepositoryError:
            app.logger.exception("unable to list investigations")
            return {"error": "database unavailable"}, 503

    @app.get("/api/investigations/<investigation_id>")
    def get_investigation(investigation_id: str) -> tuple[dict[str, Any], int]:
        try:
            investigation = _repository().get_investigation(investigation_id)
        except RepositoryError:
            app.logger.exception("unable to get investigation")
            return {"error": "database unavailable"}, 503
        if investigation is None:
            return {"error": "not found"}, 404
        public = {key: value for key, value in investigation.items() if key != "source_path"}
        return public, 200

    from .workspace_api import register_workspace_api
    register_workspace_api(app)
    return app


def _repository() -> RunRepository | Any:
    return current_app.extensions["run_repository"]


app = create_app()


if __name__ == "__main__":  # pragma: no cover - used by the container.
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("API_PORT", "8080")),
    )
