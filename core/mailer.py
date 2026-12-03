"""Configurable outbound email provider interface for Cairn account lifecycle emails.

Supported providers (configured via CAIRN_EMAIL_PROVIDER):
- none (default): Honest unavailable state; never claims an email was delivered.
- smtp: Standard SMTP/STARTTLS or SMTPS delivery using Python stdlib smtplib.
- console: Explicit local-development / test sink that records metadata without
  connecting to external mail infrastructure.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from email.message import EmailMessage
import logging
import os
import smtplib
from typing import Any
from urllib.parse import quote, urlparse

logger = logging.getLogger("cairn.mailer")


@dataclass(frozen=True)
class EmailMessagePayload:
    to: str
    subject: str
    text_body: str


@dataclass(frozen=True)
class EmailDeliveryResult:
    delivered: bool
    configured: bool
    provider: str
    detail: str


def _reject_header_crlf(value: str, field: str) -> str:
    if "\r" in value or "\n" in value:
        raise ValueError(f"Header field '{field}' cannot contain line breaks.")
    return value.strip()


def sanitize_app_origin(raw: str) -> str:
    """Validate configured CAIRN_APP_ORIGIN before constructing account email links."""
    origin = str(raw or "").strip().rstrip("/")
    parsed = urlparse(origin)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return "http://localhost:3000"
    allow_insecure = os.getenv("CAIRN_ALLOW_INSECURE_HTTP", "").strip().lower() == "true"
    if (
        parsed.scheme == "http"
        and not allow_insecure
        and parsed.hostname not in ("localhost", "127.0.0.1")
    ):
        raise ValueError("Public CAIRN_APP_ORIGIN must use https.")
    return f"{parsed.scheme}://{parsed.netloc}"


class EmailProvider:
    provider_name: str = "none"

    def is_configured(self) -> bool:
        return False

    def send(self, payload: EmailMessagePayload) -> EmailDeliveryResult:
        raise NotImplementedError


class NullEmailProvider(EmailProvider):
    provider_name = "none"

    def is_configured(self) -> bool:
        return False

    def send(self, payload: EmailMessagePayload) -> EmailDeliveryResult:
        return EmailDeliveryResult(
            delivered=False,
            configured=False,
            provider=self.provider_name,
            detail="Outbound email delivery is not configured on this deployment.",
        )


class ConsoleEmailProvider(EmailProvider):
    """Explicit local/dev opt-in provider (CAIRN_EMAIL_PROVIDER=console)."""

    provider_name = "console"

    def __init__(self, *, sender: str = "no-reply@cairn.local", sink: list[EmailMessagePayload] | None = None):
        self.sender = _reject_header_crlf(sender or "no-reply@cairn.local", "sender")
        self.sink = sink

    def is_configured(self) -> bool:
        return True

    def send(self, payload: EmailMessagePayload) -> EmailDeliveryResult:
        to = _reject_header_crlf(payload.to, "to")
        subject = _reject_header_crlf(payload.subject, "subject")
        clean = EmailMessagePayload(to=to, subject=subject, text_body=payload.text_body)
        if self.sink is not None:
            self.sink.append(clean)
        logger.info("Cairn console email sink recorded message to=%s subject=%s", to, subject)
        return EmailDeliveryResult(
            delivered=True,
            configured=True,
            provider=self.provider_name,
            detail="Recorded by local console email provider.",
        )


class SmtpEmailProvider(EmailProvider):
    provider_name = "smtp"

    def __init__(
        self,
        *,
        host: str,
        port: int,
        sender: str,
        username: str = "",
        password: str = "",
        use_starttls: bool = True,
        use_ssl: bool = False,
        timeout_s: float = 10.0,
    ):
        self.host = _reject_header_crlf(host, "host")
        self.port = int(port)
        self.sender = _reject_header_crlf(sender, "sender")
        self.username = username
        self.password = password
        self.use_starttls = bool(use_starttls)
        self.use_ssl = bool(use_ssl)
        self.timeout_s = float(timeout_s)

    def is_configured(self) -> bool:
        return bool(self.host and self.sender and 1 <= self.port <= 65535)

    def build_mime(self, payload: EmailMessagePayload) -> EmailMessage:
        to = _reject_header_crlf(payload.to, "to")
        subject = _reject_header_crlf(payload.subject, "subject")
        msg = EmailMessage()
        msg["From"] = self.sender
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(payload.text_body)
        return msg

    def send(self, payload: EmailMessagePayload) -> EmailDeliveryResult:
        if not self.is_configured():
            return EmailDeliveryResult(
                delivered=False,
                configured=False,
                provider=self.provider_name,
                detail="SMTP host or sender address is incomplete.",
            )
        msg = self.build_mime(payload)
        try:
            if self.use_ssl:
                with smtplib.SMTP_SSL(self.host, self.port, timeout=self.timeout_s) as client:
                    if self.username:
                        client.login(self.username, self.password)
                    client.send_message(msg)
            else:
                with smtplib.SMTP(self.host, self.port, timeout=self.timeout_s) as client:
                    if self.use_starttls:
                        client.starttls()
                    if self.username:
                        client.login(self.username, self.password)
                    client.send_message(msg)
            return EmailDeliveryResult(
                delivered=True,
                configured=True,
                provider=self.provider_name,
                detail="Delivered via SMTP.",
            )
        except Exception as exc:
            logger.error("SMTP delivery failed (%s)", type(exc).__name__)
            return EmailDeliveryResult(
                delivered=False,
                configured=True,
                provider=self.provider_name,
                detail="Outbound email provider rejected or timed out during delivery.",
            )


def build_mailer(config: Mapping[str, Any]) -> EmailProvider:
    """Instantiate the configured email provider from Flask config or env mapping."""
    provider = str(config.get("EMAIL_PROVIDER") or "none").strip().lower()
    sender = str(config.get("EMAIL_FROM") or "").strip()
    if provider == "console":
        return ConsoleEmailProvider(
            sender=sender or "no-reply@cairn.local",
            sink=config.get("EMAIL_TEST_SINK"),
        )
    if provider == "smtp":
        host = str(config.get("SMTP_HOST") or "").strip()
        try:
            port = int(config.get("SMTP_PORT") or 587)
        except (TypeError, ValueError):
            port = 587
        use_starttls = str(config.get("SMTP_STARTTLS", "true")).lower() in ("1", "true", "yes")
        use_ssl = str(config.get("SMTP_SSL", "false")).lower() in ("1", "true", "yes")
        smtp = SmtpEmailProvider(
            host=host,
            port=port,
            sender=sender,
            username=str(config.get("SMTP_USER") or ""),
            password=str(config.get("SMTP_PASSWORD") or ""),
            use_starttls=use_starttls,
            use_ssl=use_ssl,
        )
        return smtp if smtp.is_configured() else NullEmailProvider()
    return NullEmailProvider()


def mailer_capability_status(config: Mapping[str, Any]) -> str:
    return "available" if build_mailer(config).is_configured() else "unavailable"


def build_verification_email(to_email: str, *, raw_token: str, app_origin: str) -> EmailMessagePayload:
    origin = sanitize_app_origin(app_origin)
    verify_url = f"{origin}/verify-email?token={quote(raw_token, safe='')}"
    return EmailMessagePayload(
        to=to_email,
        subject="Verify your Cairn email address",
        text_body=(
            "Confirm your email address for your Cairn workspace:\n\n"
            f"{verify_url}\n\n"
            "This single-use link expires in 24 hours. If you did not create a Cairn account, you can ignore this message.\n"
        ),
    )


def build_password_reset_email(to_email: str, *, raw_token: str, app_origin: str) -> EmailMessagePayload:
    origin = sanitize_app_origin(app_origin)
    reset_url = f"{origin}/reset-password?token={quote(raw_token, safe='')}"
    return EmailMessagePayload(
        to=to_email,
        subject="Reset your Cairn workspace password",
        text_body=(
            "A password reset was requested for your Cairn workspace account:\n\n"
            f"{reset_url}\n\n"
            "This single-use link expires in 60 minutes. Resetting your password signs out all active sessions.\n"
            "If you did not request a reset, you can ignore this message and your password will remain unchanged.\n"
        ),
    )
