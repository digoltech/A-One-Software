"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, LoaderCircle, MapPin } from "lucide-react";
import { getOperator, updateOperator } from "../auth/services/api-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  formatOperatorPhoneSubmit,
  packOperatorMeta,
  parseOperatorMeta,
  stripOperatorIndiaPrefix,
} from "./operator-formatters";
import "../../styles/operators-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { RequiredMark } from "../../ui/RequiredMark";

export function OperatorEditPage({ id }: { id: string }) {
  const router = useRouter();
  const t = useTranslations();

  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [city, setCity] = useState("");
  const [commissionPct, setCommissionPct] = useState("");
  const [gstin, setGstin] = useState("");
  const [pan, setPan] = useState("");
  const [paused, setPaused] = useState(false);
  const [cleanNotes, setCleanNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (id.toLowerCase() === "self") {
      router.replace("/dashboard/operators/self");
      return;
    }
    let active = true;
    void getOperator(id)
      .then((row) => {
        if (!active) return;
        setName(row.name);
        setContactPerson(row.contactPerson ?? "");
        setPhone(stripOperatorIndiaPrefix(row.contactPhone));
        setAlternatePhone(
          row.alternatePhone
            ? stripOperatorIndiaPrefix(row.alternatePhone)
            : "",
        );
        setEmail(row.email ?? "");
        setWebsite(row.website ?? "");
        setCity(row.address ?? "");
        setGstin(row.gstin ?? "");
        setPan(row.pan ?? "");
        const meta = parseOperatorMeta(row.notes);
        setCommissionPct(meta.commissionPct);
        setPaused(meta.paused);
        setCleanNotes(meta.cleanNotes);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load operator",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, router]);

  const nameValid = name.trim().length >= 2;
  const backHref = `/dashboard/operators/${encodeURIComponent(id)}`;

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

    const formattedAltPhone = alternatePhone.trim()
      ? formatOperatorPhoneSubmit(alternatePhone)
      : "";
    if (formattedAltPhone && formattedAltPhone.replace(/\D/g, "").length < 7) {
      setError(t("Enter a valid alternate phone number."));
      return;
    }

    setBusy(true);
    setError("");
    try {
      const notes = packOperatorMeta({
        commissionPct: commissionPct.trim(),
        paused,
        cleanNotes,
      });
      await updateOperator(id, {
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        contactPhone: formattedPhone,
        alternatePhone: formattedAltPhone,
        email: email.trim(),
        website: website.trim(),
        address: city.trim(),
        gstin: gstin.trim().toUpperCase(),
        pan: pan.trim().toUpperCase(),
        notes,
      });
      router.push(backHref);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update operator",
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
            <h1>{t("Edit operator")}</h1>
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

        {loading ? (
          <div className="operators-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : (
          <>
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
                  {t("Contact person")} ({t("optional")})
                </span>
                <div className="operators-input-shell">
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(event) => setContactPerson(event.target.value)}
                    maxLength={120}
                    placeholder="Ramesh Patel"
                  />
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
                      setPhone(
                        event.target.value.replace(/\D/g, "").slice(0, 10),
                      )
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
                    onChange={(event) =>
                      setGstin(event.target.value.toUpperCase())
                    }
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
                    onChange={(event) =>
                      setPan(event.target.value.toUpperCase())
                    }
                    maxLength={10}
                    placeholder="ABCDE1234F"
                  />
                </div>
              </label>

              <label className="operators-editor-field">
                <span className="operators-field-caption">{t("Status")}</span>
                <CustomSelect
                  className="operators-editor-select"
                  value={paused ? "PAUSED" : "ACTIVE"}
                  onChange={(event) =>
                    setPaused(event.target.value === "PAUSED")
                  }
                >
                  <option value="ACTIVE">{t("Active")}</option>
                  <option value="PAUSED">{t("Paused")}</option>
                </CustomSelect>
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
          </>
        )}
      </form>
    </div>
  );
}
