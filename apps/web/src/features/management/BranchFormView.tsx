"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, MapPin } from "lucide-react";
import {
  createBranch,
  getBranch,
  updateBranch,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/branches-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { RequiredMark } from "../../ui/RequiredMark";

function suggestBranchCode(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase();
}

function stripIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone
    .trim()
    .replace(/^\+?91[\s-]*/, "")
    .replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function formatPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed.replace(/\s+/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits || trimmed;
}

export function BranchFormView({ branchId }: { branchId?: string }) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(Boolean(branchId));
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    void getBranch(branchId)
      .then((branch) => {
        if (!active) return;
        setName(branch.name);
        setCode(branch.code);
        setCity(branch.city ?? "");
        setPhone(stripIndiaPrefix(branch.phone));
        setAddress(branch.address ?? "");
        setStatus(branch.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load branch",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  const nameValid = name.trim().length >= 2;
  const backHref = branchId
    ? `/dashboard/branches/${encodeURIComponent(branchId)}`
    : "/dashboard/branches";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nameValid) {
      setError(t("Enter branch name."));
      return;
    }
    const cleanedCode = code.trim().toUpperCase();
    if (cleanedCode.length < 2) {
      setError(t("Enter a valid branch code."));
      return;
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        name: name.trim(),
        code: cleanedCode,
        city: city.trim() || undefined,
        phone: formatPhoneSubmit(phone) || undefined,
        address: address.trim() || undefined,
        ...(branchId ? { status } : {}),
      };

      if (branchId) {
        await updateBranch(branchId, payload);
        router.push(`/dashboard/branches/${encodeURIComponent(branchId)}`);
      } else {
        const created = await createBranch(
          user?.agencyId ?? "default",
          payload,
        );
        router.push(`/dashboard/branches/${encodeURIComponent(created.id)}`);
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save branch",
      );
      setBusy(false);
    }
  }

  return (
    <div className="branches-editor-shell">
      <div className="branches-header-row">
        <div className="branches-title-wrap">
          <Link
            href={backHref}
            className="branches-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="branches-title-group">
            <h1>{branchId ? t("Edit branch") : t("New branch")}</h1>
            <p className="branches-subtitle">{t("Fill in details")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="branches-editor-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="branches-editor-grid">
          <label className="branches-editor-field">
            <span className="branches-field-caption">
              {t("Branch name")}
              <RequiredMark required />
            </span>
            <div
              className={`branches-input-shell ${nameValid ? "is-valid" : ""}`}
            >
              <input
                type="text"
                value={name}
                onChange={(event) => {
                  const next = event.target.value;
                  setName(next);
                  if (!codeTouched && !branchId) {
                    setCode(suggestBranchCode(next));
                  }
                }}
                required
                placeholder="Surat"
              />
              {nameValid && (
                <Check
                  size={16}
                  className="branches-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
          </label>

          <label className="branches-editor-field">
            <span className="branches-field-caption">
              {t("Code")}
              <RequiredMark required />
            </span>
            <div className="branches-input-shell">
              <input
                type="text"
                value={code}
                onChange={(event) => {
                  setCodeTouched(true);
                  setCode(event.target.value.toUpperCase());
                }}
                required
                maxLength={12}
                placeholder="SUR"
              />
            </div>
          </label>

          <label className="branches-editor-field">
            <span className="branches-field-caption">
              {t("City")} ({t("optional")})
            </span>
            <div className="branches-input-shell">
              <MapPin size={16} aria-hidden="true" />
              <input
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Surat"
              />
            </div>
          </label>

          <label className="branches-editor-field">
            <span className="branches-field-caption">
              {t("Phone")} ({t("optional")})
            </span>
            <div className="branches-input-shell">
              <span className="branches-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern={phone ? "[0-9]{10}" : undefined}
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="9825012345"
                autoComplete="tel-national"
              />
            </div>
          </label>

          <label className="branches-editor-field is-full">
            <span className="branches-field-caption">
              {t("Address")} ({t("optional")})
            </span>
            <textarea
              className="branches-editor-textarea"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Ring Road, Surat"
            />
          </label>

          {branchId && (
            <label className="branches-editor-field is-full">
              <span className="branches-field-caption">{t("Status")}</span>
              <CustomSelect
                className="branches-editor-select"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "ACTIVE" | "INACTIVE")
                }
              >
                <option value="ACTIVE">{t("Active")}</option>
                <option value="INACTIVE">{t("Closed")}</option>
              </CustomSelect>
            </label>
          )}
        </div>

        <div className="branches-editor-actions">
          <button
            type="submit"
            className="branches-primary-pill"
            disabled={busy}
          >
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save branch")}</span>
          </button>
          <Link href={backHref} className="branches-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
