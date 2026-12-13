"""Pydantic schemas for authentication and password recovery endpoints."""

from datetime import datetime
import re
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator


def validate_password_strength(password: str) -> str:
    """Enforce consistent password complexity matching the frontend rules."""
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    has_lower = any(ch.islower() for ch in password)
    has_upper_or_digit = any(ch.isupper() or ch.isdigit() for ch in password)
    if not (has_lower and has_upper_or_digit):
        raise ValueError(
            "Password must include lowercase letters along with an uppercase letter or number."
        )
    return password


class RegisterRequest(BaseModel):
    """Request payload for creating a new user account."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=30)
    password: str = Field(..., min_length=8, max_length=128)
    agreed_to_terms: bool = True

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        cleaned = value.strip()
        if not re.fullmatch(r"[\d\s\-+()]+", cleaned):
            raise ValueError("Phone number contains invalid characters.")
        digits = re.sub(r"\D", "", cleaned)
        if not (7 <= len(digits) <= 15):
            raise ValueError("Phone number must contain 7 to 15 digits.")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @field_validator("agreed_to_terms")
    @classmethod
    def require_terms_acceptance(cls, value: bool) -> bool:
        if not value:
            raise ValueError("You must agree to the Terms & Conditions and Privacy Policy.")
        return value


class LoginRequest(BaseModel):
    """Request payload for user login."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    remember_me: bool = True


class ForgotPasswordRequest(BaseModel):
    """Request payload for initiating password recovery."""

    email: EmailStr


class ResetPasswordRequest(BaseModel):
    """Request payload for verifying reset code and updating password."""

    email: EmailStr
    code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        cleaned = value.strip()
        if not re.fullmatch(r"\d{6}", cleaned):
            raise ValueError("Verification code must be a 6-digit number.")
        return cleaned

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, value: str) -> str:
        return validate_password_strength(value)


class UserResponse(BaseModel):
    """Public user profile returned by authentication endpoints."""

    id: int
    full_name: str
    email: EmailStr
    phone: str
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterResponse(BaseModel):
    """Response returned after successful user registration."""

    message: str
    user: UserResponse


class AuthResponse(BaseModel):
    """Response returned after successful login."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class ForgotPasswordResponse(BaseModel):
    """Response returned after requesting a password recovery code."""

    message: str
    delivery: str
    dev_code: Optional[str] = None


class MessageResponse(BaseModel):
    """Generic status message response."""

    message: str
