"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Bell, Check, Mail } from "lucide-react";
import {
  notificationCategories,
  type NotificationCategory,
  type NotificationPreferences,
} from "@traos/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  sendTestEmailNotification,
} from "../auth/services/api-client";
import {
  enableBrowserPush,
  forgetBrowserPushEnabled,
  inspectBrowserPush,
  pushRequest,
  rememberBrowserPushEnabled,
  type PushConfig,
} from "./notification-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/notifications-hub.css";

function normalize(value: NotificationPreferences) {
  return {
    ...value,
    browser: value.browser ?? false,
    categories: Object.fromEntries(
      notificationCategories.map((key) => [
        key,
        { email: true, browser: true, ...value.categories?.[key] },
      ]),
    ) as Record<NotificationCategory, { email: boolean; browser: boolean }>,
  };
}

type PrefRowSpec = {
  id: string;
  titleKey: string;
  subtitleKey: string;
  primaryKey: NotificationCategory;
  syncedKeys: NotificationCategory[];
};

const PREFERENCE_ROWS: PrefRowSpec[] = [
  {
    id: "bookings",
    titleKey: "New bookings",
    subtitleKey: "On every ticket",
    primaryKey: "bookings",
    syncedKeys: ["bookings"],
  },
  {
    id: "payments",
    titleKey: "Payments & refunds",
    subtitleKey: "Due amounts, approvals",
    primaryKey: "payments",
    syncedKeys: ["payments", "cancellationRequests", "cancellationResults"],
  },
  {
    id: "tourPackages",
    titleKey: "Tour packages",
    subtitleKey: "Almost full, cancelled",
    primaryKey: "tourPackages",
    syncedKeys: ["tourPackages"],
  },
  {
    id: "team",
    titleKey: "Team",
    subtitleKey: "New member, invitation",
    primaryKey: "team",
    syncedKeys: ["team"],
  },
];

export function NotificationSettings() {
  const t = useTranslations();
  const { user } = useAuth();
  const userId = user?.id;
  const userRole = user?.role;
  const userPermissions = user?.permissions;

  const [preferences, setPreferences] = useState<ReturnType<
    typeof normalize
  > | null>(null);
  const [preferencesFailed, setPreferencesFailed] = useState(false);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [device, setDevice] = useState<
    "loading" | "unsupported" | "blocked" | "enabled" | "disabled"
  >("loading");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refreshDevice = useCallback(async () => {
    const result = await inspectBrowserPush();
    setConfig(result.config);
    setDevice(result.state === "unavailable" ? "disabled" : result.state);
  }, []);

  useEffect(() => {
    let active = true;
    getNotificationPreferences()
      .then((value) => {
        if (active) setPreferences(normalize(value));
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load preferences.",
          );
          setPreferencesFailed(true);
        }
      });

    const refresh = () => {
      void refreshDevice().catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to check device.",
          );
        }
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [refreshDevice]);

  const allowedKeys: NotificationCategory[] =
    config?.categories ??
    notificationCategories.filter((key) => {
      if (
        key === "bookings" ||
        key === "tourPackages" ||
        key === "team" ||
        key === "cancellationResults"
      ) {
        return true;
      }
      if (key === "cancellationRequests") {
        return Boolean(
          userRole !== "AGENT" && userPermissions?.includes("finance:cancel"),
        );
      }
      return userRole === "AGENCY_ADMIN";
    });

  const isRowChecked = (row: PrefRowSpec, channel: "browser" | "email") => {
    if (!preferences) return false;
    const targetKey =
      row.id === "payments" && !allowedKeys.includes("payments")
        ? allowedKeys.includes("cancellationRequests")
          ? "cancellationRequests"
          : "cancellationResults"
        : row.primaryKey;
    return Boolean(preferences.categories[targetKey]?.[channel]);
  };

  const toggleRow = (
    row: PrefRowSpec,
    channel: "browser" | "email",
    checked: boolean,
  ) => {
    setPreferences((current) => {
      if (!current) return current;
      const nextCategories = { ...current.categories };
      for (const key of row.syncedKeys) {
        if (allowedKeys.includes(key)) {
          nextCategories[key] = {
            ...nextCategories[key],
            [channel]: checked,
          };
        }
      }
      return {
        ...current,
        [channel]:
          checked ||
          Object.values(nextCategories).some((entry) => entry[channel]),
        categories: nextCategories,
      };
    });
    setMessage("");
    setError("");
  };

  const handleSave = async () => {
    if (!preferences) return;
    setBusy("save");
    setError("");
    setMessage("");
    try {
      const categories = Object.fromEntries(
        allowedKeys.map((key) => [key, preferences.categories[key]]),
      );
      const saved = await saveNotificationPreferences({
        ...preferences,
        categories,
      });
      setPreferences(normalize(saved));
      setMessage(t("Preferences saved"));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save preferences. Your selections are retained.",
      );
    } finally {
      setBusy("");
    }
  };

  const handleEnableDevice = async () => {
    if (!config) {
      setError("Browser notifications are not available on this device yet.");
      return;
    }
    setBusy("device");
    setError("");
    setMessage("");
    try {
      await enableBrowserPush(config);
      setPreferences((current) =>
        current ? { ...current, browser: true } : current,
      );
      await refreshDevice();
      if (userId) rememberBrowserPushEnabled(userId);
    } catch (cause) {
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "denied"
      ) {
        setDevice("blocked");
      }
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to enable phone notifications on this device.",
      );
    } finally {
      setBusy("");
    }
  };

  const handleDisableDevice = async () => {
    setBusy("device");
    setError("");
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration(
        "/notifications-sw.js",
      );
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await pushRequest(
          "/subscriptions",
          { endpoint: subscription.endpoint },
          "DELETE",
        );
        await subscription.unsubscribe();
      }
      await refreshDevice();
      if (userId) forgetBrowserPushEnabled(userId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to disable phone notifications on this device.",
      );
    } finally {
      setBusy("");
    }
  };

  const phoneActive = device === "enabled" || Boolean(preferences?.browser);

  async function handleTestBrowser() {
    setBusy("test-browser");
    setError("");
    setMessage("");
    try {
      const registration = await navigator.serviceWorker?.ready;
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) {
        setError(t("Enable browser notifications on this device first."));
        return;
      }
      await pushRequest("/test", { endpoint: subscription.endpoint });
      setMessage(t("Test browser notification sent."));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Unable to send test browser notification."),
      );
    } finally {
      setBusy("");
    }
  }

  async function handleTestEmail() {
    setBusy("test-email");
    setError("");
    setMessage("");
    try {
      await sendTestEmailNotification();
      setMessage(t("Test email notification sent."));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Unable to send test email notification."),
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <section
      className="notice-prefs-hub"
      aria-label={t("Notification preferences")}
    >
      {/* Header with Circular Back Button (Screenshot 3) */}
      <header
        className="notice-prefs-header"
        style={{ flexWrap: "wrap", gap: 12 }}
      >
        <Link
          href="/dashboard/notifications"
          className="notice-prefs-back"
          aria-label={t("Notifications")}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <div>
          <h1>{t("Notification preferences")}</h1>
          <p>{t("Which updates you want and where")}</p>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <button
            type="button"
            className="button button-secondary"
            disabled={busy === "test-browser" || device !== "enabled"}
            title={
              device !== "enabled"
                ? t("Enable notifications on this device first")
                : t("Send a test browser notification")
            }
            onClick={() => void handleTestBrowser()}
            style={{
              minHeight: 38,
              padding: "0 14px",
              borderRadius: 999,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <Bell size={14} aria-hidden="true" />
            <span>
              {busy === "test-browser" ? t("Sending…") : t("Test browser")}
            </span>
          </button>

          <button
            type="button"
            className="button button-secondary"
            disabled={busy === "test-email"}
            onClick={() => void handleTestEmail()}
            style={{
              minHeight: 38,
              padding: "0 14px",
              borderRadius: 999,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <Mail size={14} aria-hidden="true" />
            <span>
              {busy === "test-email" ? t("Sending…") : t("Test email")}
            </span>
          </button>
        </div>
      </header>

      {/* Top Phone Notifications Status Card */}
      <div className="notice-prefs-banner">
        <div className="notice-prefs-banner-left">
          <span
            className={`notice-prefs-status-icon ${
              device === "blocked"
                ? "is-blocked"
                : phoneActive
                  ? "is-on"
                  : "is-off"
            }`}
            aria-hidden="true"
          >
            {device === "blocked" ? (
              <AlertCircle size={19} />
            ) : (
              <Check size={19} strokeWidth={2.5} />
            )}
          </span>
          <div className="notice-prefs-banner-text">
            <strong>
              {device === "blocked"
                ? t("Browser notifications are blocked")
                : phoneActive
                  ? t("Browser notifications are on")
                  : t("Browser notifications are off")}
            </strong>
            <small>{t("Sound plays on new booking")}</small>
          </div>
        </div>

        {device === "enabled" ? (
          <button
            type="button"
            className="notice-prefs-active-pill"
            disabled={busy === "device"}
            onClick={() => void handleDisableDevice()}
            title={t("Disable on this device")}
          >
            {t("Active")}
          </button>
        ) : device !== "blocked" &&
          device !== "unsupported" &&
          config?.configured ? (
          <button
            type="button"
            className="notice-prefs-enable-pill"
            disabled={busy === "device" || device === "loading"}
            onClick={() => void handleEnableDevice()}
          >
            {t("Enable on this device")}
          </button>
        ) : phoneActive ? (
          <span className="notice-prefs-active-pill">{t("Active")}</span>
        ) : null}
      </div>

      {error && (
        <p className="notice-prefs-feedback is-error" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="notice-prefs-feedback is-success" role="status">
          {message}
        </p>
      )}

      {/* Matrix Card (Phone | Email) */}
      {!preferences && !preferencesFailed ? (
        <div className="notice-prefs-matrix" aria-hidden="true">
          <div className="notice-prefs-row">
            <div className="notice-prefs-row-label">
              <strong>…</strong>
              <small>…</small>
            </div>
          </div>
        </div>
      ) : (
        preferences && (
          <>
            <div className="notice-prefs-matrix">
              <div className="notice-prefs-matrix-head">
                <span aria-hidden="true" />
                <span>{t("Browser")}</span>
                <span>{t("Email")}</span>
              </div>

              {PREFERENCE_ROWS.map((row) => {
                const phoneChecked = isRowChecked(row, "browser");
                const emailChecked = isRowChecked(row, "email");
                return (
                  <div className="notice-prefs-row" key={row.id}>
                    <div className="notice-prefs-row-label">
                      <strong>{t(row.titleKey)}</strong>
                      <small>{t(row.subtitleKey)}</small>
                    </div>

                    <div className="notice-prefs-check-cell">
                      <label
                        className={`notice-prefs-checkbox${phoneChecked ? " is-checked" : ""}`}
                        aria-label={`${t(row.titleKey)} — ${t("Browser")}`}
                      >
                        <input
                          type="checkbox"
                          checked={phoneChecked}
                          disabled={busy === "save"}
                          onChange={(event) =>
                            toggleRow(row, "browser", event.target.checked)
                          }
                        />
                        {phoneChecked && <Check size={14} strokeWidth={3} />}
                      </label>
                    </div>

                    <div className="notice-prefs-check-cell">
                      <label
                        className={`notice-prefs-checkbox${emailChecked ? " is-checked" : ""}`}
                        aria-label={`${t(row.titleKey)} — ${t("Email")}`}
                      >
                        <input
                          type="checkbox"
                          checked={emailChecked}
                          disabled={busy === "save"}
                          onChange={(event) =>
                            toggleRow(row, "email", event.target.checked)
                          }
                        />
                        {emailChecked && <Check size={14} strokeWidth={3} />}
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="notice-prefs-save-btn"
              disabled={busy === "save"}
              onClick={() => void handleSave()}
            >
              <Check size={17} strokeWidth={2.5} aria-hidden="true" />
              <span>{busy === "save" ? t("Saving…") : t("Save")}</span>
            </button>
          </>
        )
      )}
    </section>
  );
}
