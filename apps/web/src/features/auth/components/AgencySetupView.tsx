"use client";

import { useState } from "react";
import Image from "next/image";
import { z } from "zod";
import { ArrowRight, Check, ChevronDown, Upload, X } from "lucide-react";
import type { LocationSuggestion } from "../../../lib/india-locations";
import { LocationInput } from "../../../ui/LocationInput";
import { RequiredMark } from "../../../ui/RequiredMark";
import { AccountSetupStepper, AccountSplitShell } from "./AccountSplitShell";

export type AgencySetupDraft = {
  agencyName: string;
  gstNumber: string;
  primaryCity: string;
  agencyCity: string;
  agencyState: string;
  agencyAddress: string;
  logoFile: {
    name: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    base64: string;
    previewUrl: string;
  } | null;
};

const agencySchema = z.object({
  agencyName: z.string().trim().min(2, "Enter your agency name"),
  gstNumber: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) =>
        !value ||
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
          value.toUpperCase(),
        ),
      "Enter a valid 15-character GST number",
    ),
  primaryCity: z.string().trim().min(2, "Select or enter your primary city"),
});

const onboardingSteps = ["Account", "Agency", "First branch"] as const;

export function AgencySetupView({
  value,
  onNext,
}: {
  value: AgencySetupDraft;
  onNext: (next: AgencySetupDraft) => void;
}) {
  const [draft, setDraft] = useState<AgencySetupDraft>(value);
  const [error, setError] = useState("");

  const agencyNameValid = draft.agencyName.trim().length >= 2;

  function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (
      file.type !== "image/png" &&
      file.type !== "image/jpeg" &&
      file.type !== "image/webp"
    ) {
      setError("Upload a PNG or JPG logo image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Logo file must be 2 MB or smaller.");
      return;
    }

    const mimeType = file.type;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.includes(",") ? (dataUrl.split(",")[1] ?? "") : "";
      if (!base64) return;
      setError("");
      setDraft((prev) => ({
        ...prev,
        logoFile: {
          name: file.name,
          mimeType,
          base64,
          previewUrl: dataUrl,
        },
      }));
    };
    reader.readAsDataURL(file);
  }

  function handleLocationSelect(location: LocationSuggestion) {
    const city = location.city || location.state;
    const state = location.state || "";
    const display = state && city !== state ? `${city}, ${state}` : city;
    setDraft((prev) => ({
      ...prev,
      primaryCity: display,
      agencyCity: city,
      agencyState: state,
    }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = agencySchema.safeParse({
      agencyName: draft.agencyName,
      gstNumber: draft.gstNumber,
      primaryCity: draft.primaryCity,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details");
      return;
    }

    setError("");
    const [cityPart, statePart] = draft.primaryCity
      .split(",")
      .map((part) => part.trim());
    onNext({
      ...draft,
      agencyName: parsed.data.agencyName,
      gstNumber: draft.gstNumber.trim().toUpperCase(),
      agencyCity: draft.agencyCity || cityPart || draft.primaryCity.trim(),
      agencyState: draft.agencyState || statePart || "",
    });
  }

  return (
    <AccountSplitShell formLabelledBy="agency-setup-title">
      <AccountSetupStepper currentStep={2} steps={onboardingSteps} />

      <h2 id="agency-setup-title" className="account-open-heading">
        Your agency
      </h2>
      <p className="account-open-subheading">
        Fill this once — you can update it anytime in Settings
      </p>

      <form className="account-open-form" onSubmit={handleSubmit} noValidate>
        <div className="account-open-field">
          <label htmlFor="agencyName" className="account-open-label">
            Agency name <RequiredMark required />
          </label>
          <div
            className={`account-open-input-box${agencyNameValid ? " is-valid" : ""}`}
          >
            <input
              id="agencyName"
              name="agencyName"
              type="text"
              placeholder="AONE Tourism"
              className={`account-open-input account-open-input-plain${agencyNameValid ? " account-open-input-with-suffix" : ""}`}
              value={draft.agencyName}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  agencyName: event.target.value,
                }))
              }
              required
            />
            {agencyNameValid && (
              <span className="account-open-valid-mark" aria-hidden="true">
                <Check size={18} strokeWidth={2.4} />
              </span>
            )}
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="gstNumber" className="account-open-label">
            GST number (optional)
          </label>
          <div className="account-open-input-box">
            <input
              id="gstNumber"
              name="gstNumber"
              type="text"
              maxLength={15}
              placeholder="24ABCDE1234F1Z5"
              className="account-open-input account-open-input-plain account-open-input-code"
              value={draft.gstNumber}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  gstNumber: event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, ""),
                }))
              }
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="agencyPrimaryCity" className="account-open-label">
            Primary city <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <LocationInput
              id="agencyPrimaryCity"
              name="primaryCity"
              kind="city"
              placeholder="Anand, Gujarat"
              wrapperClassName="account-open-location-wrap"
              className="account-open-input account-open-input-plain account-open-input-with-suffix"
              value={draft.primaryCity}
              onValueChange={(valueText) =>
                setDraft((prev) => ({
                  ...prev,
                  primaryCity: valueText,
                  agencyCity: valueText,
                  agencyState: "",
                }))
              }
              onLocationSelect={handleLocationSelect}
              required
            />
            <span className="account-open-chevron-mark" aria-hidden="true">
              <ChevronDown size={18} strokeWidth={1.9} />
            </span>
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="agencyAddress" className="account-open-label">
            Agency address (optional)
          </label>
          <div className="account-open-textarea-box">
            <textarea
              id="agencyAddress"
              name="agencyAddress"
              rows={3}
              placeholder="Station Road, Anand 388001"
              className="account-open-textarea"
              value={draft.agencyAddress}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  agencyAddress: event.target.value,
                }))
              }
            />
          </div>
        </div>

        <div className="account-open-field">
          {draft.logoFile ? (
            <div className="account-logo-preview-card">
              <Image
                src={draft.logoFile.previewUrl}
                alt="Selected agency logo"
                width={44}
                height={44}
                unoptimized
                className="account-logo-preview-thumb"
              />
              <div className="account-logo-preview-meta">
                <strong>{draft.logoFile.name}</strong>
                <span>Ready to upload</span>
              </div>
              <button
                type="button"
                className="account-logo-remove-btn"
                aria-label="Remove selected logo"
                onClick={() =>
                  setDraft((prev) => ({ ...prev, logoFile: null }))
                }
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <label className="account-logo-dropzone">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={handleLogoChange}
              />
              <Upload size={20} strokeWidth={1.85} aria-hidden="true" />
              <span>Upload logo (PNG/JPG) — optional</span>
            </label>
          )}
        </div>

        {error && (
          <p className="account-open-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="account-open-submit">
          <span>Next: First branch</span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
    </AccountSplitShell>
  );
}
