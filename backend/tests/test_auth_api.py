"""Integration tests for FastAPI authentication endpoints."""

import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.database import Base, get_db
from app.main import app


class TestAuthEndpoints(unittest.TestCase):
    """Test register, login, /me, forgot-password, and reset-password routes."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        cls.TestingSessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=cls.engine,
        )
        Base.metadata.create_all(bind=cls.engine)

    @classmethod
    def tearDownClass(cls) -> None:
        Base.metadata.drop_all(bind=cls.engine)
        cls.engine.dispose()

    def setUp(self) -> None:
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)

        def override_get_db():
            db = self.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_full_auth_and_password_reset_lifecycle(self) -> None:
        # 0. Login with unregistered email -> 404 explicit message
        unregistered_login = self.client.post(
            "/api/auth/login",
            json={"email": "missing@example.com", "password": "Password123"},
        )
        self.assertEqual(unregistered_login.status_code, 404)
        self.assertIn("Account not created", unregistered_login.json()["detail"])

        # 0b. Forgot password with unregistered email -> 404 explicit message
        unregistered_forgot = self.client.post(
            "/api/auth/forgot-password",
            json={"email": "missing@example.com"},
        )
        self.assertEqual(unregistered_forgot.status_code, 404)
        self.assertIn("No account is registered", unregistered_forgot.json()["detail"])

        # 1. Register user
        reg_resp = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Rajendra Verma",
                "email": "Rajendra@Example.com",
                "phone": "+91 98765 43210",
                "password": "Password123",
                "agreed_to_terms": True,
            },
        )
        self.assertEqual(reg_resp.status_code, 201)
        reg_data = reg_resp.json()
        self.assertEqual(reg_data["user"]["email"], "rajendra@example.com")

        # 2. Duplicate registration rejected with 409
        dup_resp = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Rajendra Verma",
                "email": "rajendra@example.com",
                "phone": "+91 98765 43210",
                "password": "Password123",
                "agreed_to_terms": True,
            },
        )
        self.assertEqual(dup_resp.status_code, 409)

        # 3. Wrong password returns 401 with explicit Forgot Password guidance
        bad_login = self.client.post(
            "/api/auth/login",
            json={"email": "rajendra@example.com", "password": "WrongPassword1"},
        )
        self.assertEqual(bad_login.status_code, 401)
        self.assertIn("Wrong password", bad_login.json()["detail"])

        # 4. Valid login returns JWT token and /me resolves user
        login_resp = self.client.post(
            "/api/auth/login",
            json={"email": "rajendra@example.com", "password": "Password123"},
        )
        self.assertEqual(login_resp.status_code, 200)
        token = login_resp.json()["access_token"]

        me_resp = self.client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.json()["full_name"], "Rajendra Verma")

        # 5. Forgot password generates code and invokes email sender
        captured_codes: list[str] = []

        async def fake_send(recipient_email: str, full_name: str, code: str):
            captured_codes.append(code)
            return "dev_console", code

        with patch("app.services.auth_service.send_password_reset_email", new=AsyncMock(side_effect=fake_send)):
            forgot_resp = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "rajendra@example.com"},
            )
        self.assertEqual(forgot_resp.status_code, 200)
        self.assertEqual(len(captured_codes), 1)
        code = captured_codes[0]

        # 6. Wrong reset code returns 400
        bad_reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "email": "rajendra@example.com",
                "code": "000000" if code != "000000" else "111111",
                "new_password": "NewPassword9",
            },
        )
        self.assertEqual(bad_reset.status_code, 400)

        # 6b. Resetting to the same current password returns 400
        same_reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "email": "rajendra@example.com",
                "code": code,
                "new_password": "Password123",
            },
        )
        self.assertEqual(same_reset.status_code, 400)
        self.assertIn("cannot be the same", same_reset.json()["detail"])

        # 7. Valid reset updates password; old password fails, new password succeeds
        ok_reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "email": "rajendra@example.com",
                "code": code,
                "new_password": "NewPassword9",
            },
        )
        self.assertEqual(ok_reset.status_code, 200)

        old_login = self.client.post(
            "/api/auth/login",
            json={"email": "rajendra@example.com", "password": "Password123"},
        )
        self.assertEqual(old_login.status_code, 401)

        new_login = self.client.post(
            "/api/auth/login",
            json={"email": "rajendra@example.com", "password": "NewPassword9"},
        )
        self.assertEqual(new_login.status_code, 200)
