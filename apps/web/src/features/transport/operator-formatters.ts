import type { Operator } from "../auth/services/api-client";

export type OperatorMeta = {
  commissionPct: string;
  paused: boolean;
  cleanNotes: string;
};

export function parseOperatorMeta(notes?: string | null): OperatorMeta {
  const raw = notes ?? "";
  const commMatch = raw.match(/\[COMM:(\d+(?:\.\d+)?)\]/i);
  const paused = /\[STATUS:PAUSED\]/i.test(raw);
  const cleanNotes = raw
    .replace(/\[COMM:[^\]]+\]/gi, "")
    .replace(/\[STATUS:[^\]]+\]/gi, "")
    .trim();
  return {
    commissionPct: commMatch?.[1] ?? "",
    paused,
    cleanNotes,
  };
}

export function packOperatorMeta(meta: Partial<OperatorMeta>): string {
  const cleaned = (meta.cleanNotes ?? "")
    .replace(/\[COMM:[^\]]+\]/gi, "")
    .replace(/\[STATUS:[^\]]+\]/gi, "")
    .trim();
  const tags: string[] = [];
  if (meta.commissionPct?.trim())
    tags.push(`[COMM:${meta.commissionPct.trim()}]`);
  if (meta.paused) tags.push("[STATUS:PAUSED]");
  if (cleaned) tags.push(cleaned);
  return tags.join(" ").slice(0, 1000);
}

export function operatorIsPaused(
  operator: Pick<Operator, "notes" | "_count" | "activeVehicles">,
): boolean {
  const meta = parseOperatorMeta(operator.notes);
  if (meta.paused) return true;
  const totalBuses = operator._count?.buses ?? 0;
  return totalBuses > 0 && (operator.activeVehicles ?? 0) === 0;
}

export function formatOperatorPhone(phone?: string | null): string {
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

export function stripOperatorIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone
    .trim()
    .replace(/^\+?91[\s-]*/, "")
    .replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function formatOperatorPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed.replace(/\s+/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits || trimmed;
}
