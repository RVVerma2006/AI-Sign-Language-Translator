import { useState } from "react";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";
import {
  evaluatePasswordStrength,
  isValidEmail,
  registerUser,
} from "../services/authService";

function Register({ onNavigate, onRegisterSuccess }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const errors = {};
    if (name.trim().length < 2) {
      errors.name = "Full name must be at least 2 characters.";
    }
    if (!isValidEmail(email)) {
      errors.email = "Enter a valid email address.";
    }
    const strength = evaluatePasswordStrength(password);
    if (!strength.isAcceptable) {
      errors.password =
        "Use 8+ characters with lowercase letters and an uppercase letter or number.";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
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
      const created = registerUser({ name, email, password });
      onRegisterSuccess({
        email: created.email,
        message: `Account created for ${created.name}. You can sign in now.`,
      });
    } catch (error) {
      setFormError(error.message || "Unable to create account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Register locally to save your profile in this browser (no database required)."
      footer={
        <>
          Already have an account?{" "}
          <button
            type="button"
            className="auth-link-btn"
            onClick={() => onNavigate("/login")}
          >
            Sign in
          </button>
        </>
      }
    >
      {formError && (
        <div className="auth-banner auth-banner-error" role="alert">
          {formError}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label className="auth-label" htmlFor="register-name">
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            className={`auth-input ${fieldErrors.name ? "auth-input-error" : ""}`}
            placeholder="Aarav Sharma"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) {
                setFieldErrors((prev) => ({ ...prev, name: "" }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name && (
            <span className="auth-field-error">{fieldErrors.name}</span>
          )}
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="register-email">
            Email address
          </label>
          <input
            id="register-email"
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
          id="register-password"
          label="Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: "" }));
            }
          }}
          placeholder="Create a strong password"
          autoComplete="new-password"
          error={fieldErrors.password}
          showStrength
        />

        <PasswordField
          id="register-confirm-password"
          label="Confirm password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
            }
          }}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
        />

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating account..." : "Create Account"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default Register;
