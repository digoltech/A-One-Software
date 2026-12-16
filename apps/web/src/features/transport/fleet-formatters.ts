import type { Bus, Driver } from "../auth/services/api-client";

export type BusTypePreset = "SEATER" | "SLEEPER" | "SEATER_SLEEPER";

export const BUS_TYPE_PRESETS: {
  value: BusTypePreset;
  label: string;
  busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
  modelLabel: string;
}[] = [
  {
    value: "SEATER",
    label: "Seater",
    busType: "SEATER",
    modelLabel: "Seater",
  },
  {
    value: "SLEEPER",
    label: "Sleeper",
    busType: "SLEEPER",
    modelLabel: "Sleeper",
  },
  {
    value: "SEATER_SLEEPER",
    label: "Seater / Sleeper",
    busType: "SEATER_SLEEPER",
    modelLabel: "Seater / Sleeper",
  },
];

export function busPresetFromRecord(
  bus: Pick<Bus, "busType" | "model">,
): BusTypePreset {
  if (bus.busType === "SLEEPER") return "SLEEPER";
  if (bus.busType === "SEATER_SLEEPER") return "SEATER_SLEEPER";
  return "SEATER";
}

export function payloadFromBusPreset(preset: BusTypePreset) {
  return (
    BUS_TYPE_PRESETS.find((item) => item.value === preset) ??
    BUS_TYPE_PRESETS[0]
  );
}

export function busTypeLabel(bus: Pick<Bus, "busType" | "model">): string {
  if (bus.busType === "SLEEPER") return "Sleeper";
  if (bus.busType === "SEATER_SLEEPER") return "Seater / Sleeper";
  return "Seater";
}

export type BusSeatPattern = "2+2" | "2+1" | "1+1" | "3+2";
export type BusSeatRule = "ALL" | "FEMALE" | "SENIOR" | "DISABLED";
export type BusSeatConfig = {
  pattern: BusSeatPattern;
  seatRules: Record<string, BusSeatRule>;
};

const VALID_PATTERNS: BusSeatPattern[] = ["2+2", "2+1", "1+1", "3+2"];

export function parseBusSeatConfig(description?: string | null): {
  cleanNotes: string;
  seatConfig: BusSeatConfig;
} {
  const raw = description ?? "";
  const match = raw.match(/\[SEATCFG:(\{[\s\S]*?\})\]/i);
  const cleanNotes = raw.replace(/\[SEATCFG:\{[\s\S]*?\}\]/gi, "").trim();
  const fallback: BusSeatConfig = { pattern: "2+2", seatRules: {} };
  if (!match?.[1]) return { cleanNotes, seatConfig: fallback };
  try {
    const parsed = JSON.parse(match[1]) as {
      pattern?: string;
      femaleSeats?: string[];
      seniorSeats?: string[];
      disabledSeats?: string[];
    };
    const pattern = VALID_PATTERNS.includes(parsed.pattern as BusSeatPattern)
      ? (parsed.pattern as BusSeatPattern)
      : "2+2";
    const seatRules: Record<string, BusSeatRule> = {};
    for (const code of parsed.femaleSeats ?? []) seatRules[code] = "FEMALE";
    for (const code of parsed.seniorSeats ?? []) seatRules[code] = "SENIOR";
    for (const code of parsed.disabledSeats ?? []) seatRules[code] = "DISABLED";
    return { cleanNotes, seatConfig: { pattern, seatRules } };
  } catch {
    return { cleanNotes, seatConfig: fallback };
  }
}

export function packBusSeatConfig(
  notes: string,
  seatConfig: BusSeatConfig,
): string {
  const cleaned = (notes ?? "")
    .replace(/\[SEATCFG:\{[\s\S]*?\}\]/gi, "")
    .trim();
  const femaleSeats = Object.entries(seatConfig.seatRules)
    .filter(([, rule]) => rule === "FEMALE")
    .map(([code]) => code);
  const seniorSeats = Object.entries(seatConfig.seatRules)
    .filter(([, rule]) => rule === "SENIOR")
    .map(([code]) => code);
  const disabledSeats = Object.entries(seatConfig.seatRules)
    .filter(([, rule]) => rule === "DISABLED")
    .map(([code]) => code);
  const hasCustom =
    seatConfig.pattern !== "2+2" ||
    femaleSeats.length > 0 ||
    seniorSeats.length > 0 ||
    disabledSeats.length > 0;
  if (!hasCustom) return cleaned.slice(0, 2000);
  const payload: Record<string, unknown> = { pattern: seatConfig.pattern };
  if (femaleSeats.length) payload.femaleSeats = femaleSeats;
  if (seniorSeats.length) payload.seniorSeats = seniorSeats;
  if (disabledSeats.length) payload.disabledSeats = disabledSeats;
  const tag = `[SEATCFG:${JSON.stringify(payload)}]`;
  return (cleaned ? `${cleaned} ${tag}` : tag).slice(0, 2000);
}

export function parseBusComplianceDates(description?: string | null): {
  insuranceExpiry: string;
  permitExpiry: string;
  notes: string;
} {
  const raw = description ?? "";
  const insMatch = raw.match(/\[INS:(\d{4}-\d{2}-\d{2})\]/i);
  const permitMatch = raw.match(/\[PERMIT:(\d{4}-\d{2}-\d{2})\]/i);
  const notes = raw
    .replace(/\[INS:\d{4}-\d{2}-\d{2}\]/gi, "")
    .replace(/\[PERMIT:\d{4}-\d{2}-\d{2}\]/gi, "")
    .replace(/\[SEATCFG:\{[\s\S]*?\}\]/gi, "")
    .trim();
  return {
    insuranceExpiry: insMatch?.[1] ?? "",
    permitExpiry: permitMatch?.[1] ?? "",
    notes,
  };
}

export function packBusComplianceDates(
  notes: string,
  insuranceExpiry: string,
  permitExpiry: string,
): string {
  const seatCfgMatch = (notes ?? "").match(/\[SEATCFG:\{[\s\S]*?\}\]/i);
  const cleaned = (notes ?? "")
    .replace(/\[INS:\d{4}-\d{2}-\d{2}\]/gi, "")
    .replace(/\[PERMIT:\d{4}-\d{2}-\d{2}\]/gi, "")
    .replace(/\[SEATCFG:\{[\s\S]*?\}\]/gi, "")
    .trim();
  const tags: string[] = [];
  if (insuranceExpiry.trim()) tags.push(`[INS:${insuranceExpiry.trim()}]`);
  if (permitExpiry.trim()) tags.push(`[PERMIT:${permitExpiry.trim()}]`);
  if (seatCfgMatch?.[0]) tags.push(seatCfgMatch[0]);
  if (cleaned) tags.push(cleaned);
  return tags.join(" ").slice(0, 2000);
}

export function driverFullName(
  driver: Pick<Driver, "firstName" | "lastName">,
): string {
  return `${driver.firstName} ${driver.lastName}`.trim();
}

export function splitDriverName(raw: string): {
  firstName: string;
  lastName: string;
} {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function isDriverLicenseExpiring(
  licenseExpiryDate?: string | null,
  withinDays = 90,
): boolean {
  if (!licenseExpiryDate) return false;
  const expiry = new Date(licenseExpiryDate);
  if (Number.isNaN(expiry.getTime())) return false;
  const diffDays = (expiry.getTime() - Date.now()) / 86_400_000;
  return diffDays <= withinDays;
}

export function driverLicenseYear(
  licenseExpiryDate?: string | null,
): number | null {
  if (!licenseExpiryDate) return null;
  const d = new Date(licenseExpiryDate);
  return Number.isNaN(d.getTime()) ? null : d.getFullYear();
}

export function formatFleetPhone(phone?: string | null): string {
  if (!phone) return "—";
  const cleaned = phone.trim();
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith("91")) {
    const local = digits.slice(2);
    return `${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return cleaned;
}

export function stripFleetIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone
    .trim()
    .replace(/^\+?91[\s-]*/, "")
    .replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function formatFleetPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed.replace(/\s+/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits || trimmed;
}
