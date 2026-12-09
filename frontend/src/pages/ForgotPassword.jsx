import { useEffect, useState } from "react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/AuthField";
import PasswordField from "../components/PasswordField";
import { MailIcon } from "../components/authIcons";
import {
  evaluatePasswordStrength,
  isValidEmail,
  requestPasswordReset,
  resetPassword,
} from "../services/authService";

function ForgotPassword({
  onNavigate,
  onResetSuccess,
  prefilledEmail = "",
}) {
  const [step, setStep] = useState("request"); // "request" | "verify" | "done"
  const [email, setEmail] = useState(prefilledEmail);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

  const handleRequestSubmit = (event) => {
    event.preventDefault();
    setFormError("");
    if (!isValidEmail(email)) {
      setFieldErrors({ email: "Enter a valid email address." });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = requestPasswordReset(email);
      setEmail(result.email);
      setDemoCode(result.demoCode);
      setFieldErrors({});
      setStep("verify");
    } catch (error) {
      setFormError(error.message || "Unable to send recovery email.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = (event) => {
    event.preventDefault();
    setFormError("");

    const errors = {};
    if (!/^\d{6}$/.test(code.trim())) {
      errors.code = "Enter the 6-digit verification code.";
    }
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isAcceptable) {
      errors.newPassword =
        "Use 8+ characters with lowercase letters and an uppercase letter or number.";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your new password.";
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      resetPassword({ email, code, newPassword });
      setStep("done");
    } catch (error) {
      setFormError(error.message || "Unable to reset password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = () => {
    setFormError("");
    try {
      const result = requestPasswordReset(email);
      setDemoCode(result.demoCode);
    } catch (error) {
      setFormError(error.message || "Unable to resend recovery code.");
    }
  };

  const subtitleByStep = {
    request: "Enter your registered email to receive a password recovery link.",
    verify: `Enter the 6-digit code generated for ${email} and choose a new password.`,
    done: "Your password has been updated. You can now sign in with your new password.",
  };

  return (
    <AuthLayout
      title={step === "done" ? "Password Updated" : "Forgot Password"}
      subtitle={subtitleByStep[step]}
      footer={
        <>
          <span>
            Don&apos;t have an account?{" "}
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
            className="auth-back-link"
            onClick={() => onNavigate("/login", { email })}
          >
            &larr; Back to Login
          </button>
        </>
      }
    >
      {formError && (
        <div className="auth-banner auth-banner-error" role="alert">
          {formError}
        </div>
      )}

      {step === "request" && (
        <form className="auth-form" onSubmit={handleRequestSubmit} noValidate>
          <AuthField
            id="forgot-email"
            label="Registered Email Address"
            type="email"
            placeholder="Enter your registered email"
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

          <button
            type="submit"
            className="auth-submit-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending..." : "Send Recovery Email"}
          </button>
        </form>
      )}

      {step === "verify" && (
        <>
          <div className="auth-banner auth-banner-info" role="status">
            Frontend demo recovery code:{" "}
            <span className="auth-code-highlight">{demoCode}</span>
          </div>

          <form className="auth-form" onSubmit={handleResetSubmit} noValidate>
            <div className="auth-field">
              <div className="auth-links-row" style={{ marginTop: 0 }}>
                <label className="auth-label" htmlFor="reset-code">
                  Verification Code
                </label>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={handleResendCode}
                >
                  Resend code
                </button>
              </div>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`auth-input auth-input-no-icon ${
                  fieldErrors.code ? "auth-input-error" : ""
                }`}
                placeholder="Enter 6-digit code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  if (fieldErrors.code) {
                    setFieldErrors((prev) => ({ ...prev, code: "" }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.code)}
              />
              {fieldErrors.code && (
                <span className="auth-field-error">{fieldErrors.code}</span>
              )}
            </div>

            <PasswordField
              id="reset-new-password"
              label="New Password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) {
                  setFieldErrors((prev) => ({ ...prev, newPassword: "" }));
                }
              }}
              placeholder="Create a new password"
              autoComplete="new-password"
              error={fieldErrors.newPassword}
              showStrength
            />

            <PasswordField
              id="reset-confirm-password"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                }
              }}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
              error={fieldErrors.confirmPassword}
            />

            <div className="auth-actions-stack">
              <button
                type="submit"
                className="auth-submit-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Updating..." : "Reset Password"}
              </button>
              <button
                type="button"
                className="auth-secondary-btn"
                onClick={() => {
                  setFormError("");
                  setFieldErrors({});
                  setStep("request");
                }}
              >
                Use a different email
              </button>
            </div>
          </form>
        </>
      )}

      {step === "done" && (
        <div className="auth-actions-stack">
          <div className="auth-banner auth-banner-success" role="status">
            Password updated for <strong>{email}</strong>.
          </div>
          <button
            type="button"
            className="auth-submit-btn"
            onClick={() =>
              onResetSuccess({
                email,
                message: "Password reset successful. Please login with your new password.",
              })
            }
          >
            Go to Login
          </button>
        </div>
      )}
    </AuthLayout>
  );
}

export default ForgotPassword;
