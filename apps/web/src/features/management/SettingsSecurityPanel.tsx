"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  Lock,
  Mail,
  QrCode,
  Shield,
  Smartphone,
} from "lucide-react";
import {
  accountSecurityAction,
  changePasswordDirect,
  getAccountSecurity,
  getActiveSessions,
  getProfile,
  requestEmailChange,
  revokeOtherSessions,
  type AccountMfaMethod,
  type ActiveSessionItem,
} from "../auth/services/api-client";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";

export type SecuritySubView = "overview" | "password" | "email" | "two-step";

type ChallengeState = {
  token: string;
  secret?: string;
  qr?: string;
} | null;

export function SettingsSecurityPanel({
  subView,
  onChangeSubView,
}: {
  subView: SecuritySubView;
  onChangeSubView: (view: SecuritySubView) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();

  const [currentEmail, setCurrentEmail] = useState("");
  const [mfaMethod, setMfaMethod] = useState<AccountMfaMethod | null>(null);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Change Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");

  // Change Email form
  const [nextEmail, setNextEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");

  // Two-step MFA setup / disable
  const [selectedMethod, setSelectedMethod] =
    useState<AccountMfaMethod>("AUTHENTICATOR");
  const [mfaPassword, setMfaPassword] = useState("");
  const [challenge, setChallenge] = useState<ChallengeState>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>([
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const loadOverview = useCallback(async () => {
    const [profileRes, securityRes, sessionsRes] = await Promise.allSettled([
      getProfile(),
      getAccountSecurity(),
      getActiveSessions(),
    ]);
    if (profileRes.status === "fulfilled") {
      setCurrentEmail(profileRes.value.email);
    }
    if (securityRes.status === "fulfilled") {
      setMfaMethod(securityRes.value.method);
      if (securityRes.value.method) {
        setSelectedMethod(securityRes.value.method);
      }
    }
    if (sessionsRes.status === "fulfilled") {
      setSessions(sessionsRes.value);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getProfile(),
      getAccountSecurity(),
      getActiveSessions(),
    ]).then(([profileRes, securityRes, sessionsRes]) => {
      if (!active) return;
      if (profileRes.status === "fulfilled") {
        setCurrentEmail(profileRes.value.email);
      }
      if (securityRes.status === "fulfilled") {
        setMfaMethod(securityRes.value.method);
        if (securityRes.value.method) {
          setSelectedMethod(securityRes.value.method);
        }
      }
      if (sessionsRes.status === "fulfilled") {
        setSessions(sessionsRes.value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const openSubView = (view: SecuritySubView) => {
    setError("");
    setNotice("");
    setChallenge(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setMfaPassword("");
    onChangeSubView(view);
  };

  async function handleSavePassword(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (newPassword.length < 8) {
      setError(t("Minimum 8 characters"));
      return;
    }
    if (newPassword !== repeatPassword) {
      setError("New passwords do not match.");
      return;
    }
    setBusy("password");
    try {
      await changePasswordDirect({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setNotice(t("Password updated"));
      await loadOverview();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to change password.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleSendEmailLink(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy("email");
    try {
      await requestEmailChange(nextEmail.trim(), emailPassword);
      setEmailPassword("");
      setNotice(
        t(
          "A verification link will be sent to the new email. Email updates after clicking the link.",
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to send email link.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleStartMfaChallenge(methodOverride?: AccountMfaMethod) {
    const targetMethod = methodOverride ?? selectedMethod;
    setError("");
    setNotice("");
    if (!mfaPassword.trim()) {
      setError(t("Confirm with password"));
      return;
    }
    setBusy("mfa-start");
    try {
      const result = mfaMethod
        ? await accountSecurityAction<ChallengeState>("mfa/disable/start", {
            password: mfaPassword,
          })
        : await accountSecurityAction<ChallengeState>("mfa/start", {
            method: targetMethod,
            password: mfaPassword,
          });
      setChallenge(result);
      setOtpDigits(["", "", "", "", "", ""]);
      window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to start verification.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleSubmitMfa(event: FormEvent) {
    event.preventDefault();
    const code = otpDigits.join("").trim();
    if (!challenge) {
      await handleStartMfaChallenge();
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError(t("Enter the 6-digit code shown in app"));
      return;
    }
    setBusy("mfa-confirm");
    setError("");
    try {
      if (mfaMethod) {
        await accountSecurityAction("mfa/disable/confirm", {
          token: challenge.token,
          code,
        });
        setMfaMethod(null);
        setChallenge(null);
        setMfaPassword("");
        setNotice("Two-step security turned off.");
      } else {
        const res = await accountSecurityAction<{ recoveryCodes?: string[] }>(
          "mfa/confirm",
          {
            method: selectedMethod,
            token: challenge.token,
            code,
          },
        );
        setMfaMethod(selectedMethod);
        setChallenge(null);
        setMfaPassword("");
        if (res?.recoveryCodes?.length) {
          setRecoveryCodes(res.recoveryCodes);
        }
        setNotice("Two-step security turned on.");
      }
      setOtpDigits(["", "", "", "", "", ""]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Code is invalid or expired.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleRevokeOtherDevices() {
    setBusy("devices");
    setError("");
    setNotice("");
    try {
      await revokeOtherSessions();
      await loadOverview();
      setNotice(t("Other devices signed out"));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove devices.",
      );
    } finally {
      setBusy("");
    }
  }

  const handleOtpChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }
    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 6).split("");
      setOtpDigits((prev) => prev.map((digit, i) => sliced[i] ?? digit));
      const nextIndex = Math.min(5, cleaned.length - 1);
      otpRefs.current[nextIndex]?.focus();
      return;
    }
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) otpRefs.current[index + 1]?.focus();
  };

  /* Sub-view: Change Password (Screenshot 5) */
  if (subView === "password") {
    const passwordsValid =
      newPassword.length >= 8 && newPassword === repeatPassword;
    return (
      <div className="settings-hub">
        <header className="settings-hub-header">
          <div className="settings-hub-header-left">
            <button
              type="button"
              className="settings-back-btn"
              onClick={() => openSubView("overview")}
              aria-label={t("Security")}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1>{t("Change password")}</h1>
            </div>
          </div>
        </header>

        <form
          className="settings-card"
          onSubmit={(e) => void handleSavePassword(e)}
        >
          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-curr-pwd">
              {t("Current password")}
            </label>
            <div className="settings-input-wrap">
              <Lock
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-curr-pwd"
                type="password"
                className="settings-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-new-pwd">
              {t("New password")}
            </label>
            <div className="settings-input-wrap">
              <Lock
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-new-pwd"
                type="password"
                className="settings-input"
                value={newPassword}
                minLength={8}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <p className="settings-field-hint">{t("Minimum 8 characters")}</p>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-rep-pwd">
              {t("Repeat new password")}
            </label>
            <div
              className={`settings-input-wrap${passwordsValid ? " is-valid" : ""}`}
            >
              <Lock
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-rep-pwd"
                type="password"
                className="settings-input"
                value={repeatPassword}
                minLength={8}
                onChange={(e) => setRepeatPassword(e.target.value)}
                required
              />
              {passwordsValid && (
                <Check
                  size={17}
                  className="settings-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          <div className="settings-info-banner">
            <Shield size={16} aria-hidden="true" />
            <span>{t("Signing out other devices after change")}</span>
          </div>

          {error && (
            <p className="settings-feedback is-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="settings-feedback is-success" role="status">
              {notice}
            </p>
          )}

          <div className="settings-action-row">
            <button
              type="submit"
              className="settings-primary-pill"
              disabled={busy === "password"}
            >
              <Check size={16} />
              <span>{busy === "password" ? t("Saving…") : t("Save")}</span>
            </button>
            <button
              type="button"
              className="settings-cancel-pill"
              onClick={() => openSubView("overview")}
            >
              {t("Cancel")}
            </button>
          </div>
        </form>
      </div>
    );
  }

  /* Sub-view: Change Email (Screenshot 6) */
  if (subView === "email") {
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail.trim());
    return (
      <div className="settings-hub">
        <header className="settings-hub-header">
          <div className="settings-hub-header-left">
            <button
              type="button"
              className="settings-back-btn"
              onClick={() => openSubView("overview")}
              aria-label={t("Security")}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1>{t("Change email")}</h1>
            </div>
          </div>
        </header>

        <form
          className="settings-card"
          onSubmit={(e) => void handleSendEmailLink(e)}
        >
          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-curr-email">
              {t("Current email")}
            </label>
            <div className="settings-input-wrap is-readonly">
              <Mail
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-curr-email"
                type="email"
                className="settings-input"
                value={currentEmail}
                readOnly
              />
            </div>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-new-email">
              {t("New email")}
            </label>
            <div
              className={`settings-input-wrap${emailValid ? " is-valid" : ""}`}
            >
              <Mail
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-new-email"
                type="email"
                className="settings-input"
                value={nextEmail}
                onChange={(e) => setNextEmail(e.target.value)}
                required
              />
              {emailValid && (
                <Check
                  size={17}
                  className="settings-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="sec-email-pwd">
              {t("Confirm with password")}
            </label>
            <div className="settings-input-wrap">
              <Lock
                size={17}
                className="settings-input-icon"
                aria-hidden="true"
              />
              <input
                id="sec-email-pwd"
                type="password"
                className="settings-input"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="settings-info-banner">
            <Mail size={16} aria-hidden="true" />
            <span>
              {t(
                "A verification link will be sent to the new email. Email updates after clicking the link.",
              )}
            </span>
          </div>

          {error && (
            <p className="settings-feedback is-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="settings-feedback is-success" role="status">
              {notice}
            </p>
          )}

          <div className="settings-action-row">
            <button
              type="submit"
              className="settings-primary-pill"
              disabled={busy === "email"}
            >
              <Mail size={16} />
              <span>{t("Send link")}</span>
            </button>
            <button
              type="button"
              className="settings-cancel-pill"
              onClick={() => openSubView("overview")}
            >
              {t("Cancel")}
            </button>
          </div>
        </form>
      </div>
    );
  }

  /* Sub-view: Two-Step Security (Screenshot 7) */
  if (subView === "two-step") {
    return (
      <div className="settings-hub">
        <header className="settings-hub-header">
          <div className="settings-hub-header-left">
            <button
              type="button"
              className="settings-back-btn"
              onClick={() => openSubView("overview")}
              aria-label={t("Security")}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1>{t("Two-step security")}</h1>
              <p className="settings-hub-subtitle">
                {t("One more code after password on login. Not mobile SMS")}
              </p>
            </div>
          </div>
        </header>

        <form
          className="settings-card"
          onSubmit={(e) => void handleSubmitMfa(e)}
        >
          {!mfaMethod && !challenge && (
            <div className="settings-field-group">
              <span className="settings-field-label">
                {t("Where to get code")}
              </span>
              <div className="settings-method-grid">
                <button
                  type="button"
                  className={`settings-segment-btn${selectedMethod === "EMAIL" ? " is-selected" : ""}`}
                  onClick={() => {
                    setSelectedMethod("EMAIL");
                    setChallenge(null);
                  }}
                >
                  {t("Email code")}
                </button>
                <button
                  type="button"
                  className={`settings-segment-btn${selectedMethod === "AUTHENTICATOR" ? " is-selected" : ""}`}
                  onClick={() => {
                    setSelectedMethod("AUTHENTICATOR");
                    setChallenge(null);
                  }}
                >
                  {t("Google Authenticator")}
                </button>
              </div>
            </div>
          )}

          {!challenge ? (
            <>
              <div className="settings-field-group">
                <label className="settings-field-label" htmlFor="sec-mfa-pwd">
                  {t("Confirm with password")}
                </label>
                <div className="settings-input-wrap">
                  <Lock
                    size={17}
                    className="settings-input-icon"
                    aria-hidden="true"
                  />
                  <input
                    id="sec-mfa-pwd"
                    type="password"
                    className="settings-input"
                    value={mfaPassword}
                    onChange={(e) => setMfaPassword(e.target.value)}
                  />
                </div>
              </div>

              {selectedMethod === "EMAIL" && !mfaMethod && (
                <div className="settings-info-banner">
                  <Mail size={16} aria-hidden="true" />
                  <span>
                    {t(
                      "If you pick Email code, code arrives on your email, valid for 10 minutes",
                    )}
                  </span>
                </div>
              )}
            </>
          ) : (
            <>
              {!mfaMethod && selectedMethod === "AUTHENTICATOR" ? (
                <>
                  <ol
                    style={{
                      margin: 0,
                      paddingLeft: "18px",
                      fontSize: "13px",
                      lineHeight: 1.75,
                      color: "var(--ink)",
                      fontWeight: 600,
                    }}
                  >
                    <li>{t("Open Google Authenticator app on phone")}</li>
                    <li>{t("Scan the QR below")}</li>
                    <li>{t("Enter the 6-digit code shown in app")}</li>
                  </ol>

                  <div className="settings-qr-box">
                    {challenge.qr ? (
                      <>
                        <img src={challenge.qr} alt="Authenticator QR" />
                        {challenge.secret && <code>{challenge.secret}</code>}
                      </>
                    ) : (
                      <>
                        <QrCode size={24} aria-hidden="true" />
                        <span>{t("QR code here")}</span>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="settings-info-banner">
                  <Mail size={16} aria-hidden="true" />
                  <span>
                    {t(
                      "If you pick Email code, code arrives on your email, valid for 10 minutes",
                    )}
                  </span>
                </div>
              )}

              <div
                className="settings-otp-grid"
                aria-label="6-digit verification code"
              >
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      otpRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className={`settings-otp-box${digit ? " is-filled" : ""}`}
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Backspace" &&
                        !otpDigits[index] &&
                        index > 0
                      ) {
                        otpRefs.current[index - 1]?.focus();
                      }
                    }}
                    aria-label={`Digit ${index + 1}`}
                  />
                ))}
              </div>
            </>
          )}

          {error && (
            <p className="settings-feedback is-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="settings-feedback is-success" role="status">
              {notice}
            </p>
          )}
          {recoveryCodes.length > 0 && (
            <div className="settings-info-banner">
              <span>Recovery codes: {recoveryCodes.join(" · ")}</span>
            </div>
          )}

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="submit"
              className="settings-primary-full"
              style={{ flex: 1 }}
              disabled={busy.startsWith("mfa")}
            >
              <Shield size={16} aria-hidden="true" />
              <span>
                {!challenge
                  ? selectedMethod === "AUTHENTICATOR" && !mfaMethod
                    ? t("Continue")
                    : t("Send code")
                  : mfaMethod
                    ? t("Turn off")
                    : t("Turn on")}
              </span>
            </button>
            {challenge && (
              <button
                type="button"
                className="settings-secondary-btn"
                onClick={() => {
                  setChallenge(null);
                  setOtpDigits(["", "", "", "", "", ""]);
                  setError("");
                }}
              >
                {t("Back")}
              </button>
            )}
          </div>

          <p className="settings-helper-center">
            {t("You can turn it off later from here by entering a code")}
          </p>
        </form>
      </div>
    );
  }

  /* Security Tab Overview (Screenshot 4) */
  const otherSessionsCount = sessions.filter((s) => !s.current).length;

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <div className="settings-list-card">
        <button
          type="button"
          className="settings-nav-row"
          onClick={() => openSubView("password")}
        >
          <span className="settings-row-icon" aria-hidden="true">
            <Lock size={18} />
          </span>
          <span className="settings-row-copy">
            <strong>{t("Change password")}</strong>
            <small>{t("Update your account password")}</small>
          </span>
          <ArrowRight
            size={17}
            className="settings-row-arrow"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          className="settings-nav-row"
          onClick={() => openSubView("email")}
        >
          <span className="settings-row-icon" aria-hidden="true">
            <Mail size={18} />
          </span>
          <span className="settings-row-copy">
            <strong>{t("Change email")}</strong>
            <small>
              {t("A verification link will be sent to the new email")}
            </small>
          </span>
          <ArrowRight
            size={17}
            className="settings-row-arrow"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          className="settings-nav-row"
          onClick={() => openSubView("two-step")}
        >
          <span className="settings-row-icon is-pink" aria-hidden="true">
            <Shield size={18} />
          </span>
          <span className="settings-row-copy">
            <strong>{t("Two-step security (2-step)")}</strong>
            <small>{t("Email code or Google Authenticator on login")}</small>
          </span>
          {mfaMethod ? (
            <span className="settings-status-green">{t("On")}</span>
          ) : (
            <span className="settings-status-amber">{t("Off")}</span>
          )}
          <ArrowRight
            size={17}
            className="settings-row-arrow"
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="settings-list-card">
        <h2 className="settings-card-title">{t("Active devices")}</h2>

        {sessions.length === 0 ? (
          <div className="settings-nav-row" style={{ cursor: "default" }}>
            <span className="settings-row-icon is-green" aria-hidden="true">
              <Smartphone size={18} />
            </span>
            <span className="settings-row-copy">
              <strong>{t("This device")}</strong>
              <small>{t("Active now")}</small>
            </span>
            <span className="settings-status-green">{t("This device")}</span>
          </div>
        ) : (
          sessions.map((session) => (
            <div
              key={session.id}
              className="settings-nav-row"
              style={{ cursor: "default" }}
            >
              <span
                className={`settings-row-icon${session.current ? " is-green" : ""}`}
                aria-hidden="true"
              >
                {session.current ? (
                  <Smartphone size={18} />
                ) : (
                  <Globe size={18} />
                )}
              </span>
              <span className="settings-row-copy">
                <strong>
                  {session.current
                    ? t("This device")
                    : `Web · ${session.realm}`}
                </strong>
                <small>
                  {session.current
                    ? t("Active now")
                    : new Intl.DateTimeFormat(`${locale}-IN`, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(session.lastSeenAt))}
                </small>
              </span>
              {session.current && (
                <span className="settings-status-green">
                  {t("This device")}
                </span>
              )}
            </div>
          ))
        )}

        <button
          type="button"
          className="settings-devices-remove"
          disabled={busy === "devices" || otherSessionsCount === 0}
          onClick={() => void handleRevokeOtherDevices()}
        >
          {t("Remove")}
        </button>
      </div>

      {error && (
        <p className="settings-feedback is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="settings-feedback is-success" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
