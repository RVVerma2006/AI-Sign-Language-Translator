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
  onShowToast,
}) {
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (key, value) => {
    onDraftChange((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const validate = () => {
    const errors = {};
    if (!draft.name.trim()) {
      errors.name = "Please enter your full name.";
    } else if (draft.name.trim().length < 2) {
      errors.name = "Full name must be at least 2 characters long.";
    }
    if (!draft.email.trim()) {
      errors.email = "Please enter your email address.";
    } else if (!isValidEmail(draft.email)) {
      errors.email = "Please enter a valid email address (for example, name@example.com).";
    }
    if (!draft.phone.trim()) {
      errors.phone = "Please enter your phone number.";
    } else if (!isValidPhone(draft.phone)) {
      errors.phone = "Please enter a valid phone number containing 7 to 15 digits.";
    }
    const strength = evaluatePasswordStrength(draft.password);
    if (!draft.password) {
      errors.password = "Please create a password.";
    } else if (!strength.isAcceptable) {
      errors.password =
        "Password must be at least 8 characters long and include lowercase letters along with an uppercase letter or number.";
    }
    if (!draft.confirmPassword) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (draft.password !== draft.confirmPassword) {
      errors.confirmPassword =
        "Passwords do not match. Please re-enter the same password in both fields.";
    }
    if (!draft.agreedToTerms) {
      errors.agreedToTerms =
        "Please agree to the Terms & Conditions and Privacy Policy to create your account.";
    }
    setFieldErrors(errors);

    const firstError =
      errors.name ||
      errors.email ||
      errors.phone ||
      errors.password ||
      errors.confirmPassword ||
      errors.agreedToTerms;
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
      const created = await registerUser({
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        password: draft.password,
        agreedToTerms: draft.agreedToTerms,
      });
      onRegisterSuccess({
        email: created.user.email,
        message: created.message || `Account created for ${created.user.name}. You can login now.`,
      });
    } catch (error) {
      onShowToast?.({
        type: "error",
        message: error.message || "Unable to create account.",
      });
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
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <AuthField
          id="register-name"
          label="Full Name"
          type="text"
          placeholder="Enter your full name"
          autoComplete="name"
          icon={<UserIcon />}
          value={draft.name}
          hasError={Boolean(fieldErrors.name)}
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
          hasError={Boolean(fieldErrors.email)}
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
          hasError={Boolean(fieldErrors.phone)}
          onChange={(e) => updateField("phone", e.target.value)}
        />

        <PasswordField
          id="register-password"
          label="Password"
          value={draft.password}
          onChange={(e) => updateField("password", e.target.value)}
          placeholder="Create a strong password"
          autoComplete="new-password"
          hasError={Boolean(fieldErrors.password)}
          showStrength
        />

        <PasswordField
          id="register-confirm-password"
          label="Confirm Password"
          value={draft.confirmPassword}
          onChange={(e) => updateField("confirmPassword", e.target.value)}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          hasError={Boolean(fieldErrors.confirmPassword)}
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
