"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  sanitizeEmailInput,
  sanitizeGstInput,
  sanitizePhoneInput,
} from "@traos/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Info, Mail, MapPin } from "lucide-react";
import {
  addCustomer,
  getCustomer,
  getCustomers,
  getTrips,
  updateCustomer,
  type CustomerRecord,
  type Trip,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { QuickTripCreateModal } from "../transport/QuickTripCreateModal";
import {
  formatPhoneForSubmit,
  fullNameOf,
  splitFullName,
  stripIndiaPrefix,
} from "./customer-formatters";
import "../../styles/customers-hub.css";
import { RequiredMark } from "../../ui/RequiredMark";
import { CustomSelect } from "../../ui/CustomSelect";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";

export const leadSources = [
  { value: "WEBSITE", label: "Website" },
  { value: "REFERRAL", label: "Referral" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "PHONE", label: "Phone enquiry" },
  { value: "SOCIAL_MEDIA", label: "Social media" },
  { value: "OTHER", label: "Other" },
];

export function CustomerForm({ customerId }: { customerId?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const t = useTranslations();
  const { user } = useAuth();
  const savedRef = useRef(false);
  const initialDraft =
    !customerId && draftId
      ? getEntityDraft<{
          customerType?: "INDIVIDUAL" | "COMPANY";
          name?: string;
          phone?: string;
          email?: string;
          city?: string;
          gstNumber?: string;
          leadSource?: string;
          tripId?: string;
        }>("customers", draftId)?.data
      : undefined;

  const [customerType, setCustomerType] = useState<"INDIVIDUAL" | "COMPANY">(
    initialDraft?.customerType ?? "INDIVIDUAL",
  );
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [phone, setPhone] = useState(initialDraft?.phone ?? "");
  const [email, setEmail] = useState(initialDraft?.email ?? "");
  const [city, setCity] = useState(initialDraft?.city ?? "");
  const [gstNumber, setGstNumber] = useState(initialDraft?.gstNumber ?? "");
  const [leadSource, setLeadSource] = useState(
    initialDraft?.leadSource ?? "REFERRAL",
  );
  const [tripId, setTripId] = useState(initialDraft?.tripId ?? "");

  const [existingNotes, setExistingNotes] = useState("");
  const [existingLeadDetails, setExistingLeadDetails] = useState("");
  const [identityLocked, setIdentityLocked] = useState(false);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripLoading, setTripLoading] = useState(false);
  const [quickTripOpen, setQuickTripOpen] = useState(false);

  const [matchedCustomer, setMatchedCustomer] = useState<CustomerRecord | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  useAutoSaveEntityDraft({
    resource: "customers",
    draftId,
    enabled: !customerId,
    savedRef,
    getDraft: () => {
      if (
        !name.trim() &&
        !phone.trim() &&
        !email.trim() &&
        !city.trim() &&
        !gstNumber.trim()
      ) {
        return null;
      }
      return {
        title: name.trim() || phone.trim() || "Untitled customer",
        subtitle: phone.trim() || email.trim() || undefined,
        data: {
          customerType,
          name,
          phone,
          email,
          city,
          gstNumber,
          leadSource,
          tripId,
        },
      };
    },
  });
  const [error, setError] = useState("");

  const canLinkTrip = Boolean(user?.permissions.includes("trip:read"));
  const canCreateTrip = Boolean(
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:create"),
  );

  useEffect(() => {
    if (!customerId) return;
    let active = true;
    void getCustomer(customerId)
      .then((customer) => {
        if (!active) return;
        setCustomerType(customer.customerType ?? "INDIVIDUAL");
        setName(fullNameOf(customer));
        setPhone(stripIndiaPrefix(customer.phone));
        setEmail(customer.email ?? "");
        setCity(customer.address ?? customer.city ?? "");
        setGstNumber(customer.gstNumber ?? "");
        setLeadSource(
          !customer.leadSource || customer.leadSource === "BOOKING"
            ? "OTHER"
            : customer.leadSource,
        );
        setTripId(customer.trip?.id ?? "");
        setExistingNotes(customer.notes ?? "");
        setExistingLeadDetails(customer.leadDetails ?? "");
        setIdentityLocked(customer.bookings > 0);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load customer",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  useEffect(() => {
    if (!canLinkTrip) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setTripLoading(true);
      void getTrips({ limit: "50", visibility: "active" })
        .then((res) => {
          if (!active) return;
          const rows = Array.isArray(res)
            ? res
            : Array.isArray(res?.data)
              ? res.data
              : [];
          setTrips(
            rows.filter(
              (trip) =>
                trip.status !== "CANCELLED" && trip.status !== "COMPLETED",
            ),
          );
        })
        .catch(() => {
          if (active) setTrips([]);
        })
        .finally(() => {
          if (active) setTripLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [canLinkTrip]);

  useEffect(() => {
    if (customerId) return;
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      const clearTimer = window.setTimeout(() => setMatchedCustomer(null), 0);
      return () => window.clearTimeout(clearTimer);
    }
    const last10 = digits.slice(-10);
    let active = true;
    const timer = window.setTimeout(() => {
      void getCustomers({ search: last10, limit: 5 })
        .then((res) => {
          if (!active) return;
          const exact = res.data.find(
            (item) => item.phone.replace(/\D/g, "").slice(-10) === last10,
          );
          setMatchedCustomer(exact ?? null);
        })
        .catch(() => {
          if (active) setMatchedCustomer(null);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customerId, phone]);

  const nameValid = name.trim().length >= 2;
  const backHref = customerId
    ? `/dashboard/customers/${encodeURIComponent(customerId)}`
    : "/dashboard/customers";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("Enter customer name."));
      return;
    }
    const normalizedPhone = formatPhoneForSubmit(phone);
    if (
      !/^[+0-9() .-]{7,25}$/.test(normalizedPhone) ||
      normalizedPhone.replace(/\D/g, "").length < 7
    ) {
      setError(t("Enter a valid phone number with at least 7 digits."));
      return;
    }

    const nameParts =
      customerType === "COMPANY" && name.trim().length <= 80
        ? { firstName: name.trim(), lastName: "" }
        : splitFullName(name);

    setBusy(true);
    setError("");
    try {
      const payload = {
        ...(!identityLocked ? nameParts : {}),
        ...(!identityLocked ? { phone: normalizedPhone } : {}),
        email: email.trim(),
        address: city.trim(),
        customerType,
        gstNumber: gstNumber.trim().toUpperCase(),
        leadSource: leadSource || "OTHER",
        leadDetails: existingLeadDetails,
        notes: existingNotes,
        ...(tripId ? { tripId } : customerId ? { tripId: "" } : {}),
      };

      const result = customerId
        ? await updateCustomer(customerId, payload)
        : await addCustomer({
            firstName: nameParts.firstName,
            lastName: nameParts.lastName,
            phone: normalizedPhone,
            email: email.trim(),
            address: city.trim(),
            customerType,
            gstNumber: gstNumber.trim().toUpperCase(),
            leadSource: leadSource || "OTHER",
            ...(tripId ? { tripId } : {}),
          });

      savedRef.current = true;
      deleteEntityDraft("customers", draftId);
      router.push(
        `/dashboard/customers/${encodeURIComponent(result.id)}?created=1`,
      );
      router.refresh();
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Unable to save customer";
      if (!customerId && message.toLowerCase().includes("already exists")) {
        const last10 = normalizedPhone.replace(/\D/g, "").slice(-10);
        const existing =
          matchedCustomer ??
          (await getCustomers({ search: last10, limit: 5 })
            .then((res) =>
              res.data.find(
                (item) => item.phone.replace(/\D/g, "").slice(-10) === last10,
              ),
            )
            .catch(() => null));
        if (existing) {
          router.push(
            `/dashboard/customers/${encodeURIComponent(existing.id)}`,
          );
          return;
        }
      }
      setError(message);
      setBusy(false);
    }
  }

  return (
    <div className="customer-editor-shell">
      <div className="customer-back-header">
        <div className="customer-back-left">
          <Link
            href={backHref}
            className="customer-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="customer-back-titles">
            <h1>{customerId ? t("Edit customer") : t("New customer")}</h1>
            <p>{t("Only name and phone required")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="customer-editor-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="customer-type-group">
          <span className="customer-field-caption">{t("Type")}</span>
          <div
            className="customer-type-pills"
            role="radiogroup"
            aria-label={t("Type")}
          >
            <button
              type="button"
              role="radio"
              aria-checked={customerType === "INDIVIDUAL"}
              className={`customer-type-pill ${customerType === "INDIVIDUAL" ? "is-active" : ""}`}
              onClick={() => setCustomerType("INDIVIDUAL")}
            >
              {t("Individual")}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={customerType === "COMPANY"}
              className={`customer-type-pill ${customerType === "COMPANY" ? "is-active" : ""}`}
              onClick={() => setCustomerType("COMPANY")}
            >
              {t("Company / Group")}
            </button>
          </div>
        </div>

        <div className="customer-editor-grid">
          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("Name")}
              <RequiredMark required />
            </span>
            <div
              className={`customer-input-shell ${nameValid ? "is-valid" : ""} ${identityLocked ? "is-disabled" : ""}`}
            >
              <input
                type="text"
                value={name}
                disabled={identityLocked}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={160}
                autoComplete="name"
                placeholder={
                  customerType === "COMPANY" ? "Patel Tours" : "Meera Shah"
                }
              />
              {nameValid && (
                <Check
                  size={16}
                  className="customer-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
            {identityLocked && (
              <span className="customer-field-hint">
                {t("Name and phone cannot change after bookings exist")}
              </span>
            )}
          </label>

          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("Phone")}
              <RequiredMark required />
            </span>
            <div
              className={`customer-input-shell ${identityLocked ? "is-disabled" : ""}`}
            >
              <span className="customer-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                disabled={identityLocked}
                onChange={(event) =>
                  setPhone(sanitizePhoneInput(event.target.value, 10))
                }
                required
                maxLength={10}
                pattern="[0-9]{10}"
                autoComplete="tel-national"
                placeholder="9898022610"
              />
            </div>
          </label>

          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("Email (optional)")}
            </span>
            <div className="customer-input-shell">
              <Mail
                size={16}
                className="customer-input-icon"
                aria-hidden="true"
              />
              <input
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(sanitizeEmailInput(event.target.value))
                }
                autoComplete="email"
                placeholder="meera@gmail.com"
              />
            </div>
          </label>

          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("City")} ({t("optional")})
            </span>
            <div className="customer-input-shell">
              <MapPin
                size={16}
                className="customer-input-icon"
                aria-hidden="true"
              />
              <input
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                maxLength={500}
                autoComplete="address-level2"
                placeholder="Anand"
              />
            </div>
          </label>

          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("GST (if company)")}
            </span>
            <div className="customer-input-shell">
              <input
                type="text"
                value={gstNumber}
                onChange={(event) =>
                  setGstNumber(sanitizeGstInput(event.target.value))
                }
                maxLength={30}
                placeholder="24ABCDE1234F1Z5"
              />
            </div>
            <span className="customer-field-hint">{t("optional")}</span>
          </label>

          <label className="customer-editor-field">
            <span className="customer-field-caption">
              {t("How did they find us?")}
            </span>
            <CustomSelect
              className="customer-editor-select"
              value={leadSource}
              onChange={(event) => setLeadSource(event.target.value)}
              required
            >
              <option value="">{t("Select a source")}</option>
              {leadSources.map((source) => (
                <option key={source.value} value={source.value}>
                  {t(source.label)}
                </option>
              ))}
            </CustomSelect>
          </label>

          {canLinkTrip && (
            <label className="customer-editor-field is-full">
              <span className="customer-field-caption">
                {t("Interested tour package (optional)")}
              </span>
              <CustomSelect
                className="customer-editor-select"
                value={tripId}
                disabled={tripLoading}
                onChange={(event) => {
                  if (event.target.value === "__add_tour__") {
                    setQuickTripOpen(true);
                    return;
                  }
                  setTripId(event.target.value);
                }}
              >
                <option value="">
                  {tripLoading ? t("Loading…") : t("None selected")}
                </option>
                {trips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.route?.source ?? ""} → {trip.route?.destination ?? ""}{" "}
                    · {trip.tripCode} (
                    {String(trip.travelDate ?? "").slice(0, 10)})
                  </option>
                ))}
                {canCreateTrip && (
                  <option value="__add_tour__">
                    + {t("Add tour package")}
                  </option>
                )}
              </CustomSelect>
            </label>
          )}
        </div>

        <div className="customer-duplicate-banner" role="status">
          <div className="customer-duplicate-left">
            <Info size={16} aria-hidden="true" />
            <span>
              {t(
                "Same phone number already exists? Existing customer will open",
              )}
            </span>
          </div>
          {matchedCustomer && (
            <Link
              href={`/dashboard/customers/${encodeURIComponent(matchedCustomer.id)}`}
              className="customer-duplicate-link"
            >
              {t("Open existing")}: {fullNameOf(matchedCustomer)} →
            </Link>
          )}
        </div>

        <div className="customer-editor-actions">
          <button
            type="submit"
            className="customers-primary-btn"
            disabled={busy}
          >
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save")}</span>
          </button>
          <Link href={backHref} className="customer-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>

      {quickTripOpen && (
        <QuickTripCreateModal
          onClose={() => setQuickTripOpen(false)}
          onCreated={(createdTrip) => {
            setTrips((current) => [createdTrip, ...current]);
            setTripId(createdTrip.id);
            setQuickTripOpen(false);
          }}
        />
      )}
    </div>
  );
}
