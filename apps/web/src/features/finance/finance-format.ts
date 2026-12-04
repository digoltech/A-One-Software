import { formatDecimal } from "../../i18n/format-client";

export function formatInr(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  const rounded = Math.round(num * 100) / 100;
  return `₹${formatDecimal(rounded)}`;
}

export function formatInrCompact(
  value: number | string | null | undefined,
  locale = "en-IN",
): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  const abs = Math.abs(num);
  if (abs >= 100000) {
    const lakhs = Math.round((abs / 100000) * 100) / 100;
    const isHindi = locale.startsWith("hi");
    const suffix = isHindi ? "लाख" : "L";
    return `${num < 0 ? "-" : ""}₹${lakhs.toLocaleString(locale, { maximumFractionDigits: 2 })} ${suffix}`;
  }
  return formatInr(num);
}

export function formatShortDate(
  value: string | Date | null | undefined,
  locale = "en-IN",
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(locale || "en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function formatLongDate(
  value: string | Date | null | undefined,
  locale = "en-IN",
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(locale || "en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatMonthYear(
  value: string | Date | null | undefined,
  locale = "en-IN",
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(locale || "en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function formatPaymentMethodLabel(
  method: string | null | undefined,
): string {
  switch ((method ?? "").toUpperCase()) {
    case "CASH":
      return "Cash";
    case "UPI":
      return "UPI";
    case "CARD":
      return "Card";
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "OTHER":
      return "Other";
    default:
      return method ? method.replaceAll("_", " ") : "—";
  }
}

export function todayIso(daysOffset = 0): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type SortDirection = "asc" | "desc";

export function nextSortState<K extends string>(
  currentKey: K | null,
  currentDir: SortDirection,
  clickedKey: K,
): { key: K | null; dir: SortDirection } {
  if (currentKey === clickedKey) {
    if (currentDir === "asc") return { key: clickedKey, dir: "desc" };
    return { key: null, dir: "asc" };
  }
  return { key: clickedKey, dir: "asc" };
}

export function monthBounds(monthsBack = 0): {
  id: string;
  label: string;
  from: string;
  to: string;
} {
  const ref = new Date();
  ref.setDate(1);
  ref.setMonth(ref.getMonth() - monthsBack);
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const mm = String(m + 1).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  return {
    id: `${y}-${mm}`,
    label: ref.toLocaleDateString("en-IN", { month: "long" }),
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${dd}`,
  };
}
