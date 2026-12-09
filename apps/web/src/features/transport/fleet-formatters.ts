import type { Bus, Driver } from "../auth/services/api-client";

export type BusTypePreset =
  "VOLVO" | "SLEEPER" | "MINI" | "SEATER" | "SEATER_SLEEPER";

export const BUS_TYPE_PRESETS: {
  value: BusTypePreset;
  label: string;
  busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
  modelLabel: string;
}[] = [
  {
    value: "VOLVO",
    label: "Volvo",
    busType: "SEATER_SLEEPER",
    modelLabel: "Volvo",
  },
  {
    value: "SLEEPER",
    label: "Sleeper",
    busType: "SLEEPER",
    modelLabel: "Sleeper",
  },
  {
    value: "MINI",
    label: "Mini",
    busType: "SEATER",
    modelLabel: "Mini",
  },
  {
    value: "SEATER",
    label: "Seater",
    busType: "SEATER",
    modelLabel: "Seater",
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
  const modelLower = (bus.model ?? "").trim().toLowerCase();
  if (modelLower.includes("volvo")) return "VOLVO";
  if (modelLower.includes("mini")) return "MINI";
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
  const model = bus.model?.trim();
  if (model) return model;
  if (bus.busType === "SLEEPER") return "Sleeper";
  if (bus.busType === "SEATER_SLEEPER") return "Volvo";
  return "Seater";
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
  const cleaned = (notes ?? "")
    .replace(/\[INS:\d{4}-\d{2}-\d{2}\]/gi, "")
    .replace(/\[PERMIT:\d{4}-\d{2}-\d{2}\]/gi, "")
    .trim();
  const tags: string[] = [];
  if (insuranceExpiry.trim()) tags.push(`[INS:${insuranceExpiry.trim()}]`);
  if (permitExpiry.trim()) tags.push(`[PERMIT:${permitExpiry.trim()}]`);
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
  return phone.trim().replace(/^\+?91[\s-]*/, "");
}

export function formatFleetPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10)
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return trimmed;
}
