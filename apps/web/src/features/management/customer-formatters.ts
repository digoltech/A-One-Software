import type { CustomerRecord } from "../auth/services/api-client";
import type { Locale } from "../../i18n/dictionaries";

export function fullNameOf(
  customer: Pick<CustomerRecord, "firstName" | "lastName">,
): string {
  return `${customer.firstName} ${customer.lastName}`.trim();
}

export function splitFullName(rawName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function getCityLabel(
  customer: Pick<CustomerRecord, "city" | "address" | "branchName">,
): string {
  const value =
    customer.city?.trim() ||
    customer.address?.trim() ||
    customer.branchName?.trim() ||
    "";
  return value || "—";
}

export function formatPhoneDisplay(phone?: string | null): string {
  if (!phone) return "—";
  const cleaned = phone.trim();
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    const local = digits.slice(2);
    return `${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return cleaned;
}

export function stripIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone
    .trim()
    .replace(/^\+?91[\s-]*/, "")
    .replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function formatPhoneForSubmit(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed.replace(/\s+/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits || trimmed;
}

export function toWhatsAppDigits(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function formatCompactRupees(
  amount: number | string | null | undefined,
  locale: Locale = "en",
): string {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value) || value === 0) return "₹0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 10_000_000) {
    const num = (abs / 10_000_000).toFixed(2).replace(/\.?0+$/, "");
    const unit = locale === "hi" ? " करोड़" : locale === "gu" ? " કરોડ" : " Cr";
    return `${sign}₹${num}${unit}`;
  }
  if (abs >= 100_000) {
    const num = (abs / 100_000).toFixed(2).replace(/\.?0+$/, "");
    const unit = locale === "hi" ? " लाख" : locale === "gu" ? " લાખ" : "L";
    return `${sign}₹${num}${unit}`;
  }
  return `${sign}₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(abs))}`;
}

export function formatExactRupees(
  amount: number | string | null | undefined,
): string {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value)) return "₹0";
  return `₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(value))}`;
}
