"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, MapPin } from "lucide-react";
import { createOperator } from "../auth/services/api-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";
import {
  formatOperatorPhoneSubmit,
  packOperatorMeta,
} from "./operator-formatters";
import "../../styles/operators-hub.css";
import { RequiredMark } from "../../ui/RequiredMark";

export function OperatorAddPage({ returnTo }: { returnTo?: string } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const t = useTranslations();
  const savedRef = useRef(false);

  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "";
  const backHref = safeReturnTo || "/dashboard/operators";
  const initialDraft = draftId
    ? getEntityDraft<{
        name?: string;
        phone?: string;
        alternatePhone?: string;
        email?: string;
        website?: string;
        city?: string;
        commissionPct?: string;
        gstin?: string;
        pan?: string;
      }>("operators", draftId)?.data
    : undefined;

  const [name, setName] = useState(initialDraft?.name ?? "");
  const [phone, setPhone] = useState(initialDraft?.phone ?? "");
  const [alternatePhone, setAlternatePhone] = useState(
    initialDraft?.alternatePhone ?? "",
  );
  const [email, setEmail] = useState(initialDraft?.email ?? "");
  const [website, setWebsite] = useState(initialDraft?.website ?? "");
  const [city, setCity] = useState(initialDraft?.city ?? "");
  const [commissionPct, setCommissionPct] = useState(
    initialDraft?.commissionPct ?? "",
  );
  const [gstin, setGstin] = useState(initialDraft?.gstin ?? "");
  const [pan, setPan] = useState(initialDraft?.pan ?? "");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useAutoSaveEntityDraft({
    resource: "operators",
    draftId,
    enabled: true,
    savedRef,
    getDraft: () => {
      if (
        !name.trim() &&
        !phone.trim() &&
        !email.trim() &&
        !city.trim() &&
        !gstin.trim()
      ) {
        return null;
      }
      return {
        title: name.trim() || phone.trim() || "Untitled operator",
        subtitle: phone.trim() || city.trim() || undefined,
        data: {
          name,
          phone,
          alternatePhone,
          email,
          website,
          city,
          commissionPct,
          gstin,
          pan,
        },
      };
    },
  });

  const nameValid = name.trim().length >= 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("Enter operator name."));
      return;
    }
    const formattedPhone = formatOperatorPhoneSubmit(phone);
    if (formattedPhone.replace(/\D/g, "").length < 7) {
      setError(t("Enter a valid phone number."));
      return;
    }

    setBusy(true);
    setError("");
    try {
      const notes = packOperatorMeta({
        commissionPct: commissionPct.trim(),
        paused: false,
      });
      const formattedAltPhone = alternatePhone.trim()
        ? formatOperatorPhoneSubmit(alternatePhone)
        : undefined;
      if (
        formattedAltPhone &&
        formattedAltPhone.replace(/\D/g, "").length < 7
      ) {
        setError(t("Enter a valid alternate phone number."));
        return;
      }
      const created = await createOperator({
        name: name.trim(),
        contactPhone: formattedPhone,
        alternatePhone: formattedAltPhone,
        email: email.trim() || undefined,
        website: website.trim() || undefined,
        address: city.trim() || undefined,
        gstin: gstin.trim().toUpperCase() || undefined,
        pan: pan.trim().toUpperCase() || undefined,
        notes: notes || undefined,
      });
      savedRef.current = true;
      deleteEntityDraft("operators", draftId);
      if (safeReturnTo) {
        try {
          sessionStorage.setItem("aone_bus_form_created_operator", created.id);
        } catch {
          // Ignore storage errors
        }
      }
      router.push(
        safeReturnTo ||
          `/dashboard/operators/${encodeURIComponent(created.id)}`,
      );
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to add operator",
      );
      setBusy(false);
    }
  }

  return (
    <div className="operators-editor-shell">
      <div className="operators-header-row">
        <div className="operators-title-wrap">
          <Link
            href={backHref}
            className="operators-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="operators-title-group">
            <h1>{t("New operator")}</h1>
            <p className="operators-subtitle">{t("Fill in details")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="operators-editor-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="operators-editor-grid">
          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Name")}
              <RequiredMark required />
            </span>
            <div
              className={`operators-input-shell ${nameValid ? "is-valid" : ""}`}
            >
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={160}
                placeholder="Shree Travels"
              />
              {nameValid && (
                <Check
                  size={16}
                  className="operators-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Phone")}
              <RequiredMark required />
            </span>
            <div className="operators-input-shell">
              <span className="operators-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                }
                required
                placeholder="9825070011"
                autoComplete="tel-national"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Alternate phone")} ({t("optional")})
            </span>
            <div className="operators-input-shell">
              <span className="operators-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={alternatePhone}
                onChange={(event) =>
                  setAlternatePhone(
                    event.target.value.replace(/\D/g, "").slice(0, 10),
                  )
                }
                placeholder="9825070012"
                autoComplete="tel-national"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Email")} ({t("optional")})
            </span>
            <div className="operators-input-shell">
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={160}
                placeholder="operator@example.com"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Website")} ({t("optional")})
            </span>
            <div className="operators-input-shell">
              <input
                type="url"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                maxLength={240}
                placeholder="https://example.com"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("City")} ({t("optional")})
            </span>
            <div className="operators-input-shell">
              <MapPin size={16} aria-hidden="true" />
              <input
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                maxLength={500}
                placeholder="Surat"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("Commission (%)")}
            </span>
            <div className="operators-input-shell">
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={commissionPct}
                onChange={(event) => setCommissionPct(event.target.value)}
                placeholder="8"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("GST (optional)")}
            </span>
            <div className="operators-input-shell">
              <input
                type="text"
                value={gstin}
                onChange={(event) => setGstin(event.target.value.toUpperCase())}
                maxLength={15}
                placeholder="24ABCDE1234F1Z5"
              />
            </div>
          </label>

          <label className="operators-editor-field">
            <span className="operators-field-caption">
              {t("PAN")} ({t("optional")})
            </span>
            <div className="operators-input-shell">
              <input
                type="text"
                value={pan}
                onChange={(event) => setPan(event.target.value.toUpperCase())}
                maxLength={10}
                placeholder="ABCDE1234F"
              />
            </div>
          </label>
        </div>

        <div className="operators-editor-actions">
          <button
            type="submit"
            className="operators-primary-pill"
            disabled={busy}
          >
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save")}</span>
          </button>
          <Link href={backHref} className="operators-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
