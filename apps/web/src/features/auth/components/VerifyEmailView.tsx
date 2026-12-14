"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Info, Mail, RefreshCw } from "lucide-react";
import {
  getCurrentUser,
  resendEmailVerification,
  verifyEmail,
} from "../services/api-client";
import { AccountSetupStepper, AccountSplitShell } from "./AccountSplitShell";

export function VerifyEmailView({
  initialEmail = "",
}: {
  initialEmail?: string;
}) {
  const router = useRouter();
  const attempted = useRef(false);
  const [email, setEmail] = useState<string>(initialEmail);
  const [status, setStatus] = useState<
    "pending" | "loading" | "success" | "error"
  >("pending");
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (!initialEmail && !token) {
      getCurrentUser()
        .then((user) => {
          if (user?.email) setEmail(user.email);
          if (user?.emailVerified) setStatus("success");
        })
        .catch(() => undefined);
    }

    if (!token || attempted.current) return;
    attempted.current = true;
    window.history.replaceState(null, "", "/auth/verify-email");
    queueMicrotask(() => setStatus("loading"));
    verifyEmail(token)
      .then((result) => {
        setStatus("success");
        setFeedback({
          tone: "success",
          text: result.emailChanged
            ? "Your updated email address is verified. Continue to sign in."
            : "Your email address has been verified. You can continue setup.",
        });
        router.refresh();
      })
      .catch(() => {
        setStatus("error");
        setFeedback({
          tone: "error",
          text: "That verification link may have expired or already been used. Request a new link below.",
        });
      });
  }, [initialEmail, router]);

  async function handleConfirmClicked() {
    if (status === "success") {
      router.push("/onboaridng/");
      router.refresh();
      return;
    }

    setChecking(true);
    setFeedback(null);
    try {
      const user = await getCurrentUser();
      if (user?.email) setEmail(user.email);
      if (user?.emailVerified) {
        setStatus("success");
        router.push(
          user.onboardingCompleted ? "/dashboard/home" : "/onboaridng/",
        );
        router.refresh();
        return;
      }
      setFeedback({
        tone: "error",
        text: "Email verification is still pending. Please open the link in your inbox or resend a fresh link.",
      });
    } catch {
      setFeedback({
        tone: "error",
        text: "We couldn't confirm verification yet. Open the link in your email or sign in after verifying.",
      });
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setFeedback(null);
    try {
      const result = await resendEmailVerification();
      if (result.alreadyVerified) {
        setStatus("success");
        setFeedback({
          tone: "success",
          text: "Your email is already verified. Click the button above to continue.",
        });
        return;
      }
      setFeedback({
        tone: "success",
        text: "A fresh verification link has been sent. Please check your inbox and spam folder.",
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Unable to resend verification link right now.",
      });
    } finally {
      setResending(false);
    }
  }

  const displayEmail = email || "your email address";

  return (
    <AccountSplitShell formLabelledBy="verify-email-title">
      <AccountSetupStepper currentStep={2} />

      <div className="account-verify-stack">
        <div
          className={`account-verify-badge ${status === "success" ? "is-verified" : ""}`}
          aria-hidden="true"
        >
          {status === "success" ? (
            <Check size={24} strokeWidth={2.3} />
          ) : (
            <Mail size={24} strokeWidth={1.85} />
          )}
        </div>

        <h2 id="verify-email-title" className="account-open-heading">
          {status === "success"
            ? "Email verified"
            : status === "loading"
              ? "Verifying your email..."
              : "Verify your email"}
        </h2>

        <p className="account-verify-copy">
          {status === "success" ? (
            <>
              <strong>{displayEmail}</strong> is confirmed. You are ready for
              the next step.
            </>
          ) : (
            <>
              We&apos;ve sent a verification link to{" "}
              <span className="account-verify-email">{displayEmail}</span>.
              Click the link in the email.
            </>
          )}
        </p>

        <div className="account-verify-callout" role="note">
          <Info size={17} strokeWidth={2} aria-hidden="true" />
          <span>
            Didn&apos;t receive the link? Check your spam folder, or resend
            below.
          </span>
        </div>

        {feedback && (
          <p
            className={
              feedback.tone === "error"
                ? "account-open-error"
                : "account-verify-status"
            }
            role={feedback.tone === "error" ? "alert" : "status"}
          >
            {feedback.text}
          </p>
        )}

        <div className="account-verify-actions">
          <button
            type="button"
            className="account-open-submit"
            onClick={() => void handleConfirmClicked()}
            disabled={checking || status === "loading"}
          >
            <Check size={17} strokeWidth={2.4} aria-hidden="true" />
            <span>
              {checking
                ? "Checking..."
                : status === "success"
                  ? "Continue to agency setup"
                  : "I've clicked the link"}
            </span>
          </button>

          {status !== "success" && (
            <button
              type="button"
              className="account-open-secondary"
              onClick={() => void handleResend()}
              disabled={resending || status === "loading"}
            >
              <RefreshCw
                size={16}
                strokeWidth={2}
                className={resending ? "account-spin" : undefined}
                aria-hidden="true"
              />
              <span>{resending ? "Sending link..." : "Resend link"}</span>
            </button>
          )}
        </div>

        <div className="account-verify-footer">
          <Link href="/auth/register" className="account-verify-change-link">
            Change email
          </Link>
        </div>
      </div>
    </AccountSplitShell>
  );
}
