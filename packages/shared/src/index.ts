export type ApiHealthResponse = {
  success: boolean;
  message: string;
};

export type NavigationItem = {
  label: string;
  path: string;
  icon: string;
};

export type FinanceMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
export type SettlementParty = "AGENT" | "OPERATOR";
export type NotificationPreferences = {
  inApp: boolean;
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  browser?: boolean;
  categories?: Partial<
    Record<NotificationCategory, { email: boolean; browser: boolean }>
  >;
};
export const notificationCategories = [
  "bookings",
  "cancellationRequests",
  "cancellationResults",
  "tourPackages",
  "team",
  "trial",
  "subscriptionChanges",
  "payments",
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export const notificationCategoryLabels: Record<NotificationCategory, string> =
  {
    bookings: "Booking confirmations",
    cancellationRequests: "Cancellation requests requiring review",
    cancellationResults: "Cancellation approvals and rejections",
    tourPackages: "Tour packages",
    team: "Team",
    trial: "Trial start and ending reminders",
    subscriptionChanges: "Scheduled subscription changes",
    payments: "Payments and billing status",
  };
export type AgencyBranding = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  brandColor: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  gstNumber: string | null;
  websiteUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  xUrl: string | null;
  linkedinUrl: string | null;
  currency: string;
  defaultFare: number | string;
};
export type SubscriptionContract = {
  billingProvider?: string;
  id: string;
  agencyId: string;
  planName: string;
  requestedPlanName: string | null;
  requestedPrice: number | string | null;
  status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  price: number | string;
  currency: string;
  trialEndsAt: string | null;
  periodEndsAt: string | null;
};
export type FinanceSettingsContract = {
  agencyId?: string;
  gstRate: number | string;
  gstAfterDiscount: boolean;
  commissionType: "FIXED" | "PERCENTAGE";
  commissionValue: number | string;
  tiers: {
    hoursBeforeDeparture: number | string;
    feePercent: number | string;
  }[];
};
export type FinanceReportFilters = {
  from?: string;
  to?: string;
  agencyId?: string;
  branchId?: string;
  agentId?: string;
  tripId?: string;
};
export type FinanceReportResponse = {
  meta: { page: number; limit: number; total: number; totalPages: number };
  branches: {
    branchId: string;
    count: number;
    cancellations: number;
    value: number;
    refunds: number;
  }[];
  dailySales: { day: string; count: number; value: number }[];
  totals: {
    bookings: number;
    revenue: number | string;
    refunds: number | string;
    cancellations: number;
    commission: number;
    occupancyPercent: number;
  };
  bookings: {
    id: string;
    pnr: string;
    branchId: string;
    status: string;
    totalAmount: number | string;
    taxAmount: number | string;
    commissionAmount: number | string;
    createdAt: string;
    cancellation: {
      eligibleRefund: number | string;
      feeAmount: number | string;
    } | null;
    refunds: { amount: number | string }[];
  }[];
};

export const signupPlanOffers = [
  {
    slug: "plus",
    name: "Plus",
    monthlyPaise: 99_900,
    yearlyPaise: 999_000,
    features: [
      "Routes, buses, trips and seat layouts",
      "Bookings, passenger records and ticket lookup",
      "Branches, staff roles and access controls",
      "Collections, cancellations and finance reports",
    ],
  },
  {
    slug: "pro",
    name: "Pro",
    monthlyPaise: 199_900,
    yearlyPaise: 1_999_000,
    features: [
      "Everything in Plus",
      "AI integration for operational insights",
      "Advanced finance and performance reporting",
      "Priority onboarding and support",
    ],
  },
] as const;

const BUS_NUMBER_REGEX =
  /^(?:[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}|[0-9]{2}BH[0-9]{4}[A-Z]{1,2})$/;
const LICENSE_NUMBER_REGEX = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{9,13}$/;

export function normalizeRegistrationCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
}

export function isValidBusNumber(value: string): boolean {
  return BUS_NUMBER_REGEX.test(normalizeRegistrationCode(value));
}

export function isValidLicenseNumber(value: string): boolean {
  return LICENSE_NUMBER_REGEX.test(normalizeRegistrationCode(value));
}

export function sanitizeBusNumberInput(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!chars) return "";
  // BH series: DD BH DDDD AA
  if (/[0-9]/.test(chars[0])) {
    let out = "";
    for (const ch of chars) {
      const len = out.length;
      if (len < 2) {
        if (/[0-9]/.test(ch)) out += ch;
      } else if (len === 2) {
        if (ch === "B") out += ch;
      } else if (len === 3) {
        if (ch === "H") out += ch;
      } else if (len < 8) {
        if (/[0-9]/.test(ch)) out += ch;
      } else if (len < 10) {
        if (/[A-Z]/.test(ch)) out += ch;
      } else break;
    }
    return out;
  }
  // Standard RC: AA D(D) A{0,3} DDDD
  let out = "";
  let stage: "state" | "rto" | "series" | "num" = "state";
  let rtoCount = 0;
  let seriesCount = 0;
  let numCount = 0;
  for (const ch of chars) {
    if (stage === "state") {
      if (/[A-Z]/.test(ch)) {
        out += ch;
        if (out.length === 2) stage = "rto";
      }
    } else if (stage === "rto") {
      if (/[0-9]/.test(ch)) {
        out += ch;
        rtoCount += 1;
        if (rtoCount === 2) stage = "series";
      } else if (rtoCount >= 1 && /[A-Z]/.test(ch)) {
        out += ch;
        seriesCount = 1;
        stage = "series";
      }
    } else if (stage === "series") {
      if (/[A-Z]/.test(ch) && seriesCount < 3) {
        out += ch;
        seriesCount += 1;
      } else if (/[0-9]/.test(ch)) {
        out += ch;
        numCount = 1;
        stage = "num";
      }
    } else if (stage === "num") {
      if (/[0-9]/.test(ch) && numCount < 4) {
        out += ch;
        numCount += 1;
      }
    }
  }
  return out;
}

export function sanitizeLicenseNumberInput(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let out = "";
  for (const ch of chars) {
    const len = out.length;
    if (len < 2) {
      if (/[A-Z]/.test(ch)) out += ch;
    } else if (len < 4) {
      if (/[0-9]/.test(ch)) out += ch;
    } else if (len < 17) {
      out += ch;
    } else break;
  }
  return out;
}

export function sanitizeGstInput(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let out = "";
  for (const ch of chars) {
    const len = out.length;
    if (len < 2) {
      if (/[0-9]/.test(ch)) out += ch;
    } else if (len < 7) {
      if (/[A-Z]/.test(ch)) out += ch;
    } else if (len < 11) {
      if (/[0-9]/.test(ch)) out += ch;
    } else if (len === 11) {
      if (/[A-Z]/.test(ch)) out += ch;
    } else if (len === 12) {
      out += ch;
    } else if (len === 13) {
      if (ch === "Z") out += ch;
    } else if (len === 14) {
      out += ch;
    } else break;
  }
  return out;
}

export function sanitizePhoneInput(raw: string, maxDigits = 10): string {
  return raw.replace(/\D/g, "").slice(0, maxDigits);
}

export function sanitizeEmailInput(raw: string): string {
  return raw.replace(/\s+/g, "").toLowerCase();
}
