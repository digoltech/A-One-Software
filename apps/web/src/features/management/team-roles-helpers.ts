import type { WorkspaceRole } from "../auth/services/api-client";

export type MatrixAction = "view" | "add" | "edit" | "delete";

export type PermissionMatrixRow = {
  id: string;
  label: string;
  actions: Record<MatrixAction, string[]>;
};

export const PERMISSION_MATRIX_ROWS: PermissionMatrixRow[] = [
  {
    id: "bookings",
    label: "Bookings",
    actions: {
      view: ["booking:read"],
      add: ["booking:create"],
      edit: ["finance:payment"],
      delete: ["finance:cancel"],
    },
  },
  {
    id: "tours",
    label: "Tour packages",
    actions: {
      view: ["trip:read", "route:read", "stop:read", "boarding_point:read"],
      add: ["trip:create", "route:create", "stop:create"],
      edit: ["trip:update", "route:update", "stop:update"],
      delete: ["trip:delete", "route:delete", "stop:delete"],
    },
  },
  {
    id: "customers",
    label: "Customers",
    actions: {
      view: ["booking:read"],
      add: ["booking:create"],
      edit: ["route:update"],
      delete: ["route:delete"],
    },
  },
  {
    id: "finance",
    label: "Finance",
    actions: {
      view: ["finance:read"],
      add: ["finance:settlement"],
      edit: ["finance:refund"],
      delete: ["finance:settings"],
    },
  },
  {
    id: "fleet",
    label: "Buses & Drivers",
    actions: {
      view: ["bus:read", "driver:read"],
      add: ["bus:create", "driver:create"],
      edit: ["bus:update", "driver:update"],
      delete: ["bus:delete", "driver:delete"],
    },
  },
  {
    id: "team",
    label: "Team & Settings",
    actions: {
      view: ["agent:read", "branch:read", "agency:read"],
      add: ["agent:create", "branch:create"],
      edit: ["agent:update", "branch:update"],
      delete: ["agent:delete", "branch:delete"],
    },
  },
];

export function isCellGranted(
  grantedCodes: string[] | Set<string>,
  cellCodes: string[],
): boolean {
  const set =
    grantedCodes instanceof Set ? grantedCodes : new Set(grantedCodes);
  return cellCodes.some((code) => set.has(code));
}

export function roleScopeLabel(scope: string): string {
  if (scope === "BRANCH") return "Branch";
  return "Whole agency";
}

export function summarizeRoleCapabilities(role: WorkspaceRole): string[] {
  const set = new Set(role.permissions);
  if (
    role.code === "ADMIN" ||
    role.code === "AGENCY_ADMIN" ||
    (set.has("agent:update") &&
      set.has("finance:settings") &&
      set.has("booking:create"))
  ) {
    return ["Everything"];
  }
  const modules: string[] = [];
  if (set.has("booking:read") || set.has("booking:create"))
    modules.push("Bookings");
  if (set.has("trip:read") || set.has("trip:create"))
    modules.push("Tour packages");
  if (set.has("finance:read") || set.has("finance:payment"))
    modules.push("Finance");
  if (set.has("bus:read") || set.has("driver:read"))
    modules.push("Buses & Drivers");
  if (set.has("agent:read") || set.has("branch:read"))
    modules.push("Team & Settings");
  return modules.length ? modules : ["View only"];
}

export function getInitials(firstName?: string, lastName?: string): string {
  const a = firstName?.trim()[0] ?? "";
  const b = lastName?.trim()[0] ?? "";
  return `${a}${b}`.toUpperCase() || "?";
}

export function splitMemberFullName(rawName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export function stripTeamIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  return phone.trim().replace(/^\+?91[\s-]*/, "");
}

export function formatTeamPhoneDisplay(phone?: string | null): string {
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

export function formatTeamPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10)
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return trimmed;
}

export function formatCompactTeamRupees(
  amount: number | string | null | undefined,
  locale: string = "en",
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
