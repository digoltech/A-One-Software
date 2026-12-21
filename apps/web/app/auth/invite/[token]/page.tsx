"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  LoaderCircle,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import { LocalizedValue } from "../../../../src/i18n/LocalizedValue";
import { localizeText } from "../../../../src/i18n/errors";
import { Translate } from "../../../../src/i18n/Translate";
import {
  acceptInvitation,
  getInvitation,
} from "../../../../src/features/auth/services/api-client";
import { PasswordInput } from "../../../../src/features/auth/components/PasswordInput";

export default function InvitationPage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [invite, setInvite] = useState<{
    firstName: string;
    email: string;
    agencyName: string;
    branchName: string | null;
    roleName: string;
    roleDescription: string;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getInvitation(token)
      .then(setInvite)
      .catch((cause) => {
        const raw =
          cause instanceof Error
            ? cause.message
            : "This invitation is invalid or has expired.";
        const clean =
          raw.includes("prisma.") || raw.length > 180
            ? "This invitation link is invalid or has expired. Ask your admin to send a new invite."
            : raw;
        setError(localizeText(clean));
      })
      .finally(() => setLoading(false));
  }, [token]);

  const hasMinLength = password.length >= 8;
  const passwordsMatch = password.length > 0 && password === confirmation;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasMinLength) {
      setError(localizeText("Use at least 8 characters for your password."));
      return;
    }
    if (!passwordsMatch) {
      setError(localizeText("Passwords do not match."));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await acceptInvitation(token, password);
      router.push("/dashboard/home");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to accept invitation"),
      );
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background:
          "radial-gradient(circle at top center, #fff5f5 0%, #faf6f5 45%, #f5f1ef 100%)",
        color: "#141923",
      }}
    >
      {/* Top bar with real A-One logo */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 28px",
          borderBottom: "1px solid #ede5e2",
          background: "rgba(255, 255, 255, 0.85)",
          backdropFilter: "blur(10px)",
        }}
      >
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            textDecoration: "none",
          }}
        >
          <Image
            src="/aone-logo.png"
            alt="A-One Tours"
            width={116}
            height={36}
            priority
            unoptimized
            style={{ objectFit: "contain", height: 34, width: "auto" }}
          />
        </Link>
        <Link
          href="/auth/login"
          style={{
            height: 36,
            padding: "0 16px",
            borderRadius: 999,
            border: "1px solid #e6dad7",
            background: "#ffffff",
            color: "#181414",
            fontSize: 13,
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            textDecoration: "none",
          }}
        >
          <span>
            <Translate text="Sign in" />
          </span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </header>

      {/* Centered invitation card */}
      <main
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 16px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 460,
            background: "#ffffff",
            borderRadius: 24,
            border: "1px solid #ece3e0",
            boxShadow: "0 20px 50px rgba(20, 25, 35, 0.07)",
            overflow: "hidden",
          }}
        >
          {/* Top accent band */}
          <div
            style={{
              height: 5,
              background: "linear-gradient(90deg, #d60a22 0%, #ef4444 100%)",
            }}
          />

          <div style={{ padding: "30px 28px 28px", display: "grid", gap: 22 }}>
            {/* Header */}
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: invite
                      ? "#fbe9eb"
                      : loading
                        ? "#f1f5f9"
                        : "#fee2e2",
                    color: invite ? "#c8102e" : loading ? "#475569" : "#b91c1c",
                  }}
                >
                  {loading ? (
                    <LoaderCircle size={20} className="spin" />
                  ) : invite ? (
                    <MailCheck size={20} />
                  ) : (
                    <AlertCircle size={20} />
                  )}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#c8102e",
                  }}
                >
                  <Translate text="Team invitation" />
                </span>
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 26,
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#141923",
                }}
              >
                <LocalizedValue
                  value={
                    loading
                      ? "Loading invitation…"
                      : invite
                        ? `Welcome, ${invite.firstName}!`
                        : "Invitation unavailable"
                  }
                />
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: 13.5,
                  color: "#64748b",
                  lineHeight: 1.55,
                }}
              >
                {invite
                  ? `You’ve been invited to join ${invite.agencyName}. Create a password to activate your account.`
                  : loading
                    ? "Verifying your invitation link…"
                    : error}
              </p>
            </div>

            {loading ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  padding: "20px 0",
                  color: "#64748b",
                  fontSize: 14,
                }}
              >
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                <Translate text="Loading your invitation" />
              </div>
            ) : invite ? (
              <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
                {/* Role + Branch card */}
                <div
                  style={{
                    display: "grid",
                    gap: 8,
                    padding: "14px 16px",
                    borderRadius: 14,
                    background: "#fdf8f7",
                    border: "1px solid #f0e3e0",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: "#c8102e",
                        background: "#fbe9eb",
                        padding: "4px 10px",
                        borderRadius: 999,
                      }}
                    >
                      <ShieldCheck size={13} aria-hidden="true" />
                      <LocalizedValue value={invite.roleName} />
                    </span>
                    {invite.branchName && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: "#334155",
                        }}
                      >
                        <Building2 size={13} aria-hidden="true" />
                        {invite.branchName}
                      </span>
                    )}
                  </div>
                  {invite.roleDescription && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        color: "#64748b",
                        lineHeight: 1.45,
                      }}
                    >
                      <LocalizedValue
                        value={invite.roleDescription.replace(
                          /\btrips\b/gi,
                          "tours",
                        )}
                      />
                    </p>
                  )}
                </div>

                <label style={{ display: "grid", gap: 6 }}>
                  <span
                    style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}
                  >
                    <Translate text="Email address" />
                  </span>
                  <input
                    id="inviteEmail"
                    type="email"
                    value={invite.email}
                    readOnly
                    style={{
                      height: 44,
                      padding: "0 14px",
                      borderRadius: 12,
                      border: "1px solid #e6dad7",
                      background: "#f8fafc",
                      color: "#475569",
                      fontSize: 14,
                      fontWeight: 500,
                      cursor: "not-allowed",
                    }}
                  />
                </label>

                <PasswordInput
                  label="Create password"
                  id="invitePassword"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                />
                <PasswordInput
                  label="Confirm password"
                  id="inviteConfirmation"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="new-password"
                />

                <div style={{ display: "grid", gap: 4, fontSize: 12 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      color: hasMinLength ? "#15803d" : "#64748b",
                      fontWeight: hasMinLength ? 600 : 500,
                    }}
                  >
                    <Check size={13} aria-hidden="true" />
                    <Translate text="At least 8 characters" />
                  </span>
                  {confirmation.length > 0 && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        color: passwordsMatch ? "#15803d" : "#b91c1c",
                        fontWeight: 600,
                      }}
                    >
                      <Check size={13} aria-hidden="true" />
                      <Translate
                        text={
                          passwordsMatch
                            ? "Passwords match"
                            : "Passwords do not match"
                        }
                      />
                    </span>
                  )}
                </div>

                {error && (
                  <p
                    className="state-message state-error"
                    role="alert"
                    style={{ margin: 0, fontSize: 13 }}
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    height: 46,
                    borderRadius: 999,
                    border: 0,
                    background: "#d60a22",
                    color: "#ffffff",
                    fontSize: 14.5,
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: saving ? "wait" : "pointer",
                    opacity: saving ? 0.75 : 1,
                    marginTop: 4,
                  }}
                >
                  <span>
                    <LocalizedValue
                      value={
                        saving
                          ? "Activating account…"
                          : `Join ${invite.agencyName}`
                      }
                    />
                  </span>
                  {!saving && <ArrowRight size={16} aria-hidden="true" />}
                </button>
              </form>
            ) : (
              <Link
                href="/auth/login"
                style={{
                  height: 44,
                  borderRadius: 999,
                  border: "1px solid #e6dad7",
                  background: "#ffffff",
                  color: "#181414",
                  fontSize: 14,
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  textDecoration: "none",
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <Translate text="Back to sign in" />
              </Link>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer
        style={{
          padding: "16px 24px",
          textAlign: "center",
          fontSize: 12,
          color: "#78716c",
          borderTop: "1px solid #ede5e2",
        }}
      >
        © {new Date().getFullYear()} A-One Tours ·{" "}
        <Translate text="Secure account access" />
      </footer>
    </div>
  );
}
