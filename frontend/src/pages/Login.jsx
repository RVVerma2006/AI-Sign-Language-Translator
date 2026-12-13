import { useEffect, useState } from "react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/AuthField";
import PasswordField from "../components/PasswordField";
import { MailIcon } from "../components/authIcons";
import { isValidEmail, loginUser } from "../services/authService";

function Login({
  onNavigate,
  onLoginSuccess,
  onShowToast,
  prefilledEmail = "",
}) {
  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

  const validate = () => {
    const errors = {};
    if (!email.trim()) {
      errors.email = "Please enter your email address.";
    } else if (!isValidEmail(email)) {
      errors.email = "Please enter a valid email address (for example, name@example.com).";
    }
    if (!password) {
      errors.password = "Please enter your password.";
    }
    setFieldErrors(errors);

    const firstError = errors.email || errors.password;
    if (firstError) {
      onShowToast?.({ type: "error", message: firstError });
      return false;
    }
    return true;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const session = await loginUser({ email, password, rememberMe: true });
      onLoginSuccess(session);
    } catch (error) {
      onShowToast?.({
        type: "error",
        message: error.message || "Unable to sign in.",
      });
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
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <AuthField
          id="login-email"
          label="Email"
          type="email"
          placeholder="Enter your email address"
          autoComplete="email"
          icon={<MailIcon />}
          value={email}
          hasError={Boolean(fieldErrors.email)}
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
          hasError={Boolean(fieldErrors.password)}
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
