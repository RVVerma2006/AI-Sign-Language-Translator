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
  onShowToast,
  prefilledEmail = "",
}) {
  const [step, setStep] = useState("request"); // "request" | "verify"
  const [email, setEmail] = useState(prefilledEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

  const notifyRecoveryDelivery = (result) => {
    if (result.demoCode) {
      onShowToast?.({
        type: "info",
        message: `Dev mode (SMTP password not set): Your 6-digit recovery code is ${result.demoCode}.`,
        duration: 10000,
      });
      return;
    }

    onShowToast?.({
      type: "success",
      message:
        result.delivery === "email"
          ? `A 6-digit verification code has been sent to ${result.email}. Please check your inbox and spam folder.`
          : result.message,
    });
  };

  const handleRequestSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setFieldErrors({ email: "Please enter your registered email address." });
      onShowToast?.({ type: "error", message: "Please enter your registered email address." });
      return;
    }
    if (!isValidEmail(email)) {
      setFieldErrors({
        email: "Please enter a valid email address (for example, name@example.com).",
      });
      onShowToast?.({
        type: "error",
        message: "Please enter a valid email address (for example, name@example.com).",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestPasswordReset(email);
      setEmail(result.email);
      setFieldErrors({});
      setStep("verify");
      notifyRecoveryDelivery(result);
    } catch (error) {
      onShowToast?.({
        type: "error",
        message: error.message || "Unable to send recovery email.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = async (event) => {
    event.preventDefault();

    const errors = {};
    if (!code.trim()) {
      errors.code = "Please enter the 6-digit verification code.";
    } else if (!/^\d{6}$/.test(code.trim())) {
      errors.code = "Verification code must be a 6-digit number.";
    }
    const strength = evaluatePasswordStrength(newPassword);
    if (!newPassword) {
      errors.newPassword = "Please enter a new password.";
    } else if (!strength.isAcceptable) {
      errors.newPassword =
        "New password must be at least 8 characters long and include lowercase letters along with an uppercase letter or number.";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your new password.";
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword =
        "New passwords do not match. Please enter the same password in both fields.";
    }

    setFieldErrors(errors);
    const firstError = errors.code || errors.newPassword || errors.confirmPassword;
    if (firstError) {
      onShowToast?.({ type: "error", message: firstError });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await resetPassword({ email, code, newPassword });
      onResetSuccess({
        email,
        message: result.message || "Password reset successful. Please login with your new password.",
      });
    } catch (error) {
      onShowToast?.({
        type: "error",
        message: error.message || "Unable to reset password.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    try {
      const result = await requestPasswordReset(email);
      notifyRecoveryDelivery(result);
    } catch (error) {
      onShowToast?.({
        type: "error",
        message: error.message || "Unable to resend recovery code.",
      });
    }
  };

  const subtitle =
    step === "request"
      ? "Enter your registered email to receive a password recovery code."
      : `Enter the 6-digit code sent to ${email} and choose a new password.`;

  return (
    <AuthLayout
      title="Forgot Password"
      subtitle={subtitle}
      headerExtra={
        <div className="auth-step-pills" aria-live="polite">
          <span
            className={`auth-step-dot ${step === "request" ? "active" : "done"}`}
            aria-hidden="true"
          />
          <span
            className={`auth-step-dot ${step === "verify" ? "active" : ""}`}
            aria-hidden="true"
          />
          <span>
            {step === "request"
              ? "Step 1 of 2 · Verify Email"
              : "Step 2 of 2 · Set New Password"}
          </span>
        </div>
      }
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
            hasError={Boolean(fieldErrors.email)}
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
              className={`auth-input auth-input-otp ${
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
            hasError={Boolean(fieldErrors.newPassword)}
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
            hasError={Boolean(fieldErrors.confirmPassword)}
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
                setFieldErrors({});
                setStep("request");
              }}
            >
              Use a different email
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}

export default ForgotPassword;
