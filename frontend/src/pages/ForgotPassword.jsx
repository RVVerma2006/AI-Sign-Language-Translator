import { useEffect, useState } from "react";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";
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
      setFormError(error.message || "Unable to send reset code.");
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
      setFormError(error.message || "Unable to resend code.");
    }
  };

  const stepMeta = {
    request: {
      stepLabel: "Password Recovery · Step 1 of 2",
      title: "Forgot your password?",
      subtitle: "Enter your email address and we will generate a verification code.",
    },
    verify: {
      stepLabel: "Password Recovery · Step 2 of 2",
      title: "Reset your password",
      subtitle: `Enter the 6-digit code generated for ${email} and choose a new password.`,
    },
    done: {
      stepLabel: "Password Updated",
      title: "Password reset complete",
      subtitle: "Your local demo credentials have been updated.",
    },
  }[step];

  return (
    <AuthLayout
      stepLabel={stepMeta.stepLabel}
      title={stepMeta.title}
      subtitle={stepMeta.subtitle}
      footer={
        <>
          Remembered your password?{" "}
          <button
            type="button"
            className="auth-link-btn"
            onClick={() => onNavigate("/login", { email })}
          >
            Back to Sign In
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
          <div className="auth-field">
            <label className="auth-label" htmlFor="forgot-email">
              Email address
            </label>
            <input
              id="forgot-email"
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

          <button
            type="submit"
            className="auth-submit-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Generating code..." : "Send Verification Code"}
          </button>
        </form>
      )}

      {step === "verify" && (
        <>
          <div className="auth-banner auth-banner-info" role="status">
            Demo mode (no email server): Your verification code is{" "}
            <span className="auth-code-highlight">{demoCode}</span>
          </div>

          <form className="auth-form" onSubmit={handleResetSubmit} noValidate>
            <div className="auth-field">
              <div className="auth-label-row">
                <label className="auth-label" htmlFor="reset-code">
                  Verification code
                </label>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={handleResendCode}
                >
                  Generate new code
                </button>
              </div>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`auth-input ${fieldErrors.code ? "auth-input-error" : ""}`}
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
              label="New password"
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
              label="Confirm new password"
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
                {isSubmitting ? "Updating password..." : "Reset Password"}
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
            Password updated for <strong>{email}</strong>. You can now sign in with your new
            password.
          </div>
          <button
            type="button"
            className="auth-submit-btn"
            onClick={() =>
              onResetSuccess({
                email,
                message: "Password reset successful. Sign in with your new password.",
              })
            }
          >
            Continue to Sign In
          </button>
        </div>
      )}
    </AuthLayout>
  );
}

export default ForgotPassword;
