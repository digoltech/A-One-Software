"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { getCurrentUser, register } from "../services/api-client";
import { AccountSplitShell } from "./AccountSplitShell";
import { RequiredMark } from "../../../ui/RequiredMark";

const accountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name")
    .refine(
      (value) => value.split(/\s+/).filter(Boolean).length >= 1,
      "Enter your full name",
    ),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || /^[0-9\s-]{8,15}$/.test(value),
      "Enter a valid mobile number",
    ),
  password: z.string().min(8, "Password must be at least 8 characters"),
  acceptedTerms: z
    .boolean()
    .refine((value) => value === true, "Please accept the Terms & Conditions"),
});

export function AccountOpenView() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    acceptedTerms: true,
  });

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
        // Not signed in; keep register form visible.
      });
    return () => {
      active = false;
    };
  }, [router]);

  function splitName(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? "";
    const lastName = parts.slice(1).join(" ") || firstName;
    return { firstName, lastName };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = accountSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const normalizedEmail = parsed.data.email.toLowerCase();
      const { firstName, lastName } = splitName(parsed.data.fullName);
      const cleanedPhone = parsed.data.phone?.replace(/\s+/g, "");
      await register({
        firstName,
        lastName,
        email: normalizedEmail,
        phone: cleanedPhone ? `+91${cleanedPhone}` : undefined,
        password: parsed.data.password,
        confirmPassword: parsed.data.password,
      });
      router.push(
        `/auth/verify-email?email=${encodeURIComponent(normalizedEmail)}`,
      );
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to create your account right now.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccountSplitShell formLabelledBy="account-open-title">
      <Link
        href="/auth/login"
        className="account-mobile-back"
        aria-label="Back to sign in"
      >
        <ArrowLeft size={18} strokeWidth={2} />
      </Link>
      <h2 id="account-open-title" className="account-open-heading">
        Create your account
      </h2>
      <p className="account-open-subheading">Takes just 2 minutes</p>

      <form className="account-open-form" onSubmit={handleSubmit} noValidate>
        <div className="account-open-field">
          <label htmlFor="fullName" className="account-open-label">
            Your name <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <span className="account-open-input-prefix" aria-hidden="true">
              <User size={18} strokeWidth={1.8} />
            </span>
            <input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Rohan Patel"
              className="account-open-input"
              value={form.fullName}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, fullName: event.target.value }))
              }
              disabled={loading}
              required
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="email" className="account-open-label">
            Email <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <span className="account-open-input-prefix" aria-hidden="true">
              <Mail size={18} strokeWidth={1.8} />
            </span>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="rohan@aonetourism.in"
              className="account-open-input"
              value={form.email}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, email: event.target.value }))
              }
              disabled={loading}
              required
            />
          </div>
          <p className="account-open-hint">Used for signing in</p>
        </div>

        <div className="account-open-field">
          <label htmlFor="phone" className="account-open-label">
            Mobile number (optional)
          </label>
          <div className="account-open-input-box">
            <span
              className="account-open-input-prefix account-open-input-prefix-code"
              aria-hidden="true"
            >
              +91
            </span>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={10}
              autoComplete="tel-national"
              placeholder="9825012345"
              className="account-open-input"
              value={form.phone}
              onChange={(event) => {
                const digits = event.target.value
                  .replace(/\D/g, "")
                  .slice(0, 10);
                setForm((prev) => ({ ...prev, phone: digits }));
              }}
              disabled={loading}
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="password" className="account-open-label">
            Password <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <span className="account-open-input-prefix" aria-hidden="true">
              <Lock size={18} strokeWidth={1.8} />
            </span>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              placeholder="••••••••"
              className="account-open-input account-open-input-password"
              value={form.password}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, password: event.target.value }))
              }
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

        <label className="account-open-terms">
          <input
            type="checkbox"
            className="account-open-checkbox"
            checked={form.acceptedTerms}
            onChange={(event) =>
              setForm((prev) => ({
                ...prev,
                acceptedTerms: event.target.checked,
              }))
            }
            disabled={loading}
          />
          <span>
            I agree to the{" "}
            <Link
              href="/terms-and-conditions"
              className="account-open-terms-link"
            >
              Terms &amp; Conditions
            </Link>
          </span>
        </label>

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
          <span>{loading ? "Creating account..." : "Create account"}</span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>

      <p className="account-open-login-note">
        Already have an account?
        <Link href="/auth/login" className="account-open-login-link">
          Sign in
        </Link>
      </p>
    </AccountSplitShell>
  );
}
