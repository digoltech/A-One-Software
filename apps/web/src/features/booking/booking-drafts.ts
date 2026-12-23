import type { BookingPassengerInput } from "../auth/services/api-client";

const DRAFTS_STORAGE_KEY = "aone_booking_drafts_v1";
const MAX_LOCAL_DRAFTS = 25;

export type BookingDraftStepIndex = 0 | 1 | 2 | 3;

export type SavedBookingDraft = {
  id: string;
  tripId: string;
  tripCode: string;
  packageName: string;
  travelDate: string;
  quantity: number;
  stepIndex: BookingDraftStepIndex;
  stepLabel: string;
  customerLabel: string;
  holdToken?: string | null;
  expiresAt?: string | null;
  categoryCounts: Record<string, number>;
  ageCounts?: { adult: number; child: number; infant: number };
  selectedPlanId?: string;
  customerPhoneInput: string;
  alternatePhoneInput?: string;
  pickupPoint: string;
  specialNote: string;
  travellerNames: Record<number, string>;
  passengers: BookingPassengerInput[];
  applyGst: boolean;
  updatedAt: string;
};

export function stepLabelForIndex(step: BookingDraftStepIndex): string {
  switch (step) {
    case 0:
      return "Step 2: Places";
    case 1:
      return "Step 3: Travellers";
    case 2:
      return "Step 4: Fare";
    case 3:
      return "Step 5: Payment";
  }
}

export function loadLocalBookingDrafts(): SavedBookingDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedBookingDraft =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SavedBookingDraft).id === "string" &&
          typeof (item as SavedBookingDraft).tripId === "string",
      )
      .sort(
        (a, b) => Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || ""),
      );
  } catch {
    return [];
  }
}

export function getLocalBookingDraft(
  draftId?: string | null,
  tripId?: string | null,
): SavedBookingDraft | null {
  const all = loadLocalBookingDrafts();
  if (draftId) {
    const byId = all.find((item) => item.id === draftId);
    if (byId) return byId;
  }
  if (tripId) {
    return all.find((item) => item.tripId === tripId) ?? null;
  }
  return null;
}

export function saveLocalBookingDraft(draft: SavedBookingDraft): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalBookingDrafts().filter(
      (item) => item.id !== draft.id,
    );
    const next = [draft, ...existing].slice(0, MAX_LOCAL_DRAFTS);
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly.
  }
}

export function deleteLocalBookingDraft(draftId: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = loadLocalBookingDrafts().filter((item) => item.id !== draftId);
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors cleanly.
  }
}

export function formatDraftRelativeTime(iso: string, locale = "en-IN"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Just now";
  const tz = "Asia/Kolkata";
  const dayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const targetDay = dayFmt.format(date);
  const todayDay = dayFmt.format(new Date());
  const yesterdayDay = dayFmt.format(new Date(Date.now() - 86_400_000));
  const timeStr = new Intl.DateTimeFormat(locale || "en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: tz,
  }).format(date);

  if (targetDay === todayDay) return `Today ${timeStr}`;
  if (targetDay === yesterdayDay) return `Yesterday ${timeStr}`;
  const shortDate = new Intl.DateTimeFormat(locale || "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: tz,
  }).format(date);
  return `${shortDate} · ${timeStr}`;
}
