import { useState } from "react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/AuthField";
import PasswordField from "../components/PasswordField";
import { MailIcon, PhoneIcon, UserIcon } from "../components/authIcons";
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidPhone,
  registerUser,
} from "../services/authService";

function Register({
  draft,
  onDraftChange,
  onNavigate,
  onOpenTerms,
  onOpenPrivacy,
  onRegisterSuccess,
}) {
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (key, value) => {
    onDraftChange((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const validate = () => {
    const errors = {};
    if (draft.name.trim().length < 2) {
      errors.name = "Full name must be at least 2 characters.";
    }
    if (!isValidEmail(draft.email)) {
      errors.email = "Enter a valid email address.";
    }
    if (!isValidPhone(draft.phone)) {
      errors.phone = "Enter a valid phone number (7–15 digits).";
    }
    const strength = evaluatePasswordStrength(draft.password);
    if (!strength.isAcceptable) {
      errors.password =
        "Use 8+ characters with lowercase letters and an uppercase letter or number.";
    }
    if (!draft.confirmPassword) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (draft.password !== draft.confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    if (!draft.agreedToTerms) {
      errors.agreedToTerms =
        "You must agree to the Terms & Conditions and Privacy Policy.";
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
      const created = registerUser({
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        password: draft.password,
      });
      onRegisterSuccess({
        email: created.email,
        message: `Account created for ${created.name}. You can login now.`,
      });
    } catch (error) {
      setFormError(error.message || "Unable to create account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Join us for seamless sign language translation"
      footer={
        <span>
          Already have an account?{" "}
          <button
            type="button"
            className="auth-link-btn"
            onClick={() => onNavigate("/login")}
          >
            Login
          </button>
        </span>
      }
    >
      {formError && (
        <div className="auth-banner auth-banner-error" role="alert">
          {formError}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <AuthField
          id="register-name"
          label="Full Name"
          type="text"
          placeholder="Enter your full name"
          autoComplete="name"
          icon={<UserIcon />}
          value={draft.name}
          error={fieldErrors.name}
          onChange={(e) => updateField("name", e.target.value)}
        />

        <AuthField
          id="register-email"
          label="Email Address"
          type="email"
          placeholder="Enter your email address"
          autoComplete="email"
          icon={<MailIcon />}
          value={draft.email}
          error={fieldErrors.email}
          onChange={(e) => updateField("email", e.target.value)}
        />

        <AuthField
          id="register-phone"
          label="Phone Number"
          type="tel"
          inputMode="tel"
          placeholder="Enter your phone number"
          autoComplete="tel"
          icon={<PhoneIcon />}
          value={draft.phone}
          error={fieldErrors.phone}
          onChange={(e) => updateField("phone", e.target.value)}
        />

        <PasswordField
          id="register-password"
          label="Password"
          value={draft.password}
          onChange={(e) => updateField("password", e.target.value)}
          placeholder="Create a strong password"
          autoComplete="new-password"
          error={fieldErrors.password}
          showStrength
        />

        <PasswordField
          id="register-confirm-password"
          label="Confirm Password"
          value={draft.confirmPassword}
          onChange={(e) => updateField("confirmPassword", e.target.value)}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
        />

        <div className="auth-field">
          <label className="auth-checkbox-row" htmlFor="register-terms">
            <input
              id="register-terms"
              type="checkbox"
              className="auth-checkbox"
              checked={draft.agreedToTerms}
              onChange={(e) => updateField("agreedToTerms", e.target.checked)}
            />
            <span>
              I agree to the{" "}
              <button
                type="button"
                className="auth-link-btn"
                onClick={onOpenTerms}
              >
                Terms &amp; Conditions
              </button>{" "}
              and{" "}
              <button
                type="button"
                className="auth-link-btn"
                onClick={onOpenPrivacy}
              >
                Privacy Policy
              </button>
              .
            </span>
          </label>
          {fieldErrors.agreedToTerms && (
            <span className="auth-field-error">{fieldErrors.agreedToTerms}</span>
          )}
        </div>

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating Account..." : "Create Account"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default Register;
