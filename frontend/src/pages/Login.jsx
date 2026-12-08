import { useEffect, useState } from "react";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";
import {
  continueAsGuest,
  DEMO_ACCOUNT,
  isValidEmail,
  loginUser,
} from "../services/authService";

function Login({
  onNavigate,
  onLoginSuccess,
  noticeMessage = "",
  prefilledEmail = "",
}) {
  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

  const validate = () => {
    const errors = {};
    if (!isValidEmail(email)) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Password is required.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormError("");
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const session = loginUser({ email, password, rememberMe });
      onLoginSuccess(session);
    } catch (error) {
      setFormError(error.message || "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = () => {
    setEmail(DEMO_ACCOUNT.email);
    setPassword(DEMO_ACCOUNT.password);
    setFieldErrors({});
    setFormError("");
  };

  const handleGuestAccess = () => {
    const session = continueAsGuest();
    onLoginSuccess(session);
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your real-time ISL translation workspace."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <button
            type="button"
            className="auth-link-btn"
            onClick={() => onNavigate("/register")}
          >
            Create an account
          </button>
        </>
      }
    >
      {noticeMessage && (
        <div className="auth-banner auth-banner-success" role="status">
          {noticeMessage}
        </div>
      )}

      {formError && (
        <div className="auth-banner auth-banner-error" role="alert">
          {formError}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label className="auth-label" htmlFor="login-email">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            className={`auth-input ${fieldErrors.email ? "auth-input-error" : ""}`}
            placeholder="you@example.com"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: "" }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && (
            <span className="auth-field-error">{fieldErrors.email}</span>
          )}
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: "" }));
            }
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={fieldErrors.password}
          rightLabelAction={
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => onNavigate("/forgot-password", { email })}
            >
              Forgot password?
            </button>
          }
        />

        <div className="auth-row-between">
          <label className="auth-checkbox-label">
            <input
              type="checkbox"
              className="auth-checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            Remember me on this device
          </label>
        </div>

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in..." : "Sign In"}
        </button>

        <div className="auth-demo-box">
          <div className="auth-demo-creds">
            <span>Demo credentials (no database):</span>
            <code>
              {DEMO_ACCOUNT.email} / {DEMO_ACCOUNT.password}
            </code>
          </div>
          <button
            type="button"
            className="btn btn-small"
            onClick={handleFillDemo}
          >
            Fill Demo
          </button>
        </div>

        <div className="auth-divider">or</div>

        <button
          type="button"
          className="auth-secondary-btn"
          onClick={handleGuestAccess}
        >
          Continue as Guest
        </button>
      </form>
    </AuthLayout>
  );
}

export default Login;
