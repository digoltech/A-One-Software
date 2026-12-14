"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Shield,
  User,
} from "lucide-react";
import {
  completeMfaLogin,
  getAccessibleBranches,
  getCurrentUser,
  login,
} from "../services/api-client";
import { browserPushLoginMarker } from "../../management/notification-client";
import { AccountSplitShell } from "./AccountSplitShell";
import { OtpCodeInput } from "./OtpCodeInput";

const identifierSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return false;
    if (value.includes("@")) return z.string().email().safeParse(value).success;
    const digits = value.replace(/[\s+-]/g, "");
    return /^[0-9]{10,15}$/.test(digits);
  }, "Enter a valid email address or mobile number");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters");

export function LoginView() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mfa, setMfa] = useState<{
    token: string;
    method: "EMAIL" | "AUTHENTICATOR";
  } | null>(null);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then((user) => {
        if (!active) return;
        router.replace(
          user.role === "SUPER_ADMIN"
            ? "/dashboard/superadmin"
            : "/dashboard/home",
        );
      })
      .catch(() => {
        // Not signed in; keep login form visible.
      });
    return () => {
      active = false;
    };
  }, [router]);

  const identifierValid = identifierSchema.safeParse(identifier).success;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!mfa) {
      const idCheck = identifierSchema.safeParse(identifier);
      if (!idCheck.success) {
        setError(
          idCheck.error.issues[0]?.message ??
            "Enter a valid email address or mobile number",
        );
        return;
      }
      const pwCheck = passwordSchema.safeParse(password);
      if (!pwCheck.success) {
        setError(
          pwCheck.error.issues[0]?.message ??
            "Password must be at least 8 characters",
        );
        return;
      }
    } else if (
      !(useRecovery ? /^[a-f0-9]{32}$/.test(code) : /^\d{6}$/.test(code))
    ) {
      setError(
        useRecovery ? "Enter a valid recovery code" : "Enter the 6-digit code",
      );
      return;
    }

    setError("");
    setLoading(true);
    try {
      const response = mfa
        ? await completeMfaLogin(mfa.token, code)
        : await login(identifier.trim(), password);

      if ("mfa" in response && response.mfa) {
        setMfa(response.mfa);
        setPassword("");
        return;
      }

      if (!response.user) throw new Error("Unable to sign in");
      setMfa(null);

      try {
        sessionStorage.setItem(browserPushLoginMarker, response.user.id);
      } catch {
        // Device push registration remains available from Settings.
      }

      if (response.user.emailVerified === false) {
        router.push("/auth/verify-email");
        router.refresh();
        return;
      }

      if (!response.user.onboardingCompleted) {
        router.push("/onboaridng/");
        router.refresh();
        return;
      }

      if (response.user.role === "SUPER_ADMIN") {
        router.push("/super-admin/dashboard");
        router.refresh();
        return;
      }

      try {
        const { branches } = await getAccessibleBranches();
        if (branches.length > 1) {
          router.push("/select-branch");
          router.refresh();
          return;
        }
        if (branches.length === 1) {
          localStorage.setItem("aone_last_branch_id", branches[0].id);
        }
      } catch {
        // Fall through to dashboard if branch list cannot be pre-fetched.
      }

      router.push("/dashboard/home");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to sign in. Check your credentials and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccountSplitShell formLabelledBy="login-title">
      {mfa && (
        <button
          type="button"
          className="account-open-back-btn"
          aria-label="Back to sign in"
          disabled={loading}
          onClick={() => {
            setMfa(null);
            setCode("");
            setUseRecovery(false);
            setError("");
          }}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      )}

      <h2 id="login-title" className="account-open-heading">
        {mfa ? "Enter code" : "Sign in"}
      </h2>
      <p className="account-open-subheading">
        {mfa
          ? mfa.method === "EMAIL"
            ? `6-digit code sent to ${identifier.trim()}`
            : "6-digit code from Google Authenticator or email"
          : "Use your email or mobile number and password"}
      </p>

      <form className="account-open-form" onSubmit={handleSubmit} noValidate>
        {!mfa ? (
          <>
            <div className="account-open-field">
              <label htmlFor="loginIdentifier" className="account-open-label">
                Email or mobile number
              </label>
              <div
                className={`account-open-input-box${identifierValid ? " is-valid" : ""}`}
              >
                <span className="account-open-input-prefix" aria-hidden="true">
                  <User size={18} strokeWidth={1.8} />
                </span>
                <input
                  id="loginIdentifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="rohan@aonetourism.in"
                  className={`account-open-input${identifierValid ? " account-open-input-with-suffix" : ""}`}
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  disabled={loading}
                  required
                />
                {identifierValid && (
                  <span className="account-open-valid-mark" aria-hidden="true">
                    <Check size={18} strokeWidth={2.4} />
                  </span>
                )}
              </div>
            </div>

            <div className="account-open-field">
              <label htmlFor="loginPassword" className="account-open-label">
                Password
              </label>
              <div className="account-open-input-box">
                <span className="account-open-input-prefix" aria-hidden="true">
                  <Lock size={18} strokeWidth={1.8} />
                </span>
                <input
                  id="loginPassword"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="account-open-input account-open-input-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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
              <p className="account-open-hint">
                {showPassword
                  ? "Visible — tap the eye icon to hide"
                  : "Hidden — tap the eye icon to view"}
              </p>
            </div>

            <div className="account-login-meta">
              <label className="account-login-remember">
                <input
                  type="checkbox"
                  className="account-open-checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  disabled={loading}
                />
                <span>Remember me</span>
              </label>
              <Link
                href="/auth/forgot-password"
                className="account-login-forgot"
              >
                Forgot password?
              </Link>
            </div>
          </>
        ) : useRecovery ? (
          <div className="account-open-field">
            <label htmlFor="mfaRecoveryCode" className="account-open-label">
              Recovery code
            </label>
            <div className="account-open-input-box">
              <span className="account-open-input-prefix" aria-hidden="true">
                <Lock size={18} strokeWidth={1.8} />
              </span>
              <input
                id="mfaRecoveryCode"
                name="code"
                type="text"
                inputMode="text"
                autoComplete="off"
                maxLength={32}
                placeholder="32-character recovery code"
                className="account-open-input"
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.trim().toLowerCase())
                }
                disabled={loading}
                required
              />
            </div>
          </div>
        ) : (
          <OtpCodeInput
            value={code}
            onChange={(next) => {
              setCode(next);
              setError("");
            }}
            disabled={loading}
            idPrefix="mfa-otp"
            label="Two-factor verification code"
          />
        )}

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
          {mfa && <Check size={17} strokeWidth={2.4} aria-hidden="true" />}
          <span>
            {loading
              ? mfa
                ? "Verifying..."
                : "Signing in..."
              : mfa
                ? "Verify"
                : "Sign in"}
          </span>
          {!mfa && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>

      {mfa ? (
        <>
          <p className="account-open-login-note">
            {mfa.method === "AUTHENTICATOR" ? (
              <>
                {useRecovery
                  ? "Have your 6-digit code?"
                  : "Didn't receive the code?"}
                <button
                  type="button"
                  className="account-otp-inline-link"
                  onClick={() => {
                    setUseRecovery((prev) => !prev);
                    setCode("");
                    setError("");
                  }}
                >
                  {useRecovery ? "Use 6-digit code" : "Use a recovery code"}
                </button>
              </>
            ) : (
              <>
                Didn&apos;t receive the code?
                <button
                  type="button"
                  className="account-otp-inline-link"
                  onClick={() => {
                    setMfa(null);
                    setCode("");
                    setError("");
                  }}
                >
                  Send code to email
                </button>
              </>
            )}
          </p>

          <div className="account-login-branch-callout" role="note">
            <Shield size={16} strokeWidth={1.9} aria-hidden="true" />
            <span>
              This screen only appears when two-factor authentication is enabled
            </span>
          </div>
        </>
      ) : (
        <>
          <p className="account-open-login-note">
            First time here?
            <Link href="/auth/register" className="account-open-login-link">
              Create new account
            </Link>
          </p>

          <div className="account-login-branch-callout" role="note">
            <Building2 size={16} strokeWidth={1.9} aria-hidden="true" />
            <span>
              If you have multiple branches, you&apos;ll choose one after
              signing in
            </span>
          </div>
        </>
      )}
    </AccountSplitShell>
  );
}
