import { getBrowserLocale } from "./errors";
import { useLocale } from "./LocaleProvider";

export function getFormattingLocale() {
  return `${getBrowserLocale()}-IN-u-nu-latn`;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();
function decimalFormatter(locale: string, fractionDigits: number) {
  const key = `${locale}:${fractionDigits}`;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    if (numberFormatters.size >= 30) numberFormatters.clear();
    numberFormatters.set(key, formatter);
  }
  return formatter;
}
export function formatDecimal(value: number, fractionDigits = 2) {
  return decimalFormatter(getFormattingLocale(), fractionDigits).format(value);
}

export function useFormattingLocale() {
  return `${useLocale()}-IN-u-nu-latn`;
}

export function useFormatDecimal() {
  const locale = useFormattingLocale();
  return (value: number, fractionDigits = 2) =>
    decimalFormatter(locale, fractionDigits).format(value);
}

/** Formats how long an oldest pending item has been due (e.g. "1 month", "1 yr"). */
export function formatPendingDuration(
  sinceIso?: string | null,
): string | undefined {
  if (!sinceIso) return undefined;
  const sinceMs = new Date(sinceIso).getTime();
  if (Number.isNaN(sinceMs)) return undefined;
  const days = Math.floor(Math.max(0, Date.now() - sinceMs) / 86400000);
  if (days >= 365) {
    const yrs = Math.floor(days / 365);
    return yrs === 1 ? "1 yr" : `${yrs} yrs`;
  }
  if (days >= 30) {
    const months = Math.floor(days / 30);
    return months === 1 ? "1 month" : `${months} months`;
  }
  if (days >= 1) {
    return days === 1 ? "1 day" : `${days} days`;
  }
  return "Today";
}
