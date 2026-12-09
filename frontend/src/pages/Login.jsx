import { useEffect, useState } from "react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/AuthField";
import PasswordField from "../components/PasswordField";
import { MailIcon } from "../components/authIcons";
import { isValidEmail, loginUser } from "../services/authService";

function Login({
  onNavigate,
  onLoginSuccess,
  noticeMessage = "",
  prefilledEmail = "",
}) {
  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState("");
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
      const session = loginUser({ email, password, rememberMe: true });
      onLoginSuccess(session);
    } catch (error) {
      setFormError(error.message || "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome Back!"
      subtitle="Sign in to continue your translation journey."
      footer={
        <button
          type="button"
          className="auth-home-return"
          onClick={() => onNavigate("/")}
        >
          &larr; Back to Home Page
        </button>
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
        <AuthField
          id="login-email"
          label="Email"
          type="email"
          placeholder="Enter your email address"
          autoComplete="email"
          icon={<MailIcon />}
          value={email}
          error={fieldErrors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: "" }));
            }
          }}
        />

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
        />

        <div className="auth-links-row">
          <span>
            New here?{" "}
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => onNavigate("/register")}
            >
              Create Account
            </button>
          </span>

          <button
            type="button"
            className="auth-link-btn"
            onClick={() => onNavigate("/forgot-password", { email })}
          >
            Forgot Password?
          </button>
        </div>

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Logging in..." : "Login"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default Login;
