"""Database-backed (Supabase PostgreSQL / MySQL) authentication and password recovery logic."""

from datetime import datetime, timedelta, timezone
import logging
import secrets

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import PasswordResetToken, User
from app.schemas.auth import (
    ForgotPasswordResponse,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
)
from app.services.email_service import send_password_reset_email
from app.services.security import create_access_token, hash_secret, verify_secret

logger = logging.getLogger(__name__)


def _utc_now_naive() -> datetime:
    """Return current UTC timestamp without tzinfo to match TIMESTAMP/DATETIME columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def register_user(db: Session, payload: RegisterRequest) -> User:
    """Create a new user in the database after checking email uniqueness."""
    email = normalize_email(str(payload.email))
    existing = db.query(User).filter(User.email == email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "An account with this email already exists. "
                "Please login or use 'Forgot Password?' if you forgot your password."
            ),
        )

    user = User(
        full_name=payload.full_name,
        email=email,
        phone=payload.phone,
        password_hash=hash_secret(payload.password),
        agreed_to_terms=payload.agreed_to_terms,
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "An account with this email already exists. "
                "Please login or use 'Forgot Password?' if you forgot your password."
            ),
        ) from exc

    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: LoginRequest) -> tuple[User, str, int]:
    """Verify credentials against the database and issue a JWT access token."""
    email = normalize_email(str(payload.email))
    user = db.query(User).filter(User.email == email).first()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not created for this email. Please create an account first, then login.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is currently deactivated. Please contact support to reactivate it.",
        )

    if not verify_secret(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong password. Please enter the correct password or use 'Forgot Password?' to change it.",
        )

    settings = get_settings()
    ttl_minutes = (
        settings.jwt_access_token_expire_minutes * 24 * 7
        if payload.remember_me
        else settings.jwt_access_token_expire_minutes
    )
    token, expires_in = create_access_token(user, expires_minutes=ttl_minutes)
    return user, token, expires_in


async def initiate_password_reset(db: Session, email_raw: str) -> ForgotPasswordResponse:
    """Create a reset token in the database and send a 6-digit recovery code via Gmail SMTP."""
    email = normalize_email(email_raw)
    user = db.query(User).filter(User.email == email).first()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account is registered with this email address. Please create an account first.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is deactivated and cannot reset its password.",
        )

    settings = get_settings()
    now = _utc_now_naive()
    expires_at = now + timedelta(minutes=settings.reset_code_expire_minutes)

    # Invalidate previous unused reset tokens for this user
    (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .update({"used_at": now}, synchronize_session=False)
    )

    code = f"{secrets.randbelow(900000) + 100000}"
    token_row = PasswordResetToken(
        user_id=user.id,
        code_hash=hash_secret(code),
        expires_at=expires_at,
    )
    db.add(token_row)
    db.commit()

    try:
        delivery, dev_code = await send_password_reset_email(
            recipient_email=user.email,
            full_name=user.full_name,
            code=code,
        )
    except Exception as exc:
        logger.exception("Failed to send password reset email to %s", user.email)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to send recovery email right now. Please verify SMTP settings or try again later.",
        ) from exc

    return ForgotPasswordResponse(
        message=f"A 6-digit verification code has been sent to {user.email}.",
        delivery=delivery,
        dev_code=dev_code,
    )


def complete_password_reset(db: Session, payload: ResetPasswordRequest) -> None:
    """Validate 6-digit recovery code and update the user's password in the database."""
    email = normalize_email(str(payload.email))
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account is registered with this email address. Please create an account first.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is deactivated and cannot reset its password.",
        )

    now = _utc_now_naive()
    token_row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .order_by(PasswordResetToken.id.desc())
        .first()
    )

    if token_row is None or token_row.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired or is no longer valid. Please click 'Resend code' to request a new one.",
        )

    if not verify_secret(payload.code, token_row.code_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect verification code. Please check the 6-digit code sent to your email and try again.",
        )

    if verify_secret(payload.new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your new password cannot be the same as your current password. Please choose a different password.",
        )

    user.password_hash = hash_secret(payload.new_password)
    token_row.used_at = now
    db.commit()
