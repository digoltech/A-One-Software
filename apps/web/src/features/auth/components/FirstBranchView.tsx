"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, Building2, Check, Mail, MapPin } from "lucide-react";
import type { LocationSuggestion } from "../../../lib/india-locations";
import { LocationInput } from "../../../ui/LocationInput";
import { RequiredMark } from "../../../ui/RequiredMark";
import { completeOnboarding, uploadAgencyAsset } from "../services/api-client";
import type { AgencySetupDraft } from "./AgencySetupView";
import { AccountSetupStepper, AccountSplitShell } from "./AccountSplitShell";

const branchSchema = z.object({
  branchName: z.string().trim().min(2, "Enter your branch name"),
  branchCode: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{2,6}$/, "Enter a 2–6 character branch code (e.g. ANA)"),
  city: z.string().trim().min(2, "Enter the branch city"),
  address: z.string().trim().optional(),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || /^[0-9\s-]{8,15}$/.test(value),
      "Enter a valid phone number",
    ),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || z.string().email().safeParse(value).success,
      "Enter a valid email address",
    ),
});

const branchSetupSteps = ["Account", "Agency", "First branch"] as const;

async function resolveStateForCity(city: string): Promise<string | undefined> {
  try {
    const response = await fetch(
      `/api/india-cities?q=${encodeURIComponent(city)}&kind=city`,
    );
    if (!response.ok) return undefined;
    const data = (await response.json()) as {
      locations?: LocationSuggestion[];
    };
    const normalizedCity = city.trim().toLowerCase();
    const match =
      data.locations?.find(
        (item) =>
          item.city.trim().toLowerCase() === normalizedCity && item.state,
      ) ?? data.locations?.find((item) => Boolean(item.state));
    return match?.state || undefined;
  } catch {
    return undefined;
  }
}

export function FirstBranchView({
  agency,
  onBack,
}: {
  agency?: AgencySetupDraft;
  onBack?: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resolvedState, setResolvedState] = useState(agency?.agencyState ?? "");
  const [codeTouched, setCodeTouched] = useState(false);
  const [form, setForm] = useState({
    branchName: "",
    branchCode: "",
    city: agency?.agencyCity ?? "",
    address: agency?.agencyAddress ?? "",
    phone: "",
    email: "",
  });

  const branchNameValid = form.branchName.trim().length >= 2;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedCode = form.branchCode.trim().toUpperCase();
    const parsed = branchSchema.safeParse({
      ...form,
      branchCode: normalizedCode,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const state =
        resolvedState || (await resolveStateForCity(parsed.data.city));
      const agencyState =
        agency?.agencyState ||
        (agency?.agencyCity
          ? await resolveStateForCity(agency.agencyCity)
          : undefined);
      let logoUrl: string | undefined;
      if (agency?.logoFile) {
        try {
          const uploaded = await uploadAgencyAsset({
            kind: "logo",
            mimeType: agency.logoFile.mimeType,
            base64: agency.logoFile.base64,
          });
          logoUrl = uploaded.url;
        } catch {
          // Storage bucket may be unconfigured in local dev; continue setup cleanly.
        }
      }

      const cleanedPhone = parsed.data.phone?.replace(/\s+/g, "");
      await completeOnboarding({
        agencyName: agency?.agencyName || "A-One",
        ...(agency?.gstNumber ? { gstNumber: agency.gstNumber } : {}),
        ...(agency?.agencyCity ? { agencyCity: agency.agencyCity } : {}),
        ...(agencyState ? { agencyState } : {}),
        ...(agency?.agencyAddress
          ? { agencyAddress: agency.agencyAddress }
          : {}),
        ...(logoUrl ? { logoUrl } : {}),
        branchName: parsed.data.branchName,
        branchCode: parsed.data.branchCode,
        city: parsed.data.city,
        ...(state ? { state } : {}),
        ...(parsed.data.address ? { address: parsed.data.address } : {}),
        ...(cleanedPhone ? { phone: `+91${cleanedPhone}` } : {}),
        ...(parsed.data.email
          ? { email: parsed.data.email.toLowerCase() }
          : {}),
      });
      router.replace("/dashboard/home");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to complete branch setup right now.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccountSplitShell formLabelledBy="first-branch-title">
      <AccountSetupStepper currentStep={3} steps={branchSetupSteps} />

      {onBack && (
        <button
          type="button"
          className="account-step-back-link"
          onClick={onBack}
          disabled={loading}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to agency</span>
        </button>
      )}

      <h2 id="first-branch-title" className="account-open-heading">
        Your first branch
      </h2>
      <p className="account-open-subheading">
        Tickets will be issued from here. You can add more branches later.
      </p>

      <form className="account-open-form" onSubmit={handleSubmit} noValidate>
        <div className="account-open-field">
          <label htmlFor="branchName" className="account-open-label">
            Branch name <RequiredMark required />
          </label>
          <div
            className={`account-open-input-box${branchNameValid ? " is-valid" : ""}`}
          >
            <span className="account-open-input-prefix" aria-hidden="true">
              <Building2 size={18} strokeWidth={1.8} />
            </span>
            <input
              id="branchName"
              name="branchName"
              type="text"
              placeholder="Anand HQ"
              className={`account-open-input${branchNameValid ? " account-open-input-with-suffix" : ""}`}
              value={form.branchName}
              onChange={(event) => {
                const nextName = event.target.value;
                const suggested = nextName
                  .trim()
                  .replace(/[^a-zA-Z0-9]/g, "")
                  .slice(0, 3)
                  .toUpperCase();
                setForm((prev) => ({
                  ...prev,
                  branchName: nextName,
                  ...(codeTouched ? {} : { branchCode: suggested }),
                }));
              }}
              disabled={loading}
              required
            />
            {branchNameValid && (
              <span className="account-open-valid-mark" aria-hidden="true">
                <Check size={18} strokeWidth={2.4} />
              </span>
            )}
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="branchCode" className="account-open-label">
            Branch code <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <input
              id="branchCode"
              name="branchCode"
              type="text"
              maxLength={6}
              placeholder="ANA"
              className="account-open-input account-open-input-plain account-open-input-code"
              value={form.branchCode}
              onChange={(event) => {
                setCodeTouched(true);
                setForm((prev) => ({
                  ...prev,
                  branchCode: event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, ""),
                }));
              }}
              disabled={loading}
              required
            />
          </div>
          <p className="account-open-hint">3 letters, shown on PNR</p>
        </div>

        <div className="account-open-field">
          <label htmlFor="branchCity" className="account-open-label">
            City <RequiredMark required />
          </label>
          <div className="account-open-input-box">
            <span className="account-open-input-prefix" aria-hidden="true">
              <MapPin size={18} strokeWidth={1.8} />
            </span>
            <LocationInput
              id="branchCity"
              name="city"
              kind="city"
              placeholder="Anand"
              wrapperClassName="account-open-location-wrap"
              className="account-open-input"
              value={form.city}
              onValueChange={(city) => {
                setForm((prev) => ({ ...prev, city }));
                setResolvedState("");
              }}
              onLocationSelect={(location) => {
                if (location.state) setResolvedState(location.state);
              }}
              disabled={loading}
              required
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="branchAddress" className="account-open-label">
            Full address (optional)
          </label>
          <div className="account-open-textarea-box">
            <textarea
              id="branchAddress"
              name="address"
              rows={3}
              placeholder="Station Road, Anand 388001"
              className="account-open-textarea"
              value={form.address}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, address: event.target.value }))
              }
              disabled={loading}
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="branchPhone" className="account-open-label">
            Phone (optional)
          </label>
          <div className="account-open-input-box">
            <span
              className="account-open-input-prefix account-open-input-prefix-code"
              aria-hidden="true"
            >
              +91
            </span>
            <input
              id="branchPhone"
              name="phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              pattern={form.phone ? "[0-9]{10}" : undefined}
              autoComplete="tel-national"
              placeholder="9825012345"
              className="account-open-input"
              value={form.phone}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  phone: event.target.value.replace(/\D/g, "").slice(0, 10),
                }))
              }
              disabled={loading}
            />
          </div>
        </div>

        <div className="account-open-field">
          <label htmlFor="branchEmail" className="account-open-label">
            Email (optional)
          </label>
          <div className="account-open-input-box">
            <span className="account-open-input-prefix" aria-hidden="true">
              <Mail size={18} strokeWidth={1.8} />
            </span>
            <input
              id="branchEmail"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="anand@aonetourism.in"
              className="account-open-input"
              value={form.email}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, email: event.target.value }))
              }
              disabled={loading}
            />
          </div>
        </div>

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
          <Check size={17} strokeWidth={2.4} aria-hidden="true" />
          <span>{loading ? "Completing setup..." : "Complete setup"}</span>
        </button>
      </form>
    </AccountSplitShell>
  );
}
