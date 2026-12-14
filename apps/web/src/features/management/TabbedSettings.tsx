"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Camera,
  Check,
  Mail,
  MapPin,
  Shield,
  Upload,
  Users,
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import {
  apiUrl,
  getAgencySettings,
  getProfile,
  resolveAssetUrl,
  saveAgencySettings,
  saveProfile,
  uploadAgencyAsset,
  uploadProfileAvatar,
} from "../auth/services/api-client";
import { NotificationsPage } from "./NotificationsPage";
import { BillingWorkspace } from "../billing/BillingWorkspace";
import { CustomSelect } from "../../ui/CustomSelect";
import { SubscriptionAdmin } from "./SubscriptionAdmin";
import {
  SettingsSecurityPanel,
  type SecuritySubView,
} from "./SettingsSecurityPanel";
import {
  loadGeneratedTranslations,
  translate,
  type Locale,
} from "../../i18n/dictionaries";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/settings-hub.css";

type Tab =
  | "profile"
  | "agency"
  | "ui"
  | "security"
  | "access"
  | "notifications"
  | "billing";

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

async function applyLocaleChange(next: Locale, onRefresh: () => void) {
  if (next !== "en") {
    await loadGeneratedTranslations();
  }
  document.cookie = `digol_locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  document.documentElement.lang = next;
  window.dispatchEvent(
    new CustomEvent("digol-locale-change", { detail: next }),
  );
  onRefresh();
}

function persistDisplayAppearance(fontSize: string, theme: string) {
  try {
    localStorage.setItem("digol-font-size", fontSize);
    localStorage.setItem("digol-theme", theme);
    document.documentElement.dataset.fontSize = fontSize;
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    document.documentElement.dataset.theme =
      theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    window.dispatchEvent(new Event("digol-appearance"));
  } catch {
    /* ignore */
  }
}

function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] ?? "", lastName: "-" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function SettingsWorkspace({
  initialTab = "profile",
}: {
  initialTab?: Tab;
}) {
  const { user, refreshUser, patchUser } = useAuth();
  const locale = useLocale();
  const t = useTranslations();
  const router = useRouter();

  const userId = user?.id;
  const userRole = user?.role;
  const userRoleName = user?.roleName;
  const userPermissions = user?.permissions;

  const canSeeAdvanced =
    userRole === "AGENCY_ADMIN" ||
    userRole === "BRANCH_ADMIN" ||
    userRole === "ADMIN" ||
    userRole === "SUPER_ADMIN";
  const canEditAgency = Boolean(
    userRole === "SUPER_ADMIN" ||
    userRole === "ADMIN" ||
    userRole === "AGENCY_ADMIN" ||
    userRole === "BRANCH_ADMIN" ||
    userPermissions?.includes("company:update") ||
    userPermissions?.includes("agency:update"),
  );

  const [active, setActive] = useState<Tab>(initialTab);
  const [securitySubView, setSecuritySubView] =
    useState<SecuritySubView>("overview");

  // Profile form state (Screenshot 1)
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [photoPreview, setPhotoPreview] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");

  // Business form state (Screenshot 2)
  const [agencyName, setAgencyName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [city, setCity] = useState("");
  const [helpline, setHelpline] = useState("");
  const [address, setAddress] = useState("");
  const [ticketFooter, setTicketFooter] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [agencyExtras, setAgencyExtras] = useState({
    email: null as string | null,
    state: null as string | null,
    country: null as string | null,
    websiteUrl: null as string | null,
    facebookUrl: null as string | null,
    instagramUrl: null as string | null,
    xUrl: null as string | null,
    linkedinUrl: null as string | null,
    signatureUrl: null as string | null,
  });
  const [agencyLoaded, setAgencyLoaded] = useState(false);
  const [agencyBusy, setAgencyBusy] = useState("");
  const [agencyNotice, setAgencyNotice] = useState("");
  const [agencyError, setAgencyError] = useState("");

  // Display / Appearance state (Screenshot 3)
  const [draftLocale, setDraftLocale] = useState<Locale>(locale);
  const [fontSize, setFontSize] = useState("large");
  const [theme, setTheme] = useState("light");
  const [displayNotice, setDisplayNotice] = useState("");

  // Sync URL ?tab=...
  useEffect(() => {
    const current = new URL(window.location.href);
    if (!current.searchParams.has("tab")) {
      current.searchParams.set("tab", initialTab);
      window.history.replaceState(null, "", current.pathname + current.search);
    }
    const onPop = () => {
      const nextTab = new URLSearchParams(window.location.search).get(
        "tab",
      ) as Tab | null;
      if (
        nextTab &&
        [
          "profile",
          "agency",
          "ui",
          "security",
          "access",
          "notifications",
          "billing",
        ].includes(nextTab)
      ) {
        setActive(nextTab);
      } else {
        setActive("profile");
      }
      setSecuritySubView("overview");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [initialTab]);

  // Load saved local preferences
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const storedSize = localStorage.getItem("digol-font-size");
        const storedTheme = localStorage.getItem("digol-theme");
        const storedFooter = localStorage.getItem("aone-ticket-footer");
        const storedPhoto = userId
          ? localStorage.getItem(`aone-avatar-${userId}`)
          : "";
        if (storedSize) setFontSize(storedSize);
        if (storedTheme) setTheme(storedTheme);
        if (storedFooter !== null) setTicketFooter(storedFooter);
        if (storedPhoto) setPhotoPreview(storedPhoto);
      } catch {
        /* ignore unavailable storage */
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [userId]);

  // Keep draftLocale aligned when locale prop updates
  useEffect(() => {
    const timer = window.setTimeout(() => setDraftLocale(locale), 0);
    return () => window.clearTimeout(timer);
  }, [locale]);

  // Load Profile
  useEffect(() => {
    let activeFlag = true;
    getProfile()
      .then((res) => {
        if (!activeFlag) return;
        setFullName(`${res.firstName} ${res.lastName}`.trim());
        setMobile(res.phone ?? "");
        setEmail(res.email);
        setRoleLabel(res.role.name ?? userRoleName ?? "");
        if (res.avatarUrl) {
          setPhotoPreview(`${apiUrl}${res.avatarUrl}`);
        }
      })
      .catch((cause) => {
        if (activeFlag) {
          setProfileError(
            cause instanceof Error ? cause.message : "Unable to load profile.",
          );
        }
      });
    return () => {
      activeFlag = false;
    };
  }, [userRoleName]);

  // Load Agency Settings
  useEffect(() => {
    if (!userId) return;
    let activeFlag = true;
    getAgencySettings()
      .then((agency) => {
        if (!activeFlag) return;
        setAgencyName(agency.name ?? "");
        setGstNumber(agency.gstNumber ?? "");
        setCity(agency.city ?? "");
        setHelpline(agency.phone ?? "");
        setAddress(agency.address ?? "");
        setLogoUrl(agency.logoUrl ?? "");
        setAgencyExtras({
          email: agency.email ?? null,
          state: agency.state ?? null,
          country: agency.country ?? null,
          websiteUrl: agency.websiteUrl ?? null,
          facebookUrl: agency.facebookUrl ?? null,
          instagramUrl: agency.instagramUrl ?? null,
          xUrl: agency.xUrl ?? null,
          linkedinUrl: agency.linkedinUrl ?? null,
          signatureUrl: agency.signatureUrl ?? null,
        });
        setAgencyLoaded(true);
      })
      .catch((cause) => {
        if (activeFlag) {
          setAgencyError(
            cause instanceof Error
              ? cause.message
              : "Unable to load agency details.",
          );
          setAgencyLoaded(true);
        }
      });
    return () => {
      activeFlag = false;
    };
  }, [userId]);

  const selectTab = (tab: Tab) => {
    setActive(tab);
    setSecuritySubView("overview");
    const next = new URL(window.location.href);
    next.searchParams.set("tab", tab);
    window.history.pushState(null, "", next.pathname + next.search);
  };

  const handlePhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProfileError("");
    setProfileBusy(true);
    try {
      const { avatarUrl } = await uploadProfileAvatar(file);
      const nextUrl = resolveAssetUrl(avatarUrl);
      setPhotoPreview(nextUrl);
      await refreshUser();
      patchUser({ avatarUrl });
      setProfileNotice("Profile photo updated.");
      if (userId) {
        try {
          localStorage.setItem(`aone-avatar-${userId}`, nextUrl);
        } catch {
          /* ignore quota error */
        }
      }
    } catch (cause) {
      setProfileError(
        cause instanceof Error
          ? cause.message
          : "Unable to upload profile photo.",
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileBusy(true);
    setProfileNotice("");
    setProfileError("");
    try {
      const { firstName, lastName } = splitFullName(fullName);
      const updated = await saveProfile({
        firstName,
        lastName,
        phone: mobile.trim() || null,
      });
      setFullName(`${updated.firstName} ${updated.lastName}`.trim());
      setMobile(updated.phone ?? "");
      patchUser({
        firstName: updated.firstName,
        lastName: updated.lastName,
      });
      await refreshUser();
      setProfileNotice(t("Preferences saved"));
    } catch (cause) {
      setProfileError(
        cause instanceof Error ? cause.message : "Unable to save profile.",
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const handleAgencyAssetUpload = async (
    kind: "logo" | "signature",
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 1_048_576
    ) {
      setAgencyError("Choose a PNG, JPEG or WebP image under 1 MB.");
      event.target.value = "";
      return;
    }
    setAgencyBusy(kind);
    setAgencyError("");
    setAgencyNotice("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const uploaded = await uploadAgencyAsset({
        kind,
        mimeType: file.type as "image/png" | "image/jpeg" | "image/webp",
        base64: btoa(binary),
      });
      if (kind === "logo") {
        setLogoUrl(uploaded.url);
      } else {
        setAgencyExtras((prev) => ({ ...prev, signatureUrl: uploaded.url }));
      }
      if (agencyName.trim()) {
        const nextLogoUrl =
          kind === "logo" ? uploaded.url : logoUrl.trim() || null;
        const nextSignatureUrl =
          kind === "signature"
            ? uploaded.url
            : agencyExtras.signatureUrl || null;
        await saveAgencySettings({
          ...agencyExtras,
          name: agencyName.trim(),
          gstNumber: gstNumber.trim().toUpperCase() || null,
          city: city.trim() || null,
          phone: helpline.trim() || null,
          address: address.trim() || null,
          logoUrl: nextLogoUrl,
          signatureUrl: nextSignatureUrl,
        });
        setAgencyNotice(t("Preferences saved"));
      }
    } catch (cause) {
      setAgencyError(
        cause instanceof Error
          ? cause.message
          : `Unable to upload ${kind === "logo" ? "logo" : "signature"}.`,
      );
    } finally {
      setAgencyBusy("");
      event.target.value = "";
    }
  };

  const handleSaveBusiness = async (event: FormEvent) => {
    event.preventDefault();
    if (!canEditAgency) return;
    setAgencyBusy("save");
    setAgencyError("");
    setAgencyNotice("");
    try {
      const saved = await saveAgencySettings({
        ...agencyExtras,
        name: agencyName.trim(),
        gstNumber: gstNumber.trim().toUpperCase() || null,
        city: city.trim() || null,
        phone: helpline.trim() || null,
        address: address.trim() || null,
        logoUrl: logoUrl.trim() || null,
      });
      setAgencyName(saved.name ?? "");
      setGstNumber(saved.gstNumber ?? "");
      setCity(saved.city ?? "");
      setHelpline(saved.phone ?? "");
      setAddress(saved.address ?? "");
      setLogoUrl(saved.logoUrl ?? "");
      try {
        localStorage.setItem("aone-ticket-footer", ticketFooter.trim());
      } catch {
        /* ignore */
      }
      setAgencyNotice(t("Preferences saved"));
    } catch (cause) {
      setAgencyError(
        cause instanceof Error
          ? cause.message
          : "Unable to save agency details.",
      );
    } finally {
      setAgencyBusy("");
    }
  };

  const handleSaveDisplay = async () => {
    persistDisplayAppearance(fontSize, theme);
    if (draftLocale !== locale) {
      await applyLocaleChange(draftLocale, () => router.refresh());
    }
    setDisplayNotice(translate(draftLocale, "Preferences saved"));
  };

  if (active === "notifications") {
    return <NotificationsPage preferencesOnly />;
  }

  if (active === "billing") {
    return userRole === "SUPER_ADMIN" ? (
      <SubscriptionAdmin />
    ) : (
      <BillingWorkspace embedded />
    );
  }

  // Dedicated full-screen Security sub-view (Password / Email / 2-step)
  if (active === "security" && securitySubView !== "overview") {
    return (
      <SettingsSecurityPanel
        subView={securitySubView}
        onChangeSubView={setSecuritySubView}
      />
    );
  }

  const subtitleByTab: Record<string, string> = {
    profile: t("Your information"),
    agency: t("Agency details"),
    ui: t("Language, text size, colour"),
    security: t("Password, email and two-step security"),
    access: t("Only visible to authorized users"),
  };

  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "RO";

  const gstValid = GSTIN_PATTERN.test(gstNumber.trim().toUpperCase());

  return (
    <div className="settings-hub">
      <header className="settings-hub-header">
        <div>
          <h1>{t("Settings")}</h1>
          <p className="settings-hub-subtitle">
            {subtitleByTab[active] ?? t("Your information")}
          </p>
        </div>
      </header>

      {/* Segmented Pill Tabs */}
      <nav
        className="settings-pill-tabs"
        role="tablist"
        aria-label={t("Settings")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={active === "profile"}
          className={`settings-pill-tab${active === "profile" ? " is-active" : ""}`}
          onClick={() => selectTab("profile")}
        >
          {t("Profile")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={active === "agency"}
          className={`settings-pill-tab${active === "agency" ? " is-active" : ""}`}
          onClick={() => selectTab("agency")}
        >
          {t("Business")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={active === "ui"}
          className={`settings-pill-tab${active === "ui" ? " is-active" : ""}`}
          onClick={() => selectTab("ui")}
        >
          {t("Language & display")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={active === "security"}
          className={`settings-pill-tab${active === "security" ? " is-active" : ""}`}
          onClick={() => selectTab("security")}
        >
          {t("Security")}
        </button>
        {canSeeAdvanced && (
          <button
            type="button"
            role="tab"
            aria-selected={active === "access"}
            className={`settings-pill-tab${active === "access" ? " is-active" : ""}`}
            onClick={() => selectTab("access")}
          >
            {t("Advanced")}
          </button>
        )}
      </nav>

      {/* Tab 1: Profile */}
      {active === "profile" && (
        <form
          className="settings-card"
          onSubmit={(event) => void handleSaveProfile(event)}
        >
          <div className="settings-avatar-row">
            <span className="settings-avatar-circle" aria-hidden="true">
              {photoPreview ? <img src={photoPreview} alt="" /> : initials}
            </span>
            <label className="settings-photo-btn">
              <Camera size={15} aria-hidden="true" />
              <span>{t("Change photo")}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
              />
            </label>
          </div>

          <div className="settings-form-grid">
            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="prof-name">
                {t("Name")}
              </label>
              <div className="settings-input-wrap">
                <input
                  id="prof-name"
                  type="text"
                  className="settings-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="prof-mobile">
                {t("Mobile")}
              </label>
              <div className="settings-input-wrap">
                <span className="settings-input-prefix">+91</span>
                <input
                  id="prof-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern={mobile ? "[0-9]{10}" : undefined}
                  className="settings-input"
                  value={mobile}
                  onChange={(e) =>
                    setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                />
              </div>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="prof-email">
                {t("Email")}
              </label>
              <div className="settings-input-wrap is-readonly">
                <Mail
                  size={16}
                  className="settings-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="prof-email"
                  type="email"
                  className="settings-input"
                  value={email}
                  readOnly
                />
              </div>
              <button
                type="button"
                className="settings-field-link"
                onClick={() => {
                  selectTab("security");
                  setSecuritySubView("email");
                }}
              >
                {t("Open the Security tab to change email")}
              </button>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="prof-role">
                {t("Role")}
              </label>
              <div className="settings-input-wrap is-readonly">
                <CustomSelect
                  id="prof-role"
                  className="settings-select"
                  value={roleLabel || t("Owner")}
                  disabled
                >
                  <option value={roleLabel || t("Owner")}>
                    {roleLabel || t("Owner")}
                  </option>
                </CustomSelect>
              </div>
            </div>
          </div>

          {profileError && (
            <p className="settings-feedback is-error" role="alert">
              {profileError}
            </p>
          )}
          {profileNotice && (
            <p className="settings-feedback is-success" role="status">
              {profileNotice}
            </p>
          )}

          <button
            type="submit"
            className="settings-primary-full"
            disabled={profileBusy}
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            <span>{profileBusy ? t("Saving…") : t("Save")}</span>
          </button>
        </form>
      )}

      {/* Tab 2: Business */}
      {active === "agency" && (
        <form
          className="settings-card"
          onSubmit={(event) => void handleSaveBusiness(event)}
        >
          <div className="settings-form-grid">
            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="biz-name">
                {t("Agency name")}
              </label>
              <div className="settings-input-wrap">
                <input
                  id="biz-name"
                  type="text"
                  className="settings-input"
                  value={agencyName}
                  disabled={!canEditAgency || !agencyLoaded}
                  onChange={(e) => setAgencyName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="biz-gst">
                {t("GST number")}
              </label>
              <div
                className={`settings-input-wrap${gstValid ? " is-valid" : ""}`}
              >
                <input
                  id="biz-gst"
                  type="text"
                  className="settings-input"
                  value={gstNumber}
                  disabled={!canEditAgency || !agencyLoaded}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                />
                {gstValid && (
                  <Check
                    size={16}
                    className="settings-valid-check"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="biz-city">
                {t("Main city")}
              </label>
              <div className="settings-input-wrap">
                <MapPin
                  size={16}
                  className="settings-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="biz-city"
                  type="text"
                  className="settings-input"
                  value={city}
                  disabled={!canEditAgency || !agencyLoaded}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
            </div>

            <div className="settings-field-group">
              <label className="settings-field-label" htmlFor="biz-phone">
                {t("Helpline number")}
              </label>
              <div className="settings-input-wrap">
                <span className="settings-input-prefix">+91</span>
                <input
                  id="biz-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern={helpline ? "[0-9]{10}" : undefined}
                  className="settings-input"
                  value={helpline}
                  disabled={!canEditAgency || !agencyLoaded}
                  onChange={(e) =>
                    setHelpline(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                />
              </div>
            </div>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="biz-address">
              {t("Agency address")}
            </label>
            <div className="settings-textarea-wrap">
              <textarea
                id="biz-address"
                className="settings-textarea"
                value={address}
                disabled={!canEditAgency || !agencyLoaded}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="settings-field-group">
            <label className="settings-field-label" htmlFor="biz-footer">
              {t("Ticket footer text")}
            </label>
            <div className="settings-textarea-wrap">
              <textarea
                id="biz-footer"
                className="settings-textarea"
                value={ticketFooter}
                disabled={!canEditAgency}
                onChange={(e) => setTicketFooter(e.target.value)}
              />
            </div>
          </div>

          {[
            {
              key: "websiteUrl" as const,
              label: "Website",
              placeholder: "https://example.com",
            },
            {
              key: "facebookUrl" as const,
              label: "Facebook",
              placeholder: "https://facebook.com/...",
            },
            {
              key: "instagramUrl" as const,
              label: "Instagram",
              placeholder: "https://instagram.com/...",
            },
            {
              key: "xUrl" as const,
              label: "X / Twitter",
              placeholder: "https://x.com/...",
            },
            {
              key: "linkedinUrl" as const,
              label: "LinkedIn",
              placeholder: "https://linkedin.com/company/...",
            },
          ].map((item) => (
            <div key={item.key} className="settings-field-group">
              <label
                className="settings-field-label"
                htmlFor={`biz-${item.key}`}
              >
                {t(item.label)}
              </label>
              <div className="settings-input-shell">
                <input
                  id={`biz-${item.key}`}
                  type="url"
                  value={agencyExtras[item.key] ?? ""}
                  disabled={!canEditAgency || !agencyLoaded}
                  placeholder={item.placeholder}
                  onChange={(e) =>
                    setAgencyExtras((prev) => ({
                      ...prev,
                      [item.key]: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
          ))}

          <label className="settings-logo-dropzone">
            {logoUrl ? (
              <div className="settings-logo-preview">
                <img
                  src={
                    logoUrl.startsWith("/api/")
                      ? `${apiUrl}${logoUrl}`
                      : logoUrl
                  }
                  alt={t("Agency name")}
                />
                <span>{t("Change logo (PNG)")}</span>
              </div>
            ) : (
              <>
                <Upload size={18} aria-hidden="true" />
                <span>
                  {agencyBusy === "logo"
                    ? t("Saving…")
                    : t("Change logo (PNG)")}
                </span>
              </>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={!canEditAgency || agencyBusy === "logo"}
              onChange={(e) => void handleAgencyAssetUpload("logo", e)}
            />
          </label>

          <label className="settings-logo-dropzone">
            {agencyExtras.signatureUrl ? (
              <div className="settings-logo-preview">
                <img
                  src={
                    agencyExtras.signatureUrl.startsWith("/api/")
                      ? `${apiUrl}${agencyExtras.signatureUrl}`
                      : agencyExtras.signatureUrl
                  }
                  alt={t("Authorized signature")}
                />
                <span>{t("Authorized signature")}</span>
              </div>
            ) : (
              <>
                <Upload size={18} aria-hidden="true" />
                <span>
                  {agencyBusy === "signature"
                    ? t("Saving…")
                    : t("Upload authorized signature")}
                </span>
              </>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={!canEditAgency || agencyBusy === "signature"}
              onChange={(e) => void handleAgencyAssetUpload("signature", e)}
            />
          </label>

          {agencyError && (
            <p className="settings-feedback is-error" role="alert">
              {agencyError}
            </p>
          )}
          {agencyNotice && (
            <p className="settings-feedback is-success" role="status">
              {agencyNotice}
            </p>
          )}

          <button
            type="submit"
            className="settings-primary-full"
            disabled={!canEditAgency || agencyBusy === "save"}
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            <span>{agencyBusy === "save" ? t("Saving…") : t("Save")}</span>
          </button>
        </form>
      )}

      {/* Tab 3: Language & Display */}
      {active === "ui" && (
        <div className="settings-card">
          <div className="settings-field-group">
            <span className="settings-field-label">{t("Language")}</span>
            <div className="settings-option-grid">
              {[
                { code: "hi" as Locale, label: "हिंदी", sub: "Hindi" },
                { code: "gu" as Locale, label: "ગુજરાતી", sub: "Gujarati" },
                { code: "en" as Locale, label: "English", sub: "अंग्रेज़ी" },
              ].map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={`settings-lang-card${draftLocale === item.code ? " is-selected" : ""}`}
                  onClick={() => {
                    setDraftLocale(item.code);
                    setDisplayNotice("");
                    void applyLocaleChange(item.code, () => router.refresh());
                  }}
                >
                  <div>
                    <strong>{item.label}</strong>
                    <small>{item.sub}</small>
                  </div>
                  {draftLocale === item.code && (
                    <Check
                      size={18}
                      strokeWidth={2.5}
                      className="settings-lang-check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-field-group">
            <span className="settings-field-label">{t("Text size")}</span>
            <div className="settings-option-grid">
              {[
                { value: "standard", label: t("Normal") },
                { value: "large", label: t("Large") },
                { value: "largest", label: t("Largest") },
              ].map((size) => (
                <button
                  key={size.value}
                  type="button"
                  className={`settings-segment-btn${fontSize === size.value ? " is-selected" : ""}`}
                  onClick={() => {
                    setFontSize(size.value);
                    persistDisplayAppearance(size.value, theme);
                    setDisplayNotice("");
                  }}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-field-group">
            <span className="settings-field-label">{t("Colour (Theme)")}</span>
            <div className="settings-option-grid">
              {[
                { value: "light", label: t("Light") },
                { value: "dark", label: t("Dark") },
                { value: "system", label: t("System") },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`settings-segment-btn${theme === opt.value ? " is-selected" : ""}`}
                  onClick={() => {
                    setTheme(opt.value);
                    setDisplayNotice("");
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {displayNotice && (
            <p className="settings-feedback is-success" role="status">
              {displayNotice}
            </p>
          )}

          <button
            type="button"
            className="settings-primary-full"
            onClick={() => void handleSaveDisplay()}
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            <span>{t("Save")}</span>
          </button>
        </div>
      )}

      {/* Tab 4: Security Overview */}
      {active === "security" && (
        <SettingsSecurityPanel
          subView={securitySubView}
          onChangeSubView={setSecuritySubView}
        />
      )}

      {/* Tab 5: Advanced */}
      {active === "access" && (
        <div className="settings-list-card">
          <Link href="/dashboard/team/roles" className="settings-nav-row">
            <span className="settings-row-icon is-pink" aria-hidden="true">
              <Shield size={18} />
            </span>
            <span className="settings-row-copy">
              <strong>{t("Custom roles")}</strong>
              <small>{t("Create or edit roles")}</small>
            </span>
            <ArrowRight
              size={17}
              className="settings-row-arrow"
              aria-hidden="true"
            />
          </Link>

          <Link href="/dashboard/team" className="settings-nav-row">
            <span className="settings-row-icon is-pink" aria-hidden="true">
              <Users size={18} />
            </span>
            <span className="settings-row-copy">
              <strong>{t("Members & access")}</strong>
              <small>{t("Who can do what")}</small>
            </span>
            <ArrowRight
              size={17}
              className="settings-row-arrow"
              aria-hidden="true"
            />
          </Link>

          <Link href="/dashboard/branches" className="settings-nav-row">
            <span className="settings-row-icon is-pink" aria-hidden="true">
              <Building2 size={18} />
            </span>
            <span className="settings-row-copy">
              <strong>{t("Branches")}</strong>
              <small>{t("Add or edit branches")}</small>
            </span>
            <ArrowRight
              size={17}
              className="settings-row-arrow"
              aria-hidden="true"
            />
          </Link>
        </div>
      )}
    </div>
  );
}
