"""SMTP email delivery service for password recovery codes."""

import asyncio
from email.message import EmailMessage
import html
import logging
import smtplib
import ssl

from app.config import get_settings

logger = logging.getLogger(__name__)


def is_smtp_configured() -> bool:
    """Return True when SMTP credentials are present in environment config."""
    settings = get_settings()
    return bool(settings.smtp_host and settings.smtp_user.strip() and settings.smtp_password.strip())


def _build_reset_email(recipient_email: str, full_name: str, code: str, expires_minutes: int) -> EmailMessage:
    settings = get_settings()
    from_email = settings.smtp_from_email.strip() or settings.smtp_user.strip()
    from_header = f"{settings.smtp_from_name} <{from_email}>"

    msg = EmailMessage()
    msg["Subject"] = "Password Reset Verification Code - AI Sign Language Translator"
    msg["From"] = from_header
    msg["To"] = recipient_email

    msg.set_content(
        f"Hello {full_name},\n\n"
        f"We received a request to reset your password for AI Sign Language Translator.\n\n"
        f"Your 6-digit verification code is: {code}\n\n"
        f"This code expires in {expires_minutes} minutes.\n"
        f"If you did not request a password reset, you can safely ignore this email.\n"
    )

    safe_name = html.escape(full_name)
    msg.add_alternative(
        f"""\
<!DOCTYPE html>
<html>
  <body style="font-family: Arial, sans-serif; background:#f5f7fb; padding:24px; color:#0f172a;">
    <div style="max-width:480px; margin:0 auto; background:#ffffff; border-radius:14px; padding:28px; border:1px solid #e2e8f0;">
      <h2 style="margin:0 0 12px; color:#0f172a;">Password Reset Request</h2>
      <p style="margin:0 0 16px; color:#475569; line-height:1.5;">
        Hello {safe_name},<br/>
        Use the verification code below to reset your <strong>AI Sign Language Translator</strong> password:
      </p>
      <div style="margin:20px 0; padding:14px 20px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; text-align:center;">
        <span style="font-size:28px; font-weight:700; letter-spacing:6px; color:#1668ff;">{code}</span>
      </div>
      <p style="margin:0; font-size:13px; color:#64748b; line-height:1.5;">
        This code expires in {expires_minutes} minutes. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>
""",
        subtype="html",
    )
    return msg


def _authenticate_smtp(server: smtplib.SMTP, username: str, password: str) -> None:
    """Authenticate using AUTH LOGIN when advertised to avoid Gmail PLAIN disconnect."""
    server.user = username
    server.password = password
    auth_methods = server.esmtp_features.get("auth", "").upper().split()
    if "LOGIN" in auth_methods:
        code, resp = server.auth("LOGIN", server.auth_login)
        if code not in (235, 503):
            raise smtplib.SMTPAuthenticationError(code, resp)
        return
    server.login(username, password)


def _send_smtp_sync(message: EmailMessage) -> None:
    settings = get_settings()
    username = settings.smtp_user.strip()
    # Strip spaces in case a 16-letter Google App Password was pasted with spaces
    password = settings.smtp_password.replace(" ", "").strip()
    context = ssl.create_default_context()

    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15, context=context) as server:
            server.ehlo()
            _authenticate_smtp(server, username, password)
            server.send_message(message)
        return

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
        server.ehlo()
        server.starttls(context=context)
        server.ehlo()
        _authenticate_smtp(server, username, password)
        server.send_message(message)


async def send_password_reset_email(
    recipient_email: str,
    full_name: str,
    code: str,
) -> tuple[str, str | None]:
    """
    Send a password reset code email via configured SMTP.

    Returns (delivery_mode, dev_code):
    - ("email", None) when sent via SMTP
    - ("dev_console", code) when SMTP_PASSWORD is not configured in debug mode
    """
    settings = get_settings()
    if not is_smtp_configured():
        if settings.debug:
            logger.warning(
                "[DEV EMAIL FALLBACK] SMTP_PASSWORD not set. Password reset code for %s is: %s",
                recipient_email,
                code,
            )
            return "dev_console", code
        raise RuntimeError("SMTP email service is not configured.")

    email_msg = _build_reset_email(
        recipient_email=recipient_email,
        full_name=full_name,
        code=code,
        expires_minutes=settings.reset_code_expire_minutes,
    )
    await asyncio.to_thread(_send_smtp_sync, email_msg)
    logger.info("Sent password reset email to %s via %s", recipient_email, settings.smtp_host)
    return "email", None
