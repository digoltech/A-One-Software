"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
} from "lucide-react";
import {
  getAccessibleBranches,
  login,
  requestPasswordReset,
  resetPassword,
  verifyPasswordResetOtp,
} from "../services/api-client";
import { AccountSplitShell } from "./AccountSplitShell";
import { OtpCodeInput } from "./OtpCodeInput";

const emailSchema = z.string().trim().email("Enter a valid email address");
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters");

export function ForgotPasswordView() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  const emailValid = emailSchema.safeParse(email).success;
  const otpValid = /^\d{6}$/.test(otp);
  const confirmValid = password.length >= 8 && confirmPassword === password;

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Enter a valid email address",
      );
      return;
    }
    setError("");
    setLoading(true);
    try {
      await requestPasswordReset(parsed.data.toLowerCase());
    } catch {
      // Do not reveal whether this email address has an account.
    } finally {
      setStep(1);
      setResendSeconds(60);
      setNotice(
        `If an account exists for ${parsed.data.toLowerCase()}, we've sent a 6-digit reset code.`,
      );
      setLoading(false);
    }
  }

  async function resendCode() {
    if (resendSeconds > 0 || loading) return;
    setError("");
    setLoading(true);
    try {
      await requestPasswordReset(email.trim().toLowerCase());
    } catch {
      // Keep response identical regardless of delivery outcome.
    } finally {
      setResendSeconds(60);
      setNotice(
        `If an account exists for ${email.trim().toLowerCase()}, a new reset code has been sent.`,
      );
      setLoading(false);
    }
  }

  async function submitOtp(event: React.FormEvent) {
    event.preventDefault();
    if (!otpValid) {
      setError("Enter the 6-digit code from your email");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await verifyPasswordResetOtp(email.trim().toLowerCase(), otp);
      setStep(2);
    } catch {
      setError("The reset code is invalid or expired. Check and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function submitPassword(event: React.FormEvent) {
    event.preventDefault();
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Password must be at least 8 characters",
      );
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await resetPassword(normalizedEmail, otp, password);
      try {
        const signedIn = await login(normalizedEmail, password);
        if ("mfa" in signedIn && signedIn.mfa) {
          router.replace("/auth/login");
          return;
        }
        if (signedIn.user) {
          if (signedIn.user.emailVerified === false) {
            router.replace("/auth/verify-email");
            return;
          }
          if (!signedIn.user.onboardingCompleted) {
            router.replace("/onboaridng/");
            return;
          }
          try {
            const { branches } = await getAccessibleBranches();
            if (branches.length > 1) {
              router.replace("/select-branch");
              return;
            }
          } catch {
            // Fall through to dashboard.
          }
          router.replace("/dashboard/home");
          router.refresh();
          return;
        }
      } catch {
        // Password was reset; fall back to sign in page if auto-login fails.
      }
      setStep(3);
    } catch {
      setError("Unable to reset password. Your code may have expired.");
    } finally {
      setLoading(false);
    }
  }

  const formattedTime = `00:${String(resendSeconds).padStart(2, "0")}`;

  return (
    <AccountSplitShell formLabelledBy="forgot-password-title">
      {step === 0 ? (
        <Link
          href="/auth/login"
          className="account-open-back-btn"
          aria-label="Back to sign in"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
      ) : step === 1 ? (
        <button
          type="button"
          className="account-open-back-btn"
          aria-label="Go back"
          disabled={loading}
          onClick={() => {
            setError("");
            setStep(0);
          }}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      ) : null}

      {step === 3 && (
        <div className="account-verify-badge is-verified" aria-hidden="true">
          <Check size={24} strokeWidth={2.4} />
        </div>
      )}

      <h2 id="forgot-password-title" className="account-open-heading">
        {step === 0
          ? "Forgot password?"
          : step === 1
            ? "Check your email"
            : step === 2
              ? "Create new password"
              : "Password updated"}
      </h2>
      <p className="account-open-subheading">
        {step === 0
          ? "No worries. Enter your email, and we'll send a link or code to create a new password."
          : step === 1
            ? notice
            : step === 2
              ? "Your code is verified. Enter your new password."
              : "Your password has been reset. You can now sign in with your new password."}
      </p>

      {step === 0 && (
        <form className="account-open-form" onSubmit={submitEmail} noValidate>
          <div className="account-open-field">
            <label htmlFor="forgotEmail" className="account-open-label">
              Email
            </label>
            <div
              className={`account-open-input-box${emailValid ? " is-valid" : ""}`}
            >
              <span className="account-open-input-prefix" aria-hidden="true">
                <Mail size={18} strokeWidth={1.8} />
              </span>
              <input
                id="forgotEmail"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="rohan@aonetourism.in"
                className={`account-open-input${emailValid ? " account-open-input-with-suffix" : ""}`}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                disabled={loading}
                required
              />
              {emailValid && (
                <span className="account-open-valid-mark" aria-hidden="true">
                  <Check size={18} strokeWidth={2.4} />
                </span>
              )}
            </div>
          </div>

          {error && (
            <p className="account-open-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="account-open-submit"
            disabled={loading}
          >
            <span>{loading ? "Sending..." : "Send reset code"}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      )}

      {step === 1 && (
        <form className="account-open-form" onSubmit={submitOtp} noValidate>
          <OtpCodeInput
            value={otp}
            onChange={(next) => {
              setOtp(next);
              setError("");
            }}
            disabled={loading}
            idPrefix="reset-otp"
            label="6-digit password reset code"
          />

          {error && (
            <p className="account-open-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="account-open-submit"
            disabled={loading}
          >
            <Check size={17} strokeWidth={2.4} aria-hidden="true" />
            <span>{loading ? "Verifying..." : "Verify"}</span>
          </button>

          <div
            className="account-forgot-resend"
            role="status"
            aria-live="polite"
          >
            <span>
              {resendSeconds > 0
                ? `Resend code in ${formattedTime}`
                : "Didn't receive a code?"}
            </span>
            <button
              type="button"
              className="account-forgot-resend-btn"
              disabled={loading || resendSeconds > 0}
              onClick={() => void resendCode()}
            >
              Send code to email
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form
          className="account-open-form"
          onSubmit={submitPassword}
          noValidate
        >
          <div className="account-open-field">
            <label htmlFor="newPassword" className="account-open-label">
              New password
            </label>
            <div className="account-open-input-box">
              <span className="account-open-input-prefix" aria-hidden="true">
                <Lock size={18} strokeWidth={1.8} />
              </span>
              <input
                id="newPassword"
                name="newPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                placeholder="••••••••"
                className="account-open-input account-open-input-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                disabled={loading}
                required
              />
              <button
                type="button"
                className="account-open-eye-btn"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={loading}
              >
                {showPassword ? (
                  <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="account-open-hint">At least 8 characters</p>
          </div>

          <div className="account-open-field">
            <label htmlFor="confirmNewPassword" className="account-open-label">
              Confirm password
            </label>
            <div
              className={`account-open-input-box${confirmValid ? " is-valid" : ""}`}
            >
              <span className="account-open-input-prefix" aria-hidden="true">
                <Lock size={18} strokeWidth={1.8} />
              </span>
              <input
                id="confirmNewPassword"
                name="confirmNewPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                placeholder="••••••••"
                className={`account-open-input${confirmValid ? " account-open-input-with-double-suffix" : " account-open-input-password"}`}
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError("");
                }}
                disabled={loading}
                required
              />
              <button
                type="button"
                className={`account-open-eye-btn${confirmValid ? " has-valid-mark" : ""}`}
                aria-label={showConfirm ? "Hide password" : "Show password"}
                onClick={() => setShowConfirm((prev) => !prev)}
                disabled={loading}
              >
                {showConfirm ? (
                  <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
                )}
              </button>
              {confirmValid && (
                <span className="account-open-valid-mark" aria-hidden="true">
                  <Check size={18} strokeWidth={2.4} />
                </span>
              )}
            </div>
          </div>

          <div className="account-verify-callout" role="note">
            <Shield size={17} strokeWidth={1.9} aria-hidden="true" />
            <span>
              For your security, you&apos;ll be signed out of all other devices
            </span>
          </div>

          {error && (
            <p className="account-open-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="account-open-submit"
            disabled={loading}
          >
            <Check size={17} strokeWidth={2.4} aria-hidden="true" />
            <span>{loading ? "Saving..." : "Save and sign in"}</span>
          </button>
        </form>
      )}

      {step === 3 && (
        <Link
          href="/auth/login"
          className="account-open-submit account-open-link-btn"
        >
          <span>Back to sign in</span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      )}
    </AccountSplitShell>
  );
}
