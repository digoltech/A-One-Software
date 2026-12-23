"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Ban,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  Minus,
  Plus,
  Trash2,
  Upload,
  Users,
  Venus,
  Wallet,
  X,
} from "lucide-react";
import { parseBusSeatConfig } from "../transport/fleet-formatters";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useStepFocus } from "../../ui/useStepFocus";
import { RequiredMark } from "../../ui/RequiredMark";
import { Button } from "../../ui/Button";
import { CustomSelect } from "../../ui/CustomSelect";
import { randomUuid } from "../../ui/random-id";
import { PageHeader } from "../../ui/PageHeader";
import { Translate } from "../../i18n/Translate";
import { useAuth } from "../auth/components/AuthProvider";
import {
  confirmTourBooking,
  createTourHold,
  getCustomers,
  getTourAvailability,
  releaseTourHold,
  type BookingPassengerInput,
  type BookingRecord,
  type BookingTrip,
  type CustomerRecord,
} from "../auth/services/api-client";
import { TicketReadyView } from "./TicketReadyView";
import { PaymentMethodLogo } from "./PaymentMethodLogo";
import {
  deleteLocalBookingDraft,
  getLocalBookingDraft,
  saveLocalBookingDraft,
  stepLabelForIndex,
  type BookingDraftStepIndex,
} from "./booking-drafts";
import { cn } from "../../lib/utils";
import "../../styles/trip-wizard.css";
import "../../styles/tour-booking.css";
import "../../styles/tour-category-selection.css";
import "../../styles/tour-payment-breakdown.css";

type Availability = Awaited<ReturnType<typeof getTourAvailability>>;

type SeatSlot = { code: string; sleeper: boolean };
type SeatRow = { left: SeatSlot[]; right: SeatSlot[] };

function buildDeckRows(
  count: number,
  leftCols: number,
  rightCols: number,
  prefix: string,
  sleeper: boolean,
): SeatRow[] {
  const perRow = leftCols + rightCols;
  const rowCount = Math.ceil(count / perRow);
  const rows: SeatRow[] = [];
  let cursor = 1;
  for (let r = 0; r < rowCount; r += 1) {
    const left: SeatSlot[] = [];
    const right: SeatSlot[] = [];
    for (let c = 0; c < leftCols && cursor <= count; c += 1) {
      left.push({ code: `${prefix}${cursor}`, sleeper });
      cursor += 1;
    }
    for (let c = 0; c < rightCols && cursor <= count; c += 1) {
      right.push({ code: `${prefix}${cursor}`, sleeper });
      cursor += 1;
    }
    rows.push({ left, right });
  }
  return rows;
}

function tourDay(start: string, visit: string) {
  if (!visit) return 1;
  const day = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));
    const number = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    return Date.UTC(number("year"), number("month") - 1, number("day"));
  };
  return Math.max(1, Math.round((day(visit) - day(start)) / 86400000) + 1);
}

function getTourDuration(
  start: string,
  end: string | null,
  itinerary?: { arrivalTime?: string | null; departureTime?: string | null }[],
) {
  if (!start) return "Tour Package";
  const d1 = new Date(start);
  let d2 = end ? new Date(end) : null;
  if (!d2 && itinerary?.length) {
    const lastStop = itinerary[itinerary.length - 1];
    {
      const date = lastStop.departureTime || lastStop.arrivalTime;
      if (date) d2 = new Date(date);
    }
  }
  if (!d2) return "1 Day Tour";
  const diffDays = Math.max(
    1,
    Math.ceil((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)),
  );
  return `${diffDays} Day${diffDays > 1 ? "s" : ""} / ${Math.max(0, diffDays - 1)} Night${diffDays - 1 !== 1 ? "s" : ""}`;
}

const AGE_GROUPS = [
  {
    key: "adult" as const,
    label: "Adult",
    shortLabel: "Adult",
    rangeHint: "12+ yrs",
    minAge: 12,
    maxAge: 120,
    defaultAge: 28,
  },
  {
    key: "child" as const,
    label: "Children with seat",
    shortLabel: "Child (with seat)",
    rangeHint: "5–11 yrs",
    minAge: 5,
    maxAge: 11,
    defaultAge: 8,
  },
  {
    key: "infant" as const,
    label: "Children without seat",
    shortLabel: "Child (no seat)",
    rangeHint: "0–4 yrs",
    minAge: 0,
    maxAge: 4,
    defaultAge: 3,
  },
];

type AgeGroupKey = "adult" | "child" | "infant";

const emptyPassenger = (): BookingPassengerInput => ({
  firstName: "",
  lastName: "",
  age: NaN,
  gender: "",
  phone: "",
  email: "",
  documentType: "",
  documentReference: "",
});

export function TourBookingFlow({
  selected,
  initialStep = 0,
  draftId,
  onBack,
}: {
  selected: BookingTrip | null;
  initialStep?: 0 | 1 | 2 | 3;
  draftId?: string;
  onBack: () => void;
}) {
  const { user } = useAuth();
  const [initialDraft] = useState(() =>
    draftId && selected ? getLocalBookingDraft(draftId, selected.id) : null,
  );
  const [activeDraftId] = useState(
    () =>
      initialDraft?.id ??
      draftId ??
      `draft-${selected?.id ?? "preview"}-${randomUuid()}`,
  );
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [ageCounts, setAgeCounts] = useState<{
    adult: number;
    child: number;
    infant: number;
  }>(() => {
    if (initialDraft?.ageCounts) return initialDraft.ageCounts;
    if (!selected) return { adult: 0, child: 0, infant: 0 };
    const savedQty = initialDraft?.quantity ?? 1;
    return { adult: Math.max(1, savedQty), child: 0, infant: 0 };
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    () => initialDraft?.selectedPlanId ?? "",
  );
  const applyGst = true;
  const [applyDiscount, setApplyDiscount] = useState(false);
  const [discountMode, setDiscountMode] = useState<
    "" | "PERCENTAGE" | "FIXED" | "COUPLE" | "COUPON"
  >("");
  const [discountValue, setDiscountValue] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [passengers, setPassengers] = useState<BookingPassengerInput[]>(() =>
    initialDraft?.passengers?.length
      ? initialDraft.passengers.map((p) => ({
          ...emptyPassenger(),
          ...p,
          firstName: p.firstName ?? "",
          lastName: p.lastName ?? "",
          phone: p.phone ?? "",
          gender: p.gender ?? "",
          email: p.email ?? "",
          documentType: p.documentType ?? "",
          documentReference: p.documentReference ?? "",
          age: typeof p.age === "number" && !Number.isNaN(p.age) ? p.age : NaN,
        }))
      : [emptyPassenger()],
  );
  const [deferPrimaryDetails, setDeferPrimaryDetails] = useState(false);
  const [showPrimaryPrompt, setShowPrimaryPrompt] = useState(false);
  const [primaryPromptError, setPrimaryPromptError] = useState("");
  const primaryPromptDialog = useRef<HTMLDialogElement>(null);
  const primaryPromptTitle = useId();
  const [leavePromptOpen, setLeavePromptOpen] = useState(false);
  const leaveDialogRef = useRef<HTMLDialogElement>(null);
  const leaveDialogTitleId = useId();
  const customerNameTouchedRef = useRef(false);
  const traveller1TouchedRef = useRef(false);
  const [travellerNames, setTravellerNames] = useState<Record<number, string>>(
    () => initialDraft?.travellerNames ?? {},
  );
  const [customerNameInput, setCustomerNameInput] = useState("");
  const [customerPhoneInput, setCustomerPhoneInput] = useState(
    () => initialDraft?.customerPhoneInput ?? "",
  );
  const [alternatePhoneInput, setAlternatePhoneInput] = useState(
    () => initialDraft?.alternatePhoneInput ?? "",
  );
  const [returningCustomer, setReturningCustomer] =
    useState<CustomerRecord | null>(null);
  const [pickupPoint, setPickupPoint] = useState(
    () => initialDraft?.pickupPoint ?? "",
  );
  const [specialNote, setSpecialNote] = useState(
    () => initialDraft?.specialNote ?? "",
  );
  const [docFiles, setDocFiles] = useState<Record<number, string>>({});
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [hold, setHold] = useState<{
    holdToken: string;
    expiresAt: string;
  } | null>(() => {
    if (
      initialDraft?.holdToken &&
      initialDraft?.expiresAt &&
      Date.parse(initialDraft.expiresAt) > Date.now() + 5000
    ) {
      return {
        holdToken: initialDraft.holdToken,
        expiresAt: initialDraft.expiresAt,
      };
    }
    return null;
  });
  const [step, setStep] = useState<number>(() => {
    if (
      initialDraft &&
      initialDraft.holdToken &&
      initialDraft.expiresAt &&
      Date.parse(initialDraft.expiresAt) > Date.now() + 5000
    ) {
      return initialDraft.stepIndex;
    }
    return initialStep;
  });
  const [submitIssues, setSubmitIssues] = useState<
    {
      id: string;
      label: string;
      detail: string;
      action: string;
      target: "package" | 0 | 1;
    }[]
  >([]);
  const panelRef = useStepFocus(step);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paymentMode, setPaymentMode] = useState<"LATER" | "FULL" | "PARTIAL">(
    "FULL",
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER"
  >("UPI");
  const [paymentSlide, setPaymentSlide] = useState<0 | 1>(0);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [paymentNote, setPaymentNote] = useState("");
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    initialDraft ? randomUuid() : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const goToStep = useCallback((next: 0 | 1 | 2 | 3) => {
    setStep(next);
    setError("");
    setSubmitIssues([]);
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next + 2));
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("type", "tour-packages");
    if (selected?.id) url.searchParams.set("tourId", selected.id);
    else url.searchParams.delete("tourId");
    url.searchParams.set("step", String(step + 2));
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [selected?.id, step]);

  useEffect(() => {
    if (!showPrimaryPrompt) return;
    const dialog = primaryPromptDialog.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [showPrimaryPrompt]);

  useEffect(() => {
    if (!leavePromptOpen) return;
    const dialog = leaveDialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [leavePromptOpen]);

  useEffect(() => {
    if (!selected?.id) return;
    let active = true;
    void getTourAvailability(selected.id)
      .then((data) => {
        if (active) {
          setAvailability(data);
          const prices =
            data.trip.prices?.filter(
              (price) =>
                price.kind === "PRICE" && price.busType && price.seatType,
            ) ?? [];
          setSelectedPlanId((current) =>
            prices.some((p) => p.id === current) ? current : "",
          );
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load tour",
          );
      });
    return () => {
      active = false;
    };
  }, [selected?.id]);

  useEffect(() => {
    if (!hold || !selected?.id) return;
    const tripId = selected.id;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((Date.parse(hold.expiresAt) - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (!remaining) {
        setHold(null);
        goToStep(0);
        setError("Your place hold expired. Reserve places again to continue.");
        void getTourAvailability(tripId)
          .then(setAvailability)
          .catch(() =>
            setError(
              "Unable to refresh tour package availability. Please try again.",
            ),
          );
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold, selected?.id, goToStep]);

  const phoneDigitsOnly = customerPhoneInput.replace(/\D/g, "");
  const isPhoneValid = phoneDigitsOnly.length === 10;
  const altPhoneDigitsOnly = alternatePhoneInput.replace(/\D/g, "");
  const isAltPhoneSameAsPrimary =
    altPhoneDigitsOnly.length === 10 &&
    phoneDigitsOnly.length === 10 &&
    altPhoneDigitsOnly === phoneDigitsOnly;
  const isAltPhoneValid =
    altPhoneDigitsOnly.length === 10 && !isAltPhoneSameAsPrimary;

  useEffect(() => {
    if (step !== 1 || phoneDigitsOnly.length < 10) {
      return;
    }
    const lookupDigits = phoneDigitsOnly.slice(-10);
    let active = true;
    const timer = window.setTimeout(() => {
      void getCustomers({ search: lookupDigits, limit: 3 })
        .then((res) => {
          if (!active) return;
          const match =
            res.data.find(
              (c) => c.phone.replace(/\D/g, "").slice(-10) === lookupDigits,
            ) ?? null;
          setReturningCustomer(match);
          if (match) {
            const fullName = [match.firstName, match.lastName]
              .filter(Boolean)
              .join(" ")
              .trim();
            setCustomerNameInput((curr) => (curr.trim() ? curr : fullName));
            setTravellerNames((curr) =>
              curr[0]?.trim() ? curr : { ...curr, 0: fullName },
            );
            setPassengers((rows) =>
              rows.map((row, idx) =>
                idx === 0 && !row.firstName && !row.lastName
                  ? {
                      ...row,
                      firstName: match.firstName || row.firstName,
                      lastName: match.lastName || row.lastName,
                      email: match.email || row.email,
                    }
                  : row,
              ),
            );
          }
        })
        .catch(() => {
          if (active) setReturningCustomer(null);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [step, phoneDigitsOnly]);

  useEffect(() => {
    if (booking || !selected) return;
    const totalQty = ageCounts.adult + ageCounts.child + ageCounts.infant;
    const hasProgress =
      step > 0 ||
      totalQty > 1 ||
      ageCounts.child > 0 ||
      ageCounts.infant > 0 ||
      Boolean(customerPhoneInput.trim()) ||
      Boolean(specialNote.trim()) ||
      Object.values(travellerNames).some((name) => Boolean(name?.trim())) ||
      Boolean(initialDraft);
    if (!hasProgress) return;

    const packageName =
      selected.route?.name?.trim() ||
      `${selected.route?.source ?? ""} → ${selected.route?.destination ?? ""}`.trim() ||
      selected.tripCode;
    const leadName =
      travellerNames[0]?.trim() ||
      [passengers[0]?.firstName, passengers[0]?.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
    const customerLabel =
      leadName ||
      (customerPhoneInput.trim()
        ? `+91 ${customerPhoneInput.trim()}`
        : "Name pending");
    const stepIdx = Math.min(3, Math.max(0, step)) as BookingDraftStepIndex;

    saveLocalBookingDraft({
      id: activeDraftId,
      tripId: selected.id,
      tripCode: selected.tripCode,
      packageName,
      travelDate: selected.travelDate,
      quantity: Math.max(1, totalQty),
      stepIndex: stepIdx,
      stepLabel: stepLabelForIndex(stepIdx),
      customerLabel,
      holdToken: hold?.holdToken ?? null,
      expiresAt: hold?.expiresAt ?? null,
      categoryCounts: { [selectedPlanId]: Math.max(1, totalQty) },
      ageCounts,
      selectedPlanId,
      customerPhoneInput,
      alternatePhoneInput,
      pickupPoint,
      specialNote,
      travellerNames,
      passengers,
      applyGst,
      updatedAt: new Date().toISOString(),
    });
  }, [
    booking,
    activeDraftId,
    selected,
    step,
    hold,
    ageCounts,
    selectedPlanId,
    customerPhoneInput,
    alternatePhoneInput,
    pickupPoint,
    specialNote,
    travellerNames,
    passengers,
    applyGst,
    initialDraft,
  ]);

  function submitStep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) void reserve();
    else if (step === 1) continueToPayment();
    else if (step === 2) {
      if (!discountValid) {
        setError(
          `Discount cannot exceed ${discountMode === "PERCENTAGE" ? `${discountInputCap}%` : `₹${discountInputCap.toLocaleString("en-IN")}`}.`,
        );
        return;
      }
      setError("");
      goToStep(3);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (deferPrimaryDetails) {
      setPrimaryPromptError("");
      setShowPrimaryPrompt(true);
    } else void confirm();
  }

  function returnToPlacesStep() {
    setError("");
    goToStep(0);
    if (hold) void releaseTourHold(hold.holdToken);
    setHold(null);
    if (selected?.id) {
      void getTourAvailability(selected.id)
        .then(setAvailability)
        .catch(() =>
          setError(
            "Unable to refresh tour package availability. Please try again.",
          ),
        );
    }
  }

  function submitDeferredPrimary(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = passengers[0]?.phone?.replace(/[ ()-]/g, "") ?? "";
    if (!/^\+?\d{7,15}$/.test(phone)) {
      setPrimaryPromptError(
        "Enter a valid phone number (7-15 digits) for the primary contact.",
      );
      return;
    }
    setPrimaryPromptError("");
    setDeferPrimaryDetails(false);
    setShowPrimaryPrompt(false);
    void confirm();
  }

  function continueToPayment() {
    if (quantity > 0 && !customerNameInput.trim()) {
      setError("Enter the customer name.");
      return;
    }
    const primaryPhone = passengers[0]?.phone?.replace(/[ ()-]/g, "") ?? "";
    if (
      quantity > 0 &&
      (phoneDigitsOnly.length === 0 || phoneDigitsOnly.length !== 10) &&
      (!primaryPhone || !/^\+?\d{10,12}$/.test(primaryPhone))
    ) {
      setError("Enter a valid 10-digit primary phone number for the customer.");
      return;
    }
    if (quantity > 0 && altPhoneDigitsOnly.length !== 10) {
      setError("Enter a valid 10-digit second (alternate) phone number.");
      return;
    }
    if (quantity > 0 && isAltPhoneSameAsPrimary) {
      setError(
        "The second phone number must be different from the primary phone number.",
      );
      return;
    }
    const invalidCoPhone = passengers.slice(1).some((p) => {
      const clean = p.phone ? p.phone.replace(/[ ()-]/g, "") : "";
      return clean && !/^\+?\d{7,15}$/.test(clean);
    });
    if (invalidCoPhone) {
      setError(
        "Enter a valid phone number for co-travellers or leave blank to use the primary phone.",
      );
      return;
    }
    const invalidAgeIndex = passengers.findIndex((p, index) => {
      if (typeof p.age !== "number" || Number.isNaN(p.age)) return false;
      const slot = passengerSlots[index] ?? AGE_GROUPS[0];
      return (
        !Number.isInteger(p.age) || p.age < slot.minAge || p.age > slot.maxAge
      );
    });
    if (invalidAgeIndex !== -1) {
      const slot = passengerSlots[invalidAgeIndex] ?? AGE_GROUPS[0];
      setError(
        `Traveller ${invalidAgeIndex + 1} (${slot.label}) age must be between ${slot.minAge} and ${slot.maxAge} years.`,
      );
      return;
    }
    if (seatSelectionActive) {
      let seatedCursor = 0;
      for (let i = 0; i < passengers.length; i += 1) {
        const slot = passengerSlots[i] ?? AGE_GROUPS[0];
        if (slot.key === "infant") continue;
        const seatCode = selectedSeats[seatedCursor++];
        if (!seatCode) continue;
        const rule = seatConfig.seatRules[seatCode] ?? "ALL";
        if (rule === "DISABLED") {
          setError(
            `Seat ${seatCode} is unavailable. Go back and select another seat.`,
          );
          return;
        }
        if (
          rule === "FEMALE" &&
          (passengers[i]?.gender ?? "").trim().toLowerCase() !== "female"
        ) {
          setError(
            `Seat ${seatCode} is reserved for Female passengers only. Update Traveller ${i + 1}'s gender or choose another seat.`,
          );
          return;
        }
        if (rule === "SENIOR") {
          const pAge = passengers[i]?.age;
          const effectiveAge =
            typeof pAge === "number" && Number.isInteger(pAge)
              ? pAge
              : slot.defaultAge;
          if (effectiveAge < 60) {
            setError(
              `Seat ${seatCode} is reserved for Senior citizens (60+ yrs). Update Traveller ${i + 1}'s age or choose another seat.`,
            );
            return;
          }
        }
      }
    }
    setError("");
    goToStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const updatePassenger = (
    index: number,
    key: keyof BookingPassengerInput,
    value: string | number,
  ) =>
    setPassengers((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );

  // Financial & Tax Calculations (3 age tiers, unified per-plan price)
  const categories =
    (availability?.trip.prices ?? selected?.prices)?.filter(
      (price) => price.kind === "PRICE" && price.busType && price.seatType,
    ) ?? [];
  const pricingRows = (
    categories.length
      ? categories
      : [
          {
            id: "standard",
            label: selected ? "Standard plan" : "No package selected",
            amount: Number(availability?.trip.fare ?? selected?.fare ?? 0),
            details: null as string | null,
            busType: null,
            seatType: null,
            berthType: null,
            isDefault: true,
          },
        ]
  ).map((category) => ({ ...category, id: category.id ?? "standard" }));

  const selectedPlan =
    pricingRows.find((plan) => plan.id === selectedPlanId) ?? null;

  const passengerSlots = [
    ...Array.from({ length: ageCounts.adult }, () => AGE_GROUPS[0]),
    ...Array.from({ length: ageCounts.child }, () => AGE_GROUPS[1]),
    ...Array.from({ length: ageCounts.infant }, () => AGE_GROUPS[2]),
  ];
  const quantity = passengerSlots.length;
  const seatQuantity = ageCounts.adult + ageCounts.child;
  const assignedBus = availability?.trip.bus ?? selected?.bus ?? null;
  const seatLayoutTotal = Math.min(
    200,
    Math.max(0, assignedBus?.totalSeats ?? selected?.capacity ?? 0),
  );
  const seatLayoutBusType =
    assignedBus?.busType ??
    (selectedPlan?.seatType === "SLEEPER" ? "SLEEPER" : "SEATER");
  const bookedSeatSet = new Set(availability?.bookedSeats ?? []);
  const isSleeperLayout = seatLayoutBusType === "SLEEPER";
  const isMixedLayout = seatLayoutBusType === "SEATER_SLEEPER";
  const lowerSeatCount =
    seatLayoutTotal > 0
      ? isSleeperLayout || isMixedLayout
        ? Math.ceil(seatLayoutTotal / 2)
        : seatLayoutTotal
      : 0;
  const upperSeatCount =
    seatLayoutTotal > 0 && (isSleeperLayout || isMixedLayout)
      ? seatLayoutTotal - lowerSeatCount
      : 0;
  const { seatConfig } = parseBusSeatConfig(assignedBus?.description);
  const [seatLeftStr, seatRightStr] = seatConfig.pattern.split("+");
  const seatLeftCols = Number(seatLeftStr) || 2;
  const seatRightCols = Number(seatRightStr) || 2;
  const hasFemaleRuleSeats = Object.values(seatConfig.seatRules).includes(
    "FEMALE",
  );
  const hasSeniorRuleSeats = Object.values(seatConfig.seatRules).includes(
    "SENIOR",
  );
  const hasDisabledRuleSeats = Object.values(seatConfig.seatRules).includes(
    "DISABLED",
  );
  const lowerSeatRows = lowerSeatCount
    ? buildDeckRows(
        lowerSeatCount,
        seatLeftCols,
        seatRightCols,
        isSleeperLayout ? "L" : "S",
        isSleeperLayout,
      )
    : [];
  const upperSeatRows = upperSeatCount
    ? buildDeckRows(upperSeatCount, seatLeftCols, seatRightCols, "U", true)
    : [];
  const seatSelectionActive = seatLayoutTotal > 0 && seatQuantity > 0;
  const tripDiscounts = (
    availability?.trip.prices ??
    selected?.prices ??
    []
  ).filter((price) => price.kind === "DISCOUNT");

  const childWithSeatRate =
    typeof availability?.pricing.childWithSeatRatePercent === "number"
      ? availability.pricing.childWithSeatRatePercent
      : 100;
  const childWithoutSeatRate =
    typeof availability?.pricing.childWithoutSeatRatePercent === "number"
      ? availability.pricing.childWithoutSeatRatePercent
      : 50;

  function calculatePlanTotals(planFare: number) {
    const childWithSeatFare = Math.round(planFare * childWithSeatRate) / 100;
    const childWithoutSeatFare =
      Math.round(planFare * childWithoutSeatRate) / 100;
    const fares = passengerSlots.map((slot) =>
      slot.key === "infant"
        ? childWithoutSeatFare
        : slot.key === "child"
          ? childWithSeatFare
          : planFare,
    );
    const gross =
      Math.round(fares.reduce((sum, fare) => sum + fare, 0) * 100) / 100;
    const matchedCoupon = appliedCoupon
      ? tripDiscounts.find(
          (price) =>
            price.audience === "CUSTOM" &&
            price.label?.trim().toLowerCase() ===
              appliedCoupon.trim().toLowerCase(),
        )
      : undefined;
    const applyCoupleRule =
      !matchedCoupon && applyDiscount && discountMode === "COUPLE";
    const activeDiscounts = matchedCoupon
      ? [matchedCoupon]
      : tripDiscounts.filter(
          (price) => applyCoupleRule && price.audience === "COUPLE",
        );
    const adultFares = fares.filter(
      (_, index) => passengerSlots[index]?.key === "adult",
    );
    const couplePairs: number[] = [];
    for (let i = 0; i + 1 < adultFares.length; i += 2) {
      couplePairs.push(adultFares[i] + adultFares[i + 1]);
    }
    const rawPkgDiscount =
      Math.round(
        activeDiscounts.reduce((sum, price) => {
          const eligibleFares =
            price.audience === "COUPLE"
              ? gross > 0
                ? couplePairs
                : []
              : price.audience === "CUSTOM"
                ? gross > 0
                  ? [gross]
                  : []
                : [];
          const discountForRule = eligibleFares.reduce(
            (acc, fare) =>
              acc +
              (price.amountType === "PERCENTAGE"
                ? (fare * Number(price.amount)) / 100
                : Number(price.amount)),
            0,
          );
          return sum + discountForRule;
        }, 0) * 100,
      ) / 100;
    const pkgDiscount = Math.min(gross, rawPkgDiscount);
    return {
      gross,
      pkgDiscount,
      childDiscount: 0,
      net: Math.max(0, Math.round((gross - pkgDiscount) * 100) / 100),
    };
  }

  const customCoupons = tripDiscounts.filter(
    (price) => price.audience === "CUSTOM" && price.label?.trim(),
  );
  const coupleDiscountRule = tripDiscounts.find(
    (price) => price.audience === "COUPLE",
  );
  const selectedPlanUnitFare = Number(selectedPlan?.amount ?? 0);
  const {
    gross: base,
    pkgDiscount: configuredDiscount,
    childDiscount,
  } = calculatePlanTotals(selectedPlanUnitFare);
  const otherConfiguredDiscount = Math.max(
    0,
    Math.round((configuredDiscount - childDiscount) * 100) / 100,
  );
  const childWithSeatUnitFare =
    Math.round(selectedPlanUnitFare * childWithSeatRate) / 100;
  const childWithoutSeatUnitFare =
    Math.round(selectedPlanUnitFare * childWithoutSeatRate) / 100;
  const childGross = ageCounts.child * childWithSeatUnitFare;
  const childNet = Math.max(
    0,
    Math.round((childGross - childDiscount) * 100) / 100,
  );
  const childWithoutSeatTotal =
    Math.round(ageCounts.infant * childWithoutSeatUnitFare * 100) / 100;

  const discountType: "FIXED" | "PERCENTAGE" =
    discountMode === "FIXED" ? "FIXED" : "PERCENTAGE";
  const remainingFareForManualDiscount = Math.max(0, base - configuredDiscount);
  const agencyCapType = availability?.discountCap.type ?? "FIXED";
  const agencyDiscountCap = availability?.discountCap.enabled
    ? Number(availability.discountCap.value)
    : 0;
  const maxAllowedRupees = !availability?.discountCap.enabled
    ? 0
    : Math.min(
        remainingFareForManualDiscount,
        agencyCapType === "PERCENTAGE"
          ? (remainingFareForManualDiscount * agencyDiscountCap) / 100
          : agencyDiscountCap,
      );
  const discountCap = maxAllowedRupees;
  const maxAllowedPercent =
    remainingFareForManualDiscount > 0
      ? Math.min(
          100,
          Math.floor(
            (maxAllowedRupees / remainingFareForManualDiscount) * 100 * 100,
          ) / 100,
        )
      : 0;
  const discountNumber = Number(discountValue);
  const discountInputCap =
    discountType === "PERCENTAGE" ? maxAllowedPercent : maxAllowedRupees;
  const discountValid =
    !applyDiscount ||
    discountMode === "" ||
    discountMode === "COUPLE" ||
    discountMode === "COUPON" ||
    discountValue.trim() === "" ||
    (Number.isFinite(discountNumber) &&
      discountNumber > 0 &&
      discountNumber <= discountInputCap &&
      (discountType !== "PERCENTAGE" || discountNumber <= 100));
  const discount =
    !appliedCoupon &&
    applyDiscount &&
    discountMode !== "" &&
    discountMode !== "COUPLE" &&
    discountMode !== "COUPON" &&
    discountValue.trim() !== "" &&
    discountValid
      ? Math.min(
          remainingFareForManualDiscount,
          Math.round(
            (discountType === "PERCENTAGE"
              ? (remainingFareForManualDiscount * discountNumber) / 100
              : discountNumber) * 100,
          ) / 100,
        )
      : 0;
  const totalDiscount = configuredDiscount + discount;
  const configuredTaxRate = Number(availability?.pricing.taxRate ?? 0);
  const taxRate = configuredTaxRate;
  const taxableFare =
    availability?.pricing.gstAfterDiscount === false
      ? base
      : base - totalDiscount;
  const tax = Math.round(taxableFare * taxRate) / 100;
  const total = Math.round((base - totalDiscount + tax) * 100) / 100;

  const partialNumber = Number(paymentAmount);
  const partialHasInput = paymentAmount.trim() !== "";
  const partialPaymentExceedsTotal =
    paymentMode === "PARTIAL" &&
    Number.isFinite(partialNumber) &&
    partialNumber > total;
  const partialPaymentTooLow =
    paymentMode === "PARTIAL" &&
    partialHasInput &&
    (!Number.isFinite(partialNumber) || partialNumber <= 0);

  const canPay =
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:payment");
  const effectivePaymentMode = canPay ? paymentMode : "LATER";
  const receivedNow =
    effectivePaymentMode === "LATER"
      ? 0
      : effectivePaymentMode === "FULL"
        ? total
        : Number.isFinite(partialNumber) && partialNumber > 0
          ? Math.min(total, partialNumber)
          : 0;
  const balanceDue = Math.max(0, Math.round((total - receivedNow) * 100) / 100);

  const availablePlaces = availability
    ? availability.availablePlaces
    : (selected?.availableSeats ?? null);
  const totalCapacity =
    availability?.trip.capacity ?? selected?.capacity ?? null;

  function changeAgeCount(key: AgeGroupKey, delta: number) {
    const nextVal = Math.max(0, ageCounts[key] + delta);
    const currentSeats = ageCounts.adult + ageCounts.child;
    if (
      key !== "infant" &&
      delta > 0 &&
      availablePlaces != null &&
      currentSeats >= availablePlaces
    ) {
      return;
    }
    const nextCounts = { ...ageCounts, [key]: nextVal };
    const nextQty = nextCounts.adult + nextCounts.child + nextCounts.infant;
    const nextSeatedQty = nextCounts.adult + nextCounts.child;
    setAgeCounts(nextCounts);
    setSelectedSeats((prev) => prev.slice(0, nextSeatedQty));
    setPassengers((prev) =>
      Array.from(
        { length: nextQty },
        (_, index) => prev[index] ?? emptyPassenger(),
      ),
    );
  }

  async function reserve() {
    if (busy) return;
    if (!selected || seatQuantity < 1 || !selectedPlan) {
      goToStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      !availability ||
      (availablePlaces != null && seatQuantity > availablePlaces)
    ) {
      setError("Add at least one Adult or Child traveller.");
      return;
    }
    if (seatSelectionActive && selectedSeats.length !== seatQuantity) {
      setError(
        `Please select ${seatQuantity} ${seatQuantity === 1 ? "seat" : "seats"} before continuing.`,
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createTourHold(selected.id, seatQuantity);
      setHold(result);
      setIdempotencyKey(randomUuid());
      setPassengers((prev) =>
        Array.from(
          { length: quantity },
          (_, index) => prev[index] ?? emptyPassenger(),
        ),
      );
      setDeferPrimaryDetails(false);
      setShowPrimaryPrompt(false);
      goToStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to reserve places",
      );
    } finally {
      setBusy(false);
    }
  }

  function exitToPackages() {
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    url.searchParams.delete("tourId");
    url.searchParams.delete("draft");
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    onBack();
  }

  async function discardAndExit() {
    deleteLocalBookingDraft(activeDraftId);
    if (hold) await releaseTourHold(hold.holdToken).catch(() => undefined);
    setLeavePromptOpen(false);
    exitToPackages();
  }

  function saveDraftAndExit() {
    if (!selected) {
      setLeavePromptOpen(false);
      exitToPackages();
      return;
    }
    const stepIdx = Math.min(3, Math.max(0, step)) as BookingDraftStepIndex;
    const pkgName =
      selected.route?.name?.trim() ||
      `${selected.route?.source ?? ""} → ${selected.route?.destination ?? ""}`.trim() ||
      selected.tripCode;
    const leadName =
      travellerNames[0]?.trim() ||
      [passengers[0]?.firstName, passengers[0]?.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
    const custLabel =
      leadName ||
      (customerPhoneInput.trim()
        ? `+91 ${customerPhoneInput.trim()}`
        : "Name pending");
    saveLocalBookingDraft({
      id: activeDraftId,
      tripId: selected.id,
      tripCode: selected.tripCode,
      packageName: pkgName,
      travelDate: selected.travelDate,
      quantity: Math.max(1, quantity),
      stepIndex: stepIdx,
      stepLabel: stepLabelForIndex(stepIdx),
      customerLabel: custLabel,
      holdToken: hold?.holdToken ?? null,
      expiresAt: hold?.expiresAt ?? null,
      categoryCounts: { [selectedPlanId]: Math.max(1, quantity) },
      ageCounts,
      selectedPlanId,
      customerPhoneInput,
      alternatePhoneInput,
      pickupPoint,
      specialNote,
      travellerNames,
      passengers,
      applyGst,
      updatedAt: new Date().toISOString(),
    });
    setLeavePromptOpen(false);
    exitToPackages();
  }

  function cancel() {
    const hasProgress =
      step > 0 ||
      quantity > 1 ||
      Boolean(customerPhoneInput.trim()) ||
      Boolean(specialNote.trim()) ||
      Object.values(travellerNames).some((name) => Boolean(name?.trim())) ||
      Boolean(initialDraft);
    if (hasProgress) {
      setLeavePromptOpen(true);
      return;
    }
    void discardAndExit();
  }

  async function confirm() {
    if (busy) return;
    const issues: typeof submitIssues = [];
    if (!selected) {
      issues.push({
        id: "package",
        label: "Package missing",
        detail: "Select a tour package before confirming.",
        action: "Select package (Step 1)",
        target: "package",
      });
    }
    if (seatQuantity < 1) {
      issues.push({
        id: "seats",
        label: "Seats not selected",
        detail: "Add at least 1 Adult or Child seat.",
        action: "Select seats (Step 2)",
        target: 0,
      });
    } else if (selected && !selectedPlan) {
      issues.push({
        id: "plan",
        label: "Plan not selected",
        detail: "Select a tour plan on Step 2 before confirming.",
        action: "Select plan (Step 2)",
        target: 0,
      });
    } else if (selected && (!hold || new Date(hold.expiresAt) <= new Date())) {
      issues.push({
        id: "hold",
        label: "Seats not reserved",
        detail: "Reserve your selected seats on Step 2 before booking.",
        action: "Reserve seats (Step 2)",
        target: 0,
      });
    }

    const cleanPrimaryPhone = (
      passengers[0]?.phone ||
      (phoneDigitsOnly.length >= 10 ? `+91${phoneDigitsOnly.slice(-10)}` : "")
    ).replace(/[ ()-]/g, "");
    const phoneMissing = !/^\+?\d{7,15}$/.test(cleanPrimaryPhone);
    const altPhoneMissing =
      altPhoneDigitsOnly.length !== 10 || isAltPhoneSameAsPrimary;
    const primaryName =
      travellerNames[0]?.trim() ||
      [passengers[0]?.firstName, passengers[0]?.lastName]
        .filter(Boolean)
        .join("")
        .trim();
    const missingName = quantity === 0 || !primaryName;
    const primaryPassenger = passengers[0];
    const primarySlot = passengerSlots[0] ?? AGE_GROUPS[0];
    const invalidAge =
      quantity === 0 ||
      !primaryPassenger ||
      Number.isNaN(primaryPassenger.age) ||
      !Number.isInteger(primaryPassenger.age) ||
      primaryPassenger.age < primarySlot.minAge ||
      primaryPassenger.age > primarySlot.maxAge;

    if (phoneMissing || altPhoneMissing || missingName || invalidAge) {
      const parts = [
        phoneMissing ? "primary phone" : null,
        altPhoneMissing
          ? isAltPhoneSameAsPrimary
            ? "a different second phone number"
            : "second phone number"
          : null,
        missingName ? "traveller names" : null,
        invalidAge ? "valid traveller ages" : null,
      ].filter(Boolean);
      issues.push({
        id: "travellers",
        label: "Traveller details incomplete",
        detail: `Please fill ${parts.join(", ")}.`,
        action: "Fill details (Step 3)",
        target: 1,
      });
    }

    if (issues.length > 0) {
      setSubmitIssues(issues);
      setError("");
      return;
    }

    if (!selected || !hold) return;
    setSubmitIssues([]);

    if (!discountValid) {
      setError(
        discountType === "PERCENTAGE"
          ? `Enter a discount above zero and no more than ${maxAllowedPercent}%.`
          : `Enter a discount greater than zero and no more than ₹${maxAllowedRupees.toFixed(2)}.`,
      );
      return;
    }
    if (
      paymentMode === "PARTIAL" &&
      (!Number.isFinite(Number(paymentAmount)) ||
        Number(paymentAmount) <= 0 ||
        Number(paymentAmount) > total)
    ) {
      setError(
        "Enter a payment amount greater than zero and no more than the booking total.",
      );
      return;
    }
    if (new Date(hold.expiresAt) <= new Date()) {
      setError("Your place hold expired. Start again.");
      goToStep(0);
      setHold(null);
      void getTourAvailability(selected.id)
        .then(setAvailability)
        .catch(() =>
          setError(
            "Unable to refresh tour package availability. Please try again.",
          ),
        );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await confirmTourBooking({
        tripId: selected.id,
        holdToken: hold.holdToken,
        idempotencyKey: idempotencyKey || randomUuid(),
        applyGst,
        ...(customerNameInput.trim()
          ? { customerName: customerNameInput.trim() }
          : {}),
        ...(cleanPrimaryPhone ? { customerPhone: cleanPrimaryPhone } : {}),
        ...(altPhoneDigitsOnly.length === 10
          ? { alternatePhone: `+91${altPhoneDigitsOnly}` }
          : {}),
        ...(!appliedCoupon && applyDiscount && discountMode === "COUPLE"
          ? { applyCoupleDiscount: true }
          : {}),
        ...(!appliedCoupon &&
        applyDiscount &&
        discountMode !== "COUPLE" &&
        discountValue.trim() !== ""
          ? { discountType, discountValue: discountNumber }
          : {}),
        ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
        categoryPriceId: categories.length ? selectedPlan?.id : undefined,
        passengers: (() => {
          let seatedCursor = 0;
          return passengers.map((p, index) => {
            const lead = passengers[0];
            const slot = passengerSlots[index] ?? AGE_GROUPS[0];
            const seatName =
              slot.key === "infant" ? undefined : selectedSeats[seatedCursor++];
            const seatType =
              slot.key === "infant"
                ? ("CHILD_WITHOUT_SEAT" as const)
                : slot.key === "child"
                  ? ("CHILD_WITH_SEAT" as const)
                  : ("ADULT" as const);
            return {
              firstName:
                p.firstName?.trim() ||
                (index === 0 ? "Primary Traveller" : `Traveller ${index + 1}`),
              lastName:
                p.lastName?.trim() ||
                (index === 0 ? "Guest" : lead?.lastName?.trim() || "Guest"),
              age:
                Number.isInteger(p.age) && p.age >= 0 && p.age <= 120
                  ? p.age
                  : slot.defaultAge,
              gender: p.gender || "Other",
              phone:
                (p.phone?.trim() ? p.phone : cleanPrimaryPhone)?.replace(
                  /[ ()-]/g,
                  "",
                ) || "",
              email: p.email?.trim() || undefined,
              documentType: p.documentType || undefined,
              documentReference: p.documentReference?.trim() || undefined,
              ...(seatName ? { seatName } : {}),
              seatType,
              categoryPriceId: categories.length ? selectedPlan?.id : undefined,
            };
          });
        })(),
        initialPayment:
          effectivePaymentMode === "LATER"
            ? undefined
            : {
                mode: effectivePaymentMode,
                amount:
                  effectivePaymentMode === "PARTIAL"
                    ? Number(paymentAmount)
                    : undefined,
                method: paymentMethod,
                reference:
                  [paymentReference.trim(), paymentNote.trim()]
                    .filter(Boolean)
                    .join(" · ") || undefined,
              },
      });
      setBooking(result);
      setHold(null);
      deleteLocalBookingDraft(activeDraftId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to confirm tour package booking",
      );
    } finally {
      setBusy(false);
    }
  }

  const renderTravellerFields = (
    p: BookingPassengerInput,
    index: number,
    isPrimary: boolean,
  ) => (
    <div className="record-form-grid">
      <label>
        <span className="field-caption">
          First name <span className="record-optional">(Optional)</span>
        </span>
        <input
          minLength={1}
          autoComplete="given-name"
          placeholder="e.g. Ramesh"
          value={p.firstName}
          onChange={(e) => updatePassenger(index, "firstName", e.target.value)}
        />
      </label>

      <label>
        <span className="field-caption">
          Last name <span className="record-optional">(Optional)</span>
        </span>
        <input
          minLength={1}
          autoComplete="family-name"
          placeholder="e.g. Kumar"
          value={p.lastName}
          onChange={(e) => updatePassenger(index, "lastName", e.target.value)}
        />
      </label>

      <label>
        <span className="field-caption">
          Phone number
          {isPrimary ? (
            <RequiredMark required />
          ) : (
            <span className="record-optional"> (Optional)</span>
          )}
        </span>
        <input
          type="tel"
          inputMode="numeric"
          maxLength={10}
          pattern={isPrimary ? "[0-9]{10}" : undefined}
          required={isPrimary}
          placeholder={
            isPrimary
              ? "9876543210"
              : `Uses primary (${passengers[0]?.phone || "phone"})`
          }
          value={p.phone}
          onChange={(e) =>
            updatePassenger(
              index,
              "phone",
              e.target.value.replace(/\D/g, "").slice(0, 10),
            )
          }
        />
      </label>

      <label>
        <span className="field-caption">
          Email <span className="record-optional">(Optional)</span>
        </span>
        <input
          type="email"
          placeholder="contact@example.com"
          value={p.email ?? ""}
          onChange={(e) => updatePassenger(index, "email", e.target.value)}
        />
      </label>

      <label>
        <span className="field-caption">
          Age <span className="record-optional">(Optional)</span>
        </span>
        <input
          type="number"
          min="0"
          max="120"
          placeholder="e.g. 28"
          value={typeof p.age === "number" && !Number.isNaN(p.age) ? p.age : ""}
          onChange={(e) =>
            updatePassenger(
              index,
              "age",
              e.target.value === "" ? NaN : Number(e.target.value),
            )
          }
        />
      </label>

      <label>
        <span className="field-caption">
          Gender <span className="record-optional">(Optional)</span>
        </span>
        <CustomSelect
          value={p.gender}
          onChange={(e) => updatePassenger(index, "gender", e.target.value)}
        >
          <option value="">Select gender (Optional)</option>
          <option>Female</option>
          <option>Male</option>
          <option>Other</option>
        </CustomSelect>
      </label>

      <label>
        <span className="field-caption">
          Document type <span className="record-optional">(Optional)</span>
        </span>
        <CustomSelect
          value={p.documentType ?? ""}
          onChange={(e) =>
            updatePassenger(index, "documentType", e.target.value)
          }
        >
          <option value="">No document</option>
          <option value="Aadhaar Card">Aadhaar Card</option>
          <option value="PAN Card">PAN Card</option>
          <option value="Passport">Passport</option>
          <option value="Voter ID">Voter ID</option>
          <option value="Driving Licence">Driving Licence</option>
          <option value="Other">Other</option>
        </CustomSelect>
      </label>

      <label>
        <span className="field-caption">
          Document number <span className="record-optional">(Optional)</span>
        </span>
        <input
          type="text"
          placeholder="e.g. 12-digit Aadhaar / 10-char PAN"
          value={p.documentReference ?? ""}
          onChange={(e) =>
            updatePassenger(index, "documentReference", e.target.value)
          }
        />
      </label>

      {/* Document Upload Area */}
      <div style={{ gridColumn: "1 / -1" }}>
        <span className="field-caption">
          Upload ID / Photo (Aadhaar, PAN, Passport — Optional)
        </span>
        <label className="tour-doc-upload-box">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Upload size={18} style={{ color: "var(--brand)" }} />
            <div>
              <span style={{ fontSize: "13px", fontWeight: 600 }}>
                Choose document file (JPG, PNG or PDF)
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: "11px",
                  color: "var(--muted)",
                }}
              >
                Stored securely with the booking record
              </span>
            </div>
          </div>
          {docFiles[index] ? (
            <span className="tour-doc-selected-pill">
              <Check size={14} /> {docFiles[index]}
            </span>
          ) : (
            <span className="tour-chip-btn">Browse file</span>
          )}
          <input
            type="file"
            accept="image/*,.pdf"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setDocFiles((prev) => ({
                  ...prev,
                  [index]: file.name,
                }));
                updatePassenger(
                  index,
                  "documentReference",
                  p.documentReference || file.name,
                );
                if (!p.documentType) {
                  updatePassenger(index, "documentType", "Aadhaar Card");
                }
              }
            }}
          />
        </label>
      </div>
    </div>
  );

  const pickupOptions = (() => {
    const depTimeLabel = selected?.departureTime
      ? new Intl.DateTimeFormat("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        }).format(new Date(selected.departureTime))
      : "06:00 AM";
    const routeStops =
      (
        selected?.route as {
          stops?: { name?: string | null; city?: string | null }[];
        } | null
      )?.stops
        ?.map((s) => (s.name || s.city || "").trim())
        .filter(Boolean) ?? [];
    const baseSource = selected?.route?.source?.trim() || "Main pickup point";
    const items = routeStops.length
      ? routeStops
      : [`${baseSource} · ${depTimeLabel}`, `${baseSource} Bus Stand`];
    return Array.from(new Set(items));
  })();
  const resolvedPickupPoint = pickupPoint || pickupOptions[0] || "";

  if (booking)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Ticket ready"
          description="Booking confirmed"
        />
        <TicketReadyView
          booking={booking}
          pickupPoint={resolvedPickupPoint}
          fallbackCategoryLabels={passengerSlots.map((slot) => slot.label)}
        />
      </>
    );

  const durationStr = !selected
    ? "—"
    : selected.durationDays
      ? `${selected.durationDays} Day${selected.durationDays === 1 ? "" : "s"}`
      : getTourDuration(
          selected.departureTime ?? selected.travelDate,
          selected.returnDate ?? selected.arrivalTime,
          selected.itinerary,
        );

  const flowSteps = [
    "Package",
    "Seats",
    "Travellers",
    "Fare",
    "Payment",
  ] as const;
  const currentFlowIndex = Math.min(4, step + 1);
  const packageTitle = selected
    ? selected.route?.name?.trim() ||
      `${selected.route?.source ?? ""} → ${selected.route?.destination ?? ""}`.trim() ||
      selected.tripCode
    : "No package selected";

  function handleCustomerNameChange(raw: string) {
    customerNameTouchedRef.current = raw.trim().length > 0;
    setCustomerNameInput(raw);
    if (!traveller1TouchedRef.current) {
      applyTravellerName(0, raw);
    }
  }

  function handleCustomerPhoneChange(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 10);
    setCustomerPhoneInput(digits);
    if (digits.length < 10) setReturningCustomer(null);
    const normalizedPhone = digits ? `+91${digits}` : "";
    updatePassenger(0, "phone", normalizedPhone);
  }

  function applyTravellerName(index: number, raw: string) {
    setTravellerNames((prev) => ({ ...prev, [index]: raw }));
    const parts = raw.trim().split(/\s+/).filter(Boolean);
    setPassengers((rows) =>
      rows.map((row, i) =>
        i === index
          ? {
              ...row,
              firstName: parts[0] ?? "",
              lastName: parts.slice(1).join(" "),
            }
          : row,
      ),
    );
  }

  function handleTravellerNameChange(index: number, raw: string) {
    if (index === 0) {
      traveller1TouchedRef.current = raw.trim().length > 0;
      if (!customerNameTouchedRef.current) {
        setCustomerNameInput(raw);
      }
    }
    applyTravellerName(index, raw);
  }

  const departureShort = selected
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: selected.departureTime ? "Asia/Kolkata" : "UTC",
      }).format(new Date(selected.departureTime ?? selected.travelDate))
    : "Not chosen";
  const nightsCount = !selected
    ? 0
    : Math.max(
        0,
        (selected.durationDays ??
          (() => {
            const s = new Date(selected.travelDate);
            const eRaw = selected.returnDate ?? selected.arrivalTime;
            if (!eRaw) return 1;
            const diff = Math.round(
              (new Date(eRaw).getTime() - s.getTime()) / 86400000,
            );
            return Math.max(1, diff + (selected.returnDate ? 1 : 0));
          })()) - 1,
      );
  const nightsLabel = !selected
    ? "Select on Step 1"
    : nightsCount === 0
      ? durationStr
      : `${nightsCount} ${nightsCount === 1 ? "night" : "nights"}`;

  const dateRangeShort = (() => {
    if (!selected) return "Not selected";
    const startRaw = selected.departureTime ?? selected.travelDate;
    const startDate = new Date(startRaw);
    const endRaw = selected.returnDate ?? selected.arrivalTime;
    const endDate = endRaw
      ? new Date(endRaw)
      : nightsCount > 0
        ? new Date(startDate.getTime() + nightsCount * 86400000)
        : null;
    if (!endDate || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return departureShort;
    }
    const tz = selected.departureTime ? "Asia/Kolkata" : "UTC";
    const startParts = new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: tz,
    }).formatToParts(startDate);
    const endParts = new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: tz,
    }).formatToParts(endDate);
    const sDay = startParts.find((p) => p.type === "day")?.value ?? "";
    const sMon = startParts.find((p) => p.type === "month")?.value ?? "";
    const eDay = endParts.find((p) => p.type === "day")?.value ?? "";
    const eMon = endParts.find((p) => p.type === "month")?.value ?? "";
    if (sMon && sMon === eMon) {
      return sDay === eDay ? `${sDay} ${sMon}` : `${sDay}–${eDay} ${sMon}`;
    }
    return `${sDay} ${sMon} – ${eDay} ${eMon}`.trim();
  })();

  const travellerSummaryText = AGE_GROUPS.filter((g) => ageCounts[g.key] > 0)
    .map((g) => {
      const count = ageCounts[g.key];
      const tag =
        count === 1 && g.key === "adult"
          ? "Adult"
          : count === 1 && g.key === "child"
            ? "Child"
            : g.label;
      return `${count} ${tag}`;
    })
    .join(", ");

  const stepHeading =
    step === 0
      ? "Select places"
      : step === 1
        ? "Traveller details"
        : step === 2
          ? "Review fare"
          : "Record payment";

  const bookingHeaderAndStepper = (
    <>
      <header className="new-booking-header">
        <div className="new-booking-title-group">
          <button
            type="button"
            className="new-booking-back-btn"
            aria-label={step === 0 ? "Back to packages" : "Previous step"}
            disabled={busy}
            onClick={() => {
              if (step === 0) void cancel();
              else if (step === 1) returnToPlacesStep();
              else if (step === 2) goToStep(1);
              else goToStep(2);
            }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <div>
            <h1>
              <Translate text={stepHeading} />
            </h1>
            <p className="new-booking-subtitle">
              {step === 1 ? (
                <>
                  {quantity}{" "}
                  <Translate
                    text={quantity === 1 ? "traveller" : "travellers"}
                  />
                </>
              ) : step === 2 ? (
                <Translate text="Everything look right?" />
              ) : step === 3 ? (
                <Translate text="How and how much was received?" />
              ) : (
                <>
                  {packageTitle} · {departureShort} · {nightsLabel}
                </>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="new-booking-cancel-btn"
          disabled={busy}
          onClick={() => void cancel()}
        >
          <X size={14} aria-hidden="true" />
          <span>
            <Translate text="Cancel" />
          </span>
        </button>
      </header>

      <nav className="new-booking-stepper" aria-label="Booking progress">
        <ol className="new-booking-step-list">
          {flowSteps.map((label, idx) => {
            const done = idx < currentFlowIndex;
            const active = idx === currentFlowIndex;
            return (
              <li
                key={label}
                className={`new-booking-step ${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
                aria-current={active ? "step" : undefined}
              >
                <button
                  type="button"
                  className="new-booking-step-btn"
                  disabled={busy}
                  onClick={() => {
                    if (idx === 0) exitToPackages();
                    else goToStep((idx - 1) as 0 | 1 | 2 | 3);
                  }}
                >
                  <span className="new-booking-step-badge" aria-hidden="true">
                    {done ? <Check size={12} strokeWidth={3} /> : idx + 1}
                  </span>
                  <span className="new-booking-step-label">
                    <Translate text={label} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <FormError message={error} />
    </>
  );

  return (
    <div ref={panelRef} className="new-booking-page step-form-panel">
      <PageHeader
        eyebrow="BOOKING DESK"
        title="New booking"
        description={
          selected
            ? `${packageTitle} · ${selected.route?.source ?? ""} → ${selected.route?.destination ?? ""}`
            : "Preview booking steps or pick a tour package in Step 1"
        }
      />

      {/* STEP 2 OF 5: Select places */}
      {step === 0 && (
        <ValidatedForm key={step} onSubmit={submitStep}>
          <div className="places-step-layout">
            <div className="places-left-col">
              {bookingHeaderAndStepper}

              <div className="places-hold-banner" role="status">
                <Clock size={16} aria-hidden="true" />
                {hold ? (
                  <span>
                    {seatQuantity} {seatQuantity === 1 ? "seat" : "seats"} held
                    {ageCounts.infant > 0
                      ? ` + ${ageCounts.infant} child without seat`
                      : ""}{" "}
                    for 10 minutes · Time left{" "}
                    <strong role="timer" aria-live="off">
                      {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                      {String(secondsLeft % 60).padStart(2, "0")}
                    </strong>
                  </span>
                ) : (
                  <span>
                    {seatQuantity > 0
                      ? `${seatQuantity} ${seatQuantity === 1 ? "seat" : "seats"} selected${ageCounts.infant > 0 ? ` + ${ageCounts.infant} child without seat` : ""} — held for 10 minutes once you continue`
                      : "Add at least one Adult or Child with seat to reserve seats"}
                    {availablePlaces != null
                      ? ` · ${availablePlaces} left`
                      : ""}
                  </span>
                )}
              </div>
              <section
                className="places-category-card"
                aria-labelledby="places-categories-heading"
              >
                <h2
                  id="places-categories-heading"
                  className="places-section-title"
                >
                  Travellers
                </h2>
                <div className="places-age-cards-grid">
                  {AGE_GROUPS.map((group) => {
                    const count = ageCounts[group.key];
                    return (
                      <div className="places-age-card" key={group.key}>
                        <div className="places-age-card-head">
                          <strong>{group.label}</strong>
                          <span>
                            {group.key === "child"
                              ? `With seat · ${childWithSeatRate}%`
                              : group.key === "infant"
                                ? `No seat · ${childWithoutSeatRate}%`
                                : "12+ yrs · 100%"}
                          </span>
                        </div>
                        <div
                          className="places-counter"
                          aria-label={`${group.label} count`}
                        >
                          <button
                            type="button"
                            className="places-counter-btn is-minus"
                            disabled={count === 0 || busy}
                            onClick={() => changeAgeCount(group.key, -1)}
                            aria-label={`Remove one ${group.label}`}
                          >
                            <Minus size={15} aria-hidden="true" />
                          </button>
                          <output
                            className="places-counter-value"
                            aria-live="polite"
                          >
                            {count}
                          </output>
                          <button
                            type="button"
                            className="places-counter-btn is-plus"
                            disabled={
                              busy ||
                              (group.key !== "infant" &&
                                availablePlaces != null &&
                                seatQuantity >= availablePlaces)
                            }
                            onClick={() => changeAgeCount(group.key, 1)}
                            aria-label={`Add one ${group.label}`}
                          >
                            <Plus size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {availablePlaces != null && (
                  <p className="places-availability-note">
                    {availablePlaces}{" "}
                    {availablePlaces === 1 ? "place" : "places"} available for
                    this departure
                  </p>
                )}
              </section>

              <section
                className="places-plan-card"
                aria-labelledby="places-plans-heading"
              >
                <div className="places-plan-header">
                  <h2
                    id="places-plans-heading"
                    className="places-section-title"
                  >
                    Select a plan
                  </h2>
                  {selected ? (
                    selectedPlan ? (
                      <span className="places-plan-selected-note">
                        Selected: {selectedPlan.label}
                      </span>
                    ) : (
                      <span className="places-availability-note">
                        Click a plan to select
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      className="places-pick-package-btn"
                      onClick={exitToPackages}
                    >
                      Select package (Step 1) →
                    </button>
                  )}
                </div>
                <div
                  className="places-plan-grid"
                  role="radiogroup"
                  aria-label="Tour plans"
                >
                  {pricingRows.map((plan) => {
                    const isSelected = selectedPlan?.id === plan.id;
                    const unitFare = Number(plan.amount);
                    const { net: planNet } = calculatePlanTotals(unitFare);
                    const acTag =
                      plan.busType === "AC"
                        ? "AC"
                        : plan.busType === "NON_AC"
                          ? "Non-AC"
                          : null;
                    const seatTag =
                      plan.seatType === "SLEEPER"
                        ? "Sleeper"
                        : plan.seatType === "SEATER"
                          ? "Seater"
                          : null;

                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={cn(
                          "places-plan-option",
                          isSelected && "is-selected",
                        )}
                        onClick={() => setSelectedPlanId(plan.id)}
                      >
                        <div className="places-plan-row-left">
                          <span
                            className="places-plan-check"
                            aria-hidden="true"
                          >
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </span>
                          <div className="places-plan-meta">
                            <div className="places-plan-title-line">
                              <strong className="places-plan-title">
                                {plan.label}
                              </strong>
                              <div className="places-plan-badges">
                                {acTag && (
                                  <span className="places-plan-badge is-ac">
                                    {acTag}
                                  </span>
                                )}
                                {seatTag && (
                                  <span className="places-plan-badge is-seat">
                                    {seatTag}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="places-plan-rate">
                              ₹{unitFare.toLocaleString("en-IN")} per traveller
                            </span>
                          </div>
                        </div>
                        <div className="places-plan-total">
                          <span>
                            Total ({Math.max(1, seatQuantity)}{" "}
                            {seatQuantity === 1 ? "seat" : "seats"}
                            {ageCounts.infant > 0
                              ? ` · +${ageCounts.infant} free`
                              : ""}
                            )
                          </span>
                          <strong>
                            ₹
                            {(seatQuantity > 0
                              ? planNet
                              : unitFare
                            ).toLocaleString("en-IN")}
                          </strong>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {seatSelectionActive && (
                <section
                  className="places-plan-card booking-seat-card"
                  aria-labelledby="places-seats-heading"
                >
                  <div className="places-plan-header">
                    <div>
                      <h2
                        id="places-seats-heading"
                        className="places-section-title"
                      >
                        Select seats
                      </h2>
                      <p className="places-availability-note">
                        {assignedBus
                          ? `${assignedBus.busNumber} · ${seatLayoutBusType.replaceAll("_", " ")}`
                          : `${seatLayoutTotal} seats`}
                        {" · "}Choose {seatQuantity}{" "}
                        {seatQuantity === 1 ? "seat" : "seats"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "booking-seat-count-pill",
                        selectedSeats.length === seatQuantity && "is-complete",
                      )}
                    >
                      {selectedSeats.length} / {seatQuantity} selected
                    </span>
                  </div>

                  <div className="booking-seat-legend">
                    <span className="booking-seat-legend-item">
                      <span
                        className="booking-seat-swatch"
                        aria-hidden="true"
                      />
                      Available
                    </span>
                    <span className="booking-seat-legend-item">
                      <span
                        className="booking-seat-swatch is-selected"
                        aria-hidden="true"
                      />
                      Selected
                    </span>
                    <span className="booking-seat-legend-item">
                      <span
                        className="booking-seat-swatch is-booked"
                        aria-hidden="true"
                      />
                      Booked
                    </span>
                    {hasFemaleRuleSeats && (
                      <span className="booking-seat-legend-item">
                        <span
                          className="booking-seat-swatch is-female"
                          aria-hidden="true"
                        />
                        Female only
                      </span>
                    )}
                    {hasSeniorRuleSeats && (
                      <span className="booking-seat-legend-item">
                        <span
                          className="booking-seat-swatch is-senior"
                          aria-hidden="true"
                        />
                        Senior citizen
                      </span>
                    )}
                    {hasDisabledRuleSeats && (
                      <span className="booking-seat-legend-item">
                        <span
                          className="booking-seat-swatch is-unavailable"
                          aria-hidden="true"
                        />
                        Unavailable
                      </span>
                    )}
                  </div>

                  <div className="booking-seat-decks">
                    {[
                      {
                        label: upperSeatRows.length
                          ? "Lower deck"
                          : "Seat layout",
                        rows: lowerSeatRows,
                        showDriver: true,
                      },
                      ...(upperSeatRows.length
                        ? [
                            {
                              label: "Upper deck",
                              rows: upperSeatRows,
                              showDriver: false,
                            },
                          ]
                        : []),
                    ].map((deck) => (
                      <div key={deck.label} className="booking-seat-deck">
                        <div className="booking-seat-deck-head">
                          <span>{deck.label}</span>
                          {deck.showDriver && (
                            <span className="booking-seat-driver">Driver</span>
                          )}
                        </div>
                        <div className="booking-seat-rows">
                          {deck.rows.map((row, rowIndex) => (
                            <div key={rowIndex} className="booking-seat-row">
                              <div className="booking-seat-side">
                                {row.left.map((slot) => {
                                  const isBooked = bookedSeatSet.has(slot.code);
                                  const rule =
                                    seatConfig.seatRules[slot.code] ?? "ALL";
                                  const isUnavailable = rule === "DISABLED";
                                  const isFemaleOnly = rule === "FEMALE";
                                  const isSeniorOnly = rule === "SENIOR";
                                  const isSelected = selectedSeats.includes(
                                    slot.code,
                                  );
                                  return (
                                    <button
                                      key={slot.code}
                                      type="button"
                                      disabled={
                                        isBooked || isUnavailable || busy
                                      }
                                      title={
                                        isBooked
                                          ? `${slot.code} · Booked`
                                          : isUnavailable
                                            ? `${slot.code} · Unavailable`
                                            : isFemaleOnly
                                              ? `${slot.code} · Female only`
                                              : isSeniorOnly
                                                ? `${slot.code} · Senior citizen`
                                                : slot.code
                                      }
                                      className={cn(
                                        "booking-seat-btn",
                                        slot.sleeper && "is-sleeper",
                                        isFemaleOnly &&
                                          !isSelected &&
                                          !isBooked &&
                                          "is-female",
                                        isSeniorOnly &&
                                          !isSelected &&
                                          !isBooked &&
                                          "is-senior",
                                        isSelected && "is-selected",
                                        isBooked && "is-booked",
                                        isUnavailable && "is-unavailable",
                                      )}
                                      aria-pressed={isSelected}
                                      onClick={() =>
                                        setSelectedSeats((prev) => {
                                          if (prev.includes(slot.code)) {
                                            return prev.filter(
                                              (s) => s !== slot.code,
                                            );
                                          }
                                          if (prev.length >= seatQuantity) {
                                            return [
                                              ...prev.slice(1),
                                              slot.code,
                                            ];
                                          }
                                          return [...prev, slot.code];
                                        })
                                      }
                                    >
                                      {isUnavailable ? (
                                        <Ban size={13} aria-hidden="true" />
                                      ) : isFemaleOnly ? (
                                        <Venus size={13} aria-hidden="true" />
                                      ) : isSeniorOnly ? (
                                        <Accessibility
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      ) : slot.sleeper ? (
                                        <BedDouble
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Armchair
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>{slot.code}</span>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="booking-seat-side">
                                {row.right.map((slot) => {
                                  const isBooked = bookedSeatSet.has(slot.code);
                                  const rule =
                                    seatConfig.seatRules[slot.code] ?? "ALL";
                                  const isUnavailable = rule === "DISABLED";
                                  const isFemaleOnly = rule === "FEMALE";
                                  const isSeniorOnly = rule === "SENIOR";
                                  const isSelected = selectedSeats.includes(
                                    slot.code,
                                  );
                                  return (
                                    <button
                                      key={slot.code}
                                      type="button"
                                      disabled={
                                        isBooked || isUnavailable || busy
                                      }
                                      title={
                                        isBooked
                                          ? `${slot.code} · Booked`
                                          : isUnavailable
                                            ? `${slot.code} · Unavailable`
                                            : isFemaleOnly
                                              ? `${slot.code} · Female only`
                                              : isSeniorOnly
                                                ? `${slot.code} · Senior citizen`
                                                : slot.code
                                      }
                                      className={cn(
                                        "booking-seat-btn",
                                        slot.sleeper && "is-sleeper",
                                        isFemaleOnly &&
                                          !isSelected &&
                                          !isBooked &&
                                          "is-female",
                                        isSeniorOnly &&
                                          !isSelected &&
                                          !isBooked &&
                                          "is-senior",
                                        isSelected && "is-selected",
                                        isBooked && "is-booked",
                                        isUnavailable && "is-unavailable",
                                      )}
                                      aria-pressed={isSelected}
                                      onClick={() =>
                                        setSelectedSeats((prev) => {
                                          if (prev.includes(slot.code)) {
                                            return prev.filter(
                                              (s) => s !== slot.code,
                                            );
                                          }
                                          if (prev.length >= seatQuantity) {
                                            return [
                                              ...prev.slice(1),
                                              slot.code,
                                            ];
                                          }
                                          return [...prev, slot.code];
                                        })
                                      }
                                    >
                                      {isUnavailable ? (
                                        <Ban size={13} aria-hidden="true" />
                                      ) : isFemaleOnly ? (
                                        <Venus size={13} aria-hidden="true" />
                                      ) : isSeniorOnly ? (
                                        <Accessibility
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      ) : slot.sleeper ? (
                                        <BedDouble
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Armchair
                                          size={13}
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>{slot.code}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {selected && (
                <details className="places-itinerary-details">
                  <summary>
                    <span>View tour route &amp; itinerary</span>
                    <span className="places-itinerary-badge">
                      {selected.route?.source ?? ""} →{" "}
                      {selected.route?.destination ?? ""}
                    </span>
                  </summary>
                  <div className="places-itinerary-body">
                    {totalCapacity != null &&
                      totalCapacity > 0 &&
                      availablePlaces != null && (
                        <div className="tour-capacity-indicator">
                          <Users size={16} />
                          <span>
                            <strong>{availablePlaces}</strong> of{" "}
                            {totalCapacity} places available
                          </span>
                          <div className="tour-capacity-bar-wrap">
                            <div
                              className={cn(
                                "tour-capacity-bar-fill",
                                availablePlaces <= 5 && "urgent",
                              )}
                              style={{
                                width: `${Math.min(100, Math.round((availablePlaces / totalCapacity) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    {(selected.itinerary ?? []).length > 0 && (
                      <div className="tour-timeline">
                        {selected.itinerary?.map((stop) => (
                          <div
                            key={stop.id ?? stop.sequence}
                            className="tour-timeline-node"
                          >
                            <span className="tour-timeline-dot" />
                            <div className="tour-timeline-header-row">
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                }}
                              >
                                <span className="tour-day-pill">
                                  Day{" "}
                                  {stop.dayNumber ??
                                    tourDay(
                                      selected.departureTime ??
                                        selected.travelDate,
                                      stop.visitDate ?? stop.arrivalTime ?? "",
                                    )}
                                </span>
                                <strong className="tour-node-place">
                                  <MapPin
                                    size={14}
                                    style={{
                                      display: "inline",
                                      marginRight: "4px",
                                      color: "var(--brand)",
                                    }}
                                  />
                                  {stop.title ||
                                    stop.place ||
                                    stop.kind ||
                                    "Schedule item"}
                                </strong>
                              </div>
                            </div>
                            {stop.notes && (
                              <p className="tour-node-notes">{stop.notes}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>

            <aside className="places-summary-card" aria-label="Fare summary">
              <h2>Summary</h2>
              <div className="places-summary-lines">
                {seatQuantity === 0 ? (
                  <p className="places-summary-empty">
                    Add at least one Adult or Child to continue.
                  </p>
                ) : (
                  <>
                    <div className="places-summary-line">
                      <span>Travellers</span>
                      <strong>{travellerSummaryText}</strong>
                    </div>
                    {seatSelectionActive && (
                      <div className="places-summary-line">
                        <span>Seats</span>
                        <strong>
                          {selectedSeats.length > 0
                            ? selectedSeats.join(", ")
                            : `Select ${seatQuantity}`}
                        </strong>
                      </div>
                    )}
                    <div className="places-summary-line">
                      <span>
                        {selectedPlan ? (
                          <>
                            {selectedPlan.label} ({seatQuantity} ×{" "}
                            <strong style={{ fontWeight: 600 }}>
                              ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                            </strong>
                            )
                          </>
                        ) : (
                          "Plan (not selected)"
                        )}
                      </span>
                      <strong>
                        ₹{selectedPlan ? base.toLocaleString("en-IN") : "0"}
                      </strong>
                    </div>
                    {selectedPlan && ageCounts.adult > 0 && (
                      <div className="places-summary-line">
                        <span>
                          Adult ({ageCounts.adult} ×{" "}
                          <strong style={{ fontWeight: 600 }}>
                            ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                          </strong>
                          )
                        </span>
                        <strong>
                          ₹
                          {(
                            ageCounts.adult * selectedPlanUnitFare
                          ).toLocaleString("en-IN")}
                        </strong>
                      </div>
                    )}
                    {selectedPlan && ageCounts.child > 0 && (
                      <div className="places-summary-line">
                        <span>
                          Children with seat ({ageCounts.child} ×{" "}
                          <strong style={{ fontWeight: 600 }}>
                            ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                          </strong>
                          ) ({childWithSeatRate}%)
                        </span>
                        <strong>₹{childNet.toLocaleString("en-IN")}</strong>
                      </div>
                    )}
                    {selectedPlan && ageCounts.infant > 0 && (
                      <div className="places-summary-line">
                        <span>
                          Children without seat ({ageCounts.infant} ×{" "}
                          <strong style={{ fontWeight: 600 }}>
                            ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                          </strong>
                          ) ({childWithoutSeatRate}%)
                        </span>
                        <strong>
                          {childWithoutSeatTotal > 0
                            ? `₹${childWithoutSeatTotal.toLocaleString("en-IN")}`
                            : "Free"}
                        </strong>
                      </div>
                    )}
                    {otherConfiguredDiscount > 0 && (
                      <div className="places-summary-line is-saving">
                        <span>
                          {applyDiscount && discountMode === "COUPLE" ? (
                            <>
                              Couple discount
                              {coupleDiscountRule && (
                                <small
                                  style={{
                                    marginLeft: 6,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: "#15803d",
                                  }}
                                >
                                  {coupleDiscountRule.amountType ===
                                  "PERCENTAGE"
                                    ? `${Number(coupleDiscountRule.amount)}% OFF`
                                    : `₹${Number(coupleDiscountRule.amount).toLocaleString("en-IN")} OFF`}
                                </small>
                              )}
                            </>
                          ) : (
                            "Package discount"
                          )}
                        </span>
                        <strong>
                          −₹{otherConfiguredDiscount.toLocaleString("en-IN")}
                        </strong>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="places-summary-total">
                <span>Total</span>
                <strong>
                  ₹{(base - configuredDiscount).toLocaleString("en-IN")}
                </strong>
              </div>

              <button
                type="submit"
                className="places-next-cta"
                disabled={
                  busy ||
                  (Boolean(selected) &&
                    availablePlaces != null &&
                    availablePlaces < 1)
                }
              >
                {busy ? (
                  <span>Holding places…</span>
                ) : (
                  <>
                    <span>Next: Travellers</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            </aside>
          </div>
        </ValidatedForm>
      )}

      {/* STEP 3 OF 5: Traveller details */}
      {step === 1 && (
        <ValidatedForm key={step} onSubmit={submitStep}>
          <div className="places-step-layout">
            <div className="places-left-col">
              {bookingHeaderAndStepper}

              <section
                className="traveller-card"
                aria-labelledby="traveller-contact-heading"
              >
                <h2 id="traveller-contact-heading" className="sr-only">
                  Customer contact and pickup details
                </h2>

                <div className="traveller-two-col">
                  <div className="traveller-field-group">
                    <label htmlFor="traveller-customer-name">
                      Customer name <RequiredMark required />
                    </label>
                    <input
                      id="traveller-customer-name"
                      type="text"
                      maxLength={120}
                      autoComplete="name"
                      placeholder="e.g. Rahul Patel"
                      value={customerNameInput}
                      onChange={(e) => handleCustomerNameChange(e.target.value)}
                    />
                  </div>

                  <div className="traveller-field-group">
                    <label htmlFor="traveller-customer-phone">
                      Primary phone <RequiredMark required />
                    </label>
                    <div
                      className={cn(
                        "traveller-phone-box",
                        isPhoneValid && "is-valid",
                      )}
                    >
                      <span className="traveller-phone-prefix">+91</span>
                      <input
                        id="traveller-customer-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="[0-9]{10}"
                        autoComplete="tel-national"
                        placeholder="9898022610"
                        value={customerPhoneInput}
                        onChange={(e) =>
                          handleCustomerPhoneChange(e.target.value)
                        }
                      />
                      {isPhoneValid && (
                        <span
                          className="traveller-phone-check"
                          aria-hidden="true"
                        >
                          <Check size={15} strokeWidth={2.6} />
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="traveller-two-col">
                  <div className="traveller-field-group">
                    <label htmlFor="traveller-alternate-phone">
                      Alternate phone <RequiredMark required />
                    </label>
                    <div
                      className={cn(
                        "traveller-phone-box",
                        isAltPhoneValid && "is-valid",
                      )}
                    >
                      <span className="traveller-phone-prefix">+91</span>
                      <input
                        id="traveller-alternate-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="[0-9]{10}"
                        autoComplete="tel-national"
                        placeholder="Second 10-digit number"
                        value={alternatePhoneInput}
                        onChange={(e) =>
                          setAlternatePhoneInput(
                            e.target.value.replace(/\D/g, "").slice(0, 10),
                          )
                        }
                      />
                      {isAltPhoneValid && (
                        <span
                          className="traveller-phone-check"
                          aria-hidden="true"
                        >
                          <Check size={15} strokeWidth={2.6} />
                        </span>
                      )}
                    </div>
                    {isAltPhoneSameAsPrimary && (
                      <small style={{ color: "#b91c1c", fontSize: 12 }}>
                        Enter a different phone number from the primary phone.
                      </small>
                    )}
                  </div>
                </div>

                {returningCustomer && (
                  <div className="traveller-returning-banner" role="status">
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                    <span>
                      Returning customer — saved name filled in, you can edit
                    </span>
                  </div>
                )}

                <div className="traveller-two-col">
                  <div className="traveller-field-group">
                    <label htmlFor="traveller-pickup-point">
                      Pickup point{" "}
                      <span className="traveller-optional-text">
                        (optional)
                      </span>
                    </label>
                    <CustomSelect
                      id="traveller-pickup-point"
                      value={resolvedPickupPoint}
                      onChange={(e) => setPickupPoint(e.target.value)}
                    >
                      {pickupOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </CustomSelect>
                  </div>

                  <div className="traveller-field-group">
                    <label htmlFor="traveller-special-note">
                      Special note{" "}
                      <span className="traveller-optional-text">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="traveller-special-note"
                      type="text"
                      placeholder="e.g. Vegetarian meal"
                      value={specialNote}
                      onChange={(e) => setSpecialNote(e.target.value)}
                    />
                  </div>
                </div>
              </section>

              {passengers.length === 0 ? (
                <section className="traveller-card booking-empty-step-card">
                  <p>No travellers added yet (0 selected).</p>
                  <button
                    type="button"
                    className="places-pick-package-btn"
                    onClick={() => goToStep(0)}
                  >
                    Go to Step 2: Select seats →
                  </button>
                </section>
              ) : (
                passengers.map((p, index) => {
                  const slot = passengerSlots[index] ?? AGE_GROUPS[0];
                  const fullNameValue =
                    travellerNames[index] ??
                    [p.firstName, p.lastName].filter(Boolean).join(" ");
                  const hasInvalidAge =
                    typeof p.age === "number" &&
                    !Number.isNaN(p.age) &&
                    (!Number.isInteger(p.age) ||
                      p.age < slot.minAge ||
                      p.age > slot.maxAge);
                  const ageErrorText = hasInvalidAge
                    ? slot.maxAge === 120
                      ? `Minimum age is ${slot.minAge} yrs`
                      : `Enter ${slot.minAge}–${slot.maxAge} yrs`
                    : "";
                  const docFieldId = `traveller-doc-${index}`;
                  const nameFieldId = `traveller-name-${index}`;
                  const ageFieldId = `traveller-age-${index}`;

                  return (
                    <section
                      key={index}
                      className="traveller-card"
                      aria-labelledby={`traveller-card-heading-${index}`}
                    >
                      <div className="traveller-card-head">
                        <span className="traveller-age-pill">{slot.label}</span>
                        <h2
                          id={`traveller-card-heading-${index}`}
                          data-step-heading={index === 0 ? true : undefined}
                        >
                          Traveller {index + 1}
                        </h2>
                      </div>

                      <div className="traveller-two-col">
                        <div className="traveller-field-group">
                          <label htmlFor={nameFieldId}>
                            Name{" "}
                            {index === 0 ? (
                              <RequiredMark required />
                            ) : (
                              <span className="traveller-optional-text">
                                (optional)
                              </span>
                            )}
                          </label>
                          <input
                            id={nameFieldId}
                            type="text"
                            autoComplete={index === 0 ? "name" : "off"}
                            placeholder="Full name"
                            value={fullNameValue}
                            onChange={(e) =>
                              handleTravellerNameChange(index, e.target.value)
                            }
                          />
                        </div>

                        <div className="traveller-field-group">
                          <label htmlFor={ageFieldId}>
                            Age{" "}
                            <span className="traveller-optional-text">
                              (
                              {slot.key === "child"
                                ? `With seat · ${childWithSeatRate}%`
                                : slot.key === "infant"
                                  ? `No seat · ${childWithoutSeatRate}%`
                                  : `${slot.rangeHint} · 100%`}
                              {index > 0 ? ", optional" : ""})
                            </span>
                            {index === 0 && <RequiredMark required />}
                          </label>
                          <input
                            id={ageFieldId}
                            type="number"
                            min={slot.minAge}
                            max={slot.maxAge}
                            aria-invalid={hasInvalidAge || undefined}
                            className={cn(hasInvalidAge && "is-invalid")}
                            placeholder={`e.g. ${slot.defaultAge}`}
                            value={
                              typeof p.age === "number" && !Number.isNaN(p.age)
                                ? p.age
                                : ""
                            }
                            onChange={(e) =>
                              updatePassenger(
                                index,
                                "age",
                                e.target.value === ""
                                  ? NaN
                                  : Number(e.target.value),
                              )
                            }
                          />
                          {ageErrorText && (
                            <span
                              className="traveller-field-error"
                              role="alert"
                            >
                              {ageErrorText}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="traveller-field-group">
                        <span className="traveller-label-text">Gender</span>
                        <div
                          className="traveller-gender-group"
                          role="group"
                          aria-label={`Traveller ${index + 1} gender`}
                        >
                          {(["Male", "Female"] as const).map((genderOption) => {
                            const selectedGender = p.gender === genderOption;
                            return (
                              <button
                                key={genderOption}
                                type="button"
                                aria-pressed={selectedGender}
                                className={cn(
                                  "traveller-gender-btn",
                                  selectedGender && "is-selected",
                                )}
                                onClick={() =>
                                  updatePassenger(
                                    index,
                                    "gender",
                                    selectedGender ? "" : genderOption,
                                  )
                                }
                              >
                                {genderOption}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="traveller-field-group">
                        <label htmlFor={docFieldId}>
                          ID proof number{" "}
                          <span className="traveller-optional-text">
                            (optional)
                          </span>
                        </label>
                        <input
                          id={docFieldId}
                          type="text"
                          placeholder="Aadhaar / Passport"
                          value={p.documentReference ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            updatePassenger(index, "documentReference", val);
                            if (val.trim() && !p.documentType) {
                              updatePassenger(
                                index,
                                "documentType",
                                "Aadhaar Card",
                              );
                            }
                          }}
                        />
                      </div>
                    </section>
                  );
                })
              )}
            </div>

            <aside
              className="places-summary-card traveller-summary-card"
              aria-label="Booking summary"
            >
              <div className="traveller-summary-head">
                <h2>{packageTitle}</h2>
                <p>
                  {departureShort} · {nightsLabel}
                </p>
              </div>

              <div className="places-summary-total traveller-summary-total">
                <span>Total</span>
                <strong>₹{base.toLocaleString("en-IN")}</strong>
              </div>

              <div className="traveller-summary-actions">
                <button
                  type="submit"
                  className="places-next-cta"
                  disabled={busy}
                >
                  <span>Next: Review fare</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="places-back-cta"
                  disabled={busy}
                  onClick={returnToPlacesStep}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Back: Places</span>
                </button>
              </div>
            </aside>
          </div>
        </ValidatedForm>
      )}

      {/* STEP 4 OF 5: Review fare */}
      {step === 2 && (
        <ValidatedForm key={step} onSubmit={submitStep}>
          <div className="places-step-layout">
            <div className="places-left-col">
              {bookingHeaderAndStepper}

              <section
                className="review-card"
                aria-labelledby="review-package-heading"
              >
                <div className="review-card-head">
                  <h2 id="review-package-heading" data-step-heading>
                    Package
                  </h2>
                  <button
                    type="button"
                    className="review-change-btn"
                    onClick={() => {
                      if (hold) void releaseTourHold(hold.holdToken);
                      setHold(null);
                      onBack();
                    }}
                  >
                    Change
                  </button>
                </div>

                <dl className="review-package-grid">
                  <div>
                    <dt>Tour package</dt>
                    <dd>{packageTitle}</dd>
                  </div>
                  <div>
                    <dt>Dates</dt>
                    <dd>{dateRangeShort}</dd>
                  </div>
                  <div>
                    <dt>Travellers</dt>
                    <dd>{travellerSummaryText || `${quantity}`}</dd>
                  </div>
                  <div>
                    <dt>Plan</dt>
                    <dd>{selectedPlan?.label || "Not selected"}</dd>
                  </div>
                  <div className="review-grid-full">
                    <dt>Pickup</dt>
                    <dd>{resolvedPickupPoint}</dd>
                  </div>
                  {specialNote.trim() && (
                    <div className="review-grid-full">
                      <dt>Special note</dt>
                      <dd>{specialNote.trim()}</dd>
                    </div>
                  )}
                </dl>
              </section>

              <section
                className="review-card"
                aria-labelledby="review-travellers-heading"
              >
                <div className="review-card-head">
                  <h2 id="review-travellers-heading">Travellers</h2>
                  <button
                    type="button"
                    className="review-change-btn"
                    onClick={() => goToStep(1)}
                  >
                    Edit
                  </button>
                </div>

                <div className="review-table-scroll">
                  <table className="review-travellers-table">
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Age</th>
                        <th scope="col">Category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {passengers.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="review-table-empty">
                            No travellers added yet (0).
                          </td>
                        </tr>
                      ) : (
                        passengers.map((p, index) => {
                          const fullName =
                            travellerNames[index]?.trim() ||
                            [p.firstName, p.lastName]
                              .filter(Boolean)
                              .join(" ") ||
                            `Traveller ${index + 1}`;
                          const slot = passengerSlots[index] ?? AGE_GROUPS[0];
                          const ageVal =
                            typeof p.age === "number" && !Number.isNaN(p.age)
                              ? p.age
                              : slot.defaultAge;
                          return (
                            <tr key={index}>
                              <td className="review-cell-name">{fullName}</td>
                              <td data-label="Age">{ageVal}</td>
                              <td data-label="Category">{slot.label}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <aside
              className="places-summary-card review-fare-card"
              aria-label="Fare breakdown"
            >
              <h2>Fare breakdown</h2>
              <div className="places-summary-lines">
                <div className="places-summary-line">
                  <span>
                    {selectedPlan ? (
                      <>
                        {selectedPlan.label} ({seatQuantity} ×{" "}
                        <strong style={{ fontWeight: 600 }}>
                          ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                        </strong>
                        )
                      </>
                    ) : (
                      "Plan (not selected)"
                    )}
                  </span>
                  <strong>
                    ₹{selectedPlan ? base.toLocaleString("en-IN") : "0"}
                  </strong>
                </div>
                {selectedPlan && ageCounts.adult > 0 && (
                  <div className="places-summary-line">
                    <span>
                      Adult ({ageCounts.adult} ×{" "}
                      <strong style={{ fontWeight: 600 }}>
                        ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                      </strong>
                      )
                    </span>
                    <strong>
                      ₹
                      {(ageCounts.adult * selectedPlanUnitFare).toLocaleString(
                        "en-IN",
                      )}
                    </strong>
                  </div>
                )}
                {selectedPlan && ageCounts.child > 0 && (
                  <div className="places-summary-line">
                    <span>
                      Children with seat ({ageCounts.child} ×{" "}
                      <strong style={{ fontWeight: 600 }}>
                        ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                      </strong>
                      ) ({childWithSeatRate}%)
                    </span>
                    <strong>₹{childNet.toLocaleString("en-IN")}</strong>
                  </div>
                )}
                {selectedPlan && ageCounts.infant > 0 && (
                  <div className="places-summary-line">
                    <span>
                      Children without seat ({ageCounts.infant} ×{" "}
                      <strong style={{ fontWeight: 600 }}>
                        ₹{selectedPlanUnitFare.toLocaleString("en-IN")}
                      </strong>
                      ) ({childWithoutSeatRate}%)
                    </span>
                    <strong>
                      {childWithoutSeatTotal > 0
                        ? `₹${childWithoutSeatTotal.toLocaleString("en-IN")}`
                        : "Free"}
                    </strong>
                  </div>
                )}

                {otherConfiguredDiscount > 0 && (
                  <div className="places-summary-line is-saving">
                    <span>
                      {applyDiscount && discountMode === "COUPLE" ? (
                        <>
                          Couple discount
                          {coupleDiscountRule && (
                            <small
                              style={{
                                marginLeft: 6,
                                fontSize: 11,
                                fontWeight: 600,
                                color: "#15803d",
                              }}
                            >
                              {coupleDiscountRule.amountType === "PERCENTAGE"
                                ? `${Number(coupleDiscountRule.amount)}% OFF`
                                : `₹${Number(coupleDiscountRule.amount).toLocaleString("en-IN")} OFF`}
                            </small>
                          )}
                        </>
                      ) : appliedCoupon ? (
                        <>
                          Coupon ({appliedCoupon})
                          <small
                            style={{
                              marginLeft: 6,
                              fontSize: 11,
                              fontWeight: 600,
                              color: "#15803d",
                            }}
                          >
                            {(() => {
                              const couponRule = customCoupons.find(
                                (c) =>
                                  c.label.trim().toLowerCase() ===
                                  appliedCoupon.trim().toLowerCase(),
                              );
                              if (!couponRule) return "";
                              return couponRule.amountType === "PERCENTAGE"
                                ? `${Number(couponRule.amount)}% OFF`
                                : `₹${Number(couponRule.amount).toLocaleString("en-IN")} OFF`;
                            })()}
                          </small>
                        </>
                      ) : (
                        "Package discount"
                      )}
                    </span>
                    <strong>
                      −₹{otherConfiguredDiscount.toLocaleString("en-IN")}
                    </strong>
                  </div>
                )}

                {discount > 0 && (
                  <div className="places-summary-line is-saving">
                    <span>
                      Discount
                      <small
                        style={{
                          marginLeft: 6,
                          fontSize: 11,
                          fontWeight: 600,
                          color: "#15803d",
                        }}
                      >
                        {discountMode === "PERCENTAGE" &&
                        Number.isFinite(discountNumber) &&
                        discountNumber > 0
                          ? `${discountNumber}% OFF`
                          : `₹${discount.toLocaleString("en-IN")} OFF`}
                      </small>
                    </span>
                    <strong>−₹{discount.toLocaleString("en-IN")}</strong>
                  </div>
                )}

                {configuredTaxRate > 0 && (
                  <div className="places-summary-line review-gst-row">
                    <span>GST ({configuredTaxRate}%)</span>
                    <strong>₹{tax.toLocaleString("en-IN")}</strong>
                  </div>
                )}

                {(customCoupons.length > 0 ||
                  discountCap > 0 ||
                  Boolean(coupleDiscountRule)) && (
                  <div className="review-discount-block">
                    <div
                      style={{
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <CustomSelect
                          fullWidth
                          aria-label="Discount type"
                          value={
                            appliedCoupon
                              ? `COUPON:${appliedCoupon}`
                              : discountMode
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw.startsWith("COUPON:")) {
                              const code = raw.slice("COUPON:".length);
                              setDiscountMode("COUPON");
                              setAppliedCoupon(code);
                              setDiscountValue("");
                              setApplyDiscount(false);
                              return;
                            }
                            const next = raw as
                              "" | "PERCENTAGE" | "FIXED" | "COUPLE";
                            setDiscountMode(next);
                            setAppliedCoupon("");
                            if (next === "") {
                              setDiscountValue("");
                              setApplyDiscount(false);
                            } else if (next === "COUPLE") {
                              setDiscountValue("");
                              setApplyDiscount(true);
                            } else {
                              setApplyDiscount(discountValue.trim() !== "");
                            }
                          }}
                        >
                          <option value="">Discount</option>
                          {discountCap > 0 && (
                            <option value="PERCENTAGE">% OFF</option>
                          )}
                          {discountCap > 0 && (
                            <option value="FIXED">₹ OFF</option>
                          )}
                          {coupleDiscountRule && (
                            <option value="COUPLE">
                              Couple (
                              {coupleDiscountRule.amountType === "PERCENTAGE"
                                ? `${Number(coupleDiscountRule.amount)}% OFF`
                                : `₹${Number(coupleDiscountRule.amount)} OFF`}
                              )
                            </option>
                          )}
                          {customCoupons.map((coupon) => {
                            const code = coupon.label.trim();
                            return (
                              <option
                                key={coupon.id ?? code}
                                value={`COUPON:${code}`}
                              >
                                {code} (
                                {coupon.amountType === "PERCENTAGE"
                                  ? `${Number(coupon.amount)}% OFF`
                                  : `₹${Number(coupon.amount)} OFF`}
                                )
                              </option>
                            );
                          })}
                        </CustomSelect>

                        {discountMode === "COUPON" && appliedCoupon ? (
                          <div className="review-discount-input-row">
                            <input
                              type="text"
                              readOnly
                              value={`−₹${otherConfiguredDiscount.toLocaleString("en-IN")}`}
                              aria-label="Coupon discount amount"
                            />
                          </div>
                        ) : discountMode === "COUPLE" ? (
                          <div className="review-discount-input-row">
                            <input
                              type="text"
                              readOnly
                              value={
                                ageCounts.adult >= 2
                                  ? `−₹${otherConfiguredDiscount.toLocaleString("en-IN")}`
                                  : "2+ adults needed"
                              }
                              aria-label="Couple discount amount"
                            />
                          </div>
                        ) : discountMode === "" ? (
                          <div className="review-discount-input-row">
                            <input
                              type="text"
                              readOnly
                              disabled
                              placeholder="0"
                              aria-label="Discount value"
                            />
                          </div>
                        ) : (
                          <div className="review-discount-input-row">
                            <span>
                              {discountMode === "PERCENTAGE" ? "%" : "₹"}
                            </span>
                            <input
                              type="number"
                              min="0.01"
                              max={discountInputCap}
                              step="0.01"
                              placeholder="0"
                              value={discountValue}
                              aria-invalid={!discountValid}
                              onChange={(e) => {
                                setDiscountValue(e.target.value);
                                setApplyDiscount(e.target.value !== "");
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {discountMode === "COUPLE" && ageCounts.adult < 2 && (
                        <small style={{ color: "#b45309", fontWeight: 600 }}>
                          Couple discount applies when 2 or more adults are
                          selected.
                        </small>
                      )}
                      {discountMode === "COUPON" && appliedCoupon && (
                        <small style={{ color: "#15803d", fontWeight: 600 }}>
                          Coupon &ldquo;{appliedCoupon}&rdquo; applied
                        </small>
                      )}
                      {!discountValid &&
                        (discountMode === "PERCENTAGE" ||
                          discountMode === "FIXED") && (
                          <small className="field-error" role="alert">
                            Discount cannot exceed{" "}
                            {discountMode === "PERCENTAGE"
                              ? `${discountInputCap}%`
                              : `₹${discountInputCap.toLocaleString("en-IN")}`}{" "}
                            (payable limit).
                          </small>
                        )}
                    </div>
                  </div>
                )}
              </div>

              <div className="places-summary-total">
                <span>Total payable</span>
                <strong>₹{total.toLocaleString("en-IN")}</strong>
              </div>

              <button type="submit" className="places-next-cta" disabled={busy}>
                <span>Record payment</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </aside>
          </div>
        </ValidatedForm>
      )}

      {/* STEP 5 OF 5: Payment & Confirmation */}
      {step === 3 && (
        <ValidatedForm key={step} onSubmit={submitStep}>
          <div className="places-step-layout">
            <div className="places-left-col">
              {bookingHeaderAndStepper}

              <section
                className="payment-card"
                aria-labelledby="payment-step-heading"
              >
                <h2
                  id="payment-step-heading"
                  className="sr-only"
                  data-step-heading
                >
                  Payment details
                </h2>

                {canPay ? (
                  <>
                    <div
                      className="payment-method-grid"
                      role="group"
                      aria-label="Payment method"
                    >
                      {(
                        [
                          { id: "CASH", label: "Cash" },
                          { id: "UPI", label: "UPI" },
                          { id: "BANK_TRANSFER", label: "Bank" },
                          { id: "CARD", label: "Card" },
                        ] as const
                      ).map(({ id: methodId, label }) => {
                        const selectedMethod =
                          effectivePaymentMode !== "LATER" &&
                          paymentMethod === methodId;
                        return (
                          <button
                            key={methodId}
                            type="button"
                            aria-pressed={selectedMethod}
                            className={cn(
                              "payment-method-tile",
                              selectedMethod && "is-selected",
                            )}
                            onClick={() => {
                              setPaymentMethod(methodId);
                              setPaymentSlide(
                                methodId === "BANK_TRANSFER" ||
                                  methodId === "CARD"
                                  ? 1
                                  : 0,
                              );
                              if (paymentMode === "LATER") {
                                setPaymentMode("FULL");
                              }
                            }}
                          >
                            <PaymentMethodLogo method={methodId} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className="payment-mode-bar"
                      role="group"
                      aria-label="Payment schedule"
                    >
                      {[
                        { id: "FULL", label: "Full payment", Icon: Check },
                        { id: "PARTIAL", label: "Partial now", Icon: Wallet },
                        { id: "LATER", label: "Collect later", Icon: Clock },
                      ].map(({ id: modeId, label, Icon }) => {
                        const selectedMode = paymentMode === modeId;
                        return (
                          <button
                            key={modeId}
                            type="button"
                            aria-pressed={selectedMode}
                            className={cn(
                              "payment-mode-btn",
                              selectedMode && "is-selected",
                            )}
                            onClick={() =>
                              setPaymentMode(modeId as typeof paymentMode)
                            }
                          >
                            <Icon size={15} aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {paymentMode !== "LATER" && (
                      <>
                        <div className="traveller-two-col">
                          <div className="traveller-field-group">
                            <label htmlFor="payment-received-amount">
                              Amount received (₹)
                            </label>
                            {paymentMode === "PARTIAL" ? (
                              <>
                                <input
                                  id="payment-received-amount"
                                  type="number"
                                  required
                                  min="1"
                                  max={total}
                                  step="0.01"
                                  placeholder={`e.g. ${Math.round(total / 2)}`}
                                  value={paymentAmount}
                                  aria-invalid={
                                    partialPaymentExceedsTotal ||
                                    partialPaymentTooLow ||
                                    undefined
                                  }
                                  className={cn(
                                    (partialPaymentExceedsTotal ||
                                      partialPaymentTooLow) &&
                                      "is-invalid",
                                  )}
                                  onChange={(e) =>
                                    setPaymentAmount(e.target.value)
                                  }
                                />
                                {partialPaymentExceedsTotal && (
                                  <span
                                    className="traveller-field-error"
                                    role="alert"
                                  >
                                    Amount cannot exceed total ₹
                                    {total.toLocaleString("en-IN")}
                                  </span>
                                )}
                                {partialPaymentTooLow && (
                                  <span
                                    className="traveller-field-error"
                                    role="alert"
                                  >
                                    Enter an amount greater than ₹0
                                  </span>
                                )}
                              </>
                            ) : (
                              <input
                                id="payment-received-amount"
                                type="text"
                                readOnly
                                value={total.toLocaleString("en-IN")}
                                onClick={() => {
                                  setPaymentMode("PARTIAL");
                                  setPaymentAmount(String(total));
                                }}
                              />
                            )}
                          </div>

                          <div className="traveller-field-group">
                            <label htmlFor="payment-ref-input">
                              {paymentMethod === "UPI"
                                ? "UPI reference number"
                                : paymentMethod === "BANK_TRANSFER"
                                  ? "Bank reference / UTR number"
                                  : paymentMethod === "CARD"
                                    ? "Card reference number"
                                    : "Receipt reference"}
                            </label>
                            <input
                              id="payment-ref-input"
                              type="text"
                              placeholder={
                                paymentMethod === "UPI"
                                  ? "e.g. 4128 9930 1127"
                                  : paymentMethod === "BANK_TRANSFER"
                                    ? "e.g. UTR / NEFT / IMPS reference"
                                    : paymentMethod === "CARD"
                                      ? "Auth code / Last 4 digits"
                                      : "Receipt #"
                              }
                              value={paymentReference}
                              onChange={(e) =>
                                setPaymentReference(e.target.value)
                              }
                            />
                          </div>
                        </div>

                        <div className="traveller-two-col">
                          <div className="traveller-field-group">
                            <label htmlFor="payment-date-input">Date</label>
                            <input
                              id="payment-date-input"
                              type="date"
                              value={paymentDate}
                              onChange={(e) => setPaymentDate(e.target.value)}
                            />
                          </div>

                          <div className="traveller-field-group">
                            <label htmlFor="payment-note-input">
                              Note{" "}
                              <span className="traveller-optional-text">
                                (optional)
                              </span>
                            </label>
                            <input
                              id="payment-note-input"
                              type="text"
                              placeholder="Optional payment note"
                              value={paymentNote}
                              onChange={(e) => setPaymentNote(e.target.value)}
                            />
                          </div>
                        </div>

                        {(partialPaymentExceedsTotal ||
                          partialPaymentTooLow) && (
                          <div className="payment-warning-banner" role="status">
                            <AlertTriangle size={16} aria-hidden="true" />
                            <span>
                              Booking can be confirmed only after fixing the
                              amount
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <p className="places-summary-empty">
                    Payment collection requires finance access. You can confirm
                    this booking as Pay Later and issue tickets now.
                  </p>
                )}
              </section>
            </div>

            <aside className="places-summary-card" aria-label="Payment summary">
              <div className="payment-info-slider">
                <div
                  className="payment-info-tabs"
                  role="tablist"
                  aria-label="Payment details"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paymentSlide === 0}
                    className={cn(
                      "payment-info-tab",
                      paymentSlide === 0 && "is-active",
                    )}
                    onClick={() => setPaymentSlide(0)}
                  >
                    QR Code
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paymentSlide === 1}
                    className={cn(
                      "payment-info-tab",
                      paymentSlide === 1 && "is-active",
                    )}
                    onClick={() => setPaymentSlide(1)}
                  >
                    Bank Details
                  </button>
                </div>

                <div className="payment-info-viewport">
                  <div
                    className="payment-info-track"
                    style={{
                      transform: `translateX(-${paymentSlide * 100}%)`,
                    }}
                  >
                    <div className="payment-info-slide">
                      <img
                        src="/payment-qr.png"
                        alt="A One Tourism Paytm UPI QR Code"
                        className="payment-qr-preview"
                      />
                    </div>
                    <div className="payment-info-slide">
                      <div className="payment-bank-box">
                        <div className="payment-bank-header">
                          <div className="payment-bank-title">Bank Details</div>
                          <img
                            src="/receipt-qr.png"
                            alt="Bank payment QR code"
                            className="payment-bank-qr"
                          />
                        </div>
                        <div className="payment-bank-row">
                          <span>Bank</span>
                          <strong>HDFC BANK</strong>
                        </div>
                        <div className="payment-bank-row">
                          <span>Branch</span>
                          <strong>CHHANI</strong>
                        </div>
                        <div className="payment-bank-row">
                          <span>Bank A/c No.</span>
                          <strong>50200120118861</strong>
                        </div>
                        <div className="payment-bank-row">
                          <span>IFSC No.</span>
                          <strong>HDFC0009194</strong>
                        </div>
                        <div className="payment-bank-row">
                          <span>GSTIN</span>
                          <strong>24ESZPS950Q1Z5</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="payment-info-nav">
                  <button
                    type="button"
                    className="payment-info-arrow"
                    aria-label="Previous slide"
                    onClick={() =>
                      setPaymentSlide((current) => (current === 0 ? 1 : 0))
                    }
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                  <div className="payment-info-dots" aria-hidden="true">
                    <button
                      type="button"
                      tabIndex={-1}
                      className={cn(
                        "payment-info-dot",
                        paymentSlide === 0 && "is-active",
                      )}
                      onClick={() => setPaymentSlide(0)}
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      className={cn(
                        "payment-info-dot",
                        paymentSlide === 1 && "is-active",
                      )}
                      onClick={() => setPaymentSlide(1)}
                    />
                  </div>
                  <button
                    type="button"
                    className="payment-info-arrow"
                    aria-label="Next slide"
                    onClick={() =>
                      setPaymentSlide((current) => (current === 0 ? 1 : 0))
                    }
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="payment-summary-head">
                <span>Payable</span>
                <strong>₹{total.toLocaleString("en-IN")}</strong>
              </div>

              <div className="places-summary-lines">
                <div className="places-summary-line">
                  <span>Received now</span>
                  <strong>₹{receivedNow.toLocaleString("en-IN")}</strong>
                </div>
                <div className="places-summary-line">
                  <span>Balance due</span>
                  <strong>₹{balanceDue.toLocaleString("en-IN")}</strong>
                </div>
              </div>

              {submitIssues.length > 0 && (
                <div className="booking-submit-alert" role="alert">
                  <div className="booking-submit-alert-head">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <strong>
                      Fill missing details before confirming booking:
                    </strong>
                  </div>
                  <ul className="booking-submit-alert-list">
                    {submitIssues.map((issue) => (
                      <li key={issue.id}>
                        <span>{issue.detail}</span>
                        <button
                          type="button"
                          className="booking-submit-alert-link"
                          onClick={() => {
                            setSubmitIssues([]);
                            if (issue.target === "package") exitToPackages();
                            else goToStep(issue.target);
                          }}
                        >
                          {issue.action} →
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="submit"
                className="payment-confirm-cta"
                disabled={busy}
              >
                <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                <span>{busy ? "Confirming…" : "Confirm & issue tickets"}</span>
              </button>
            </aside>
          </div>

          {showPrimaryPrompt && (
            <dialog
              ref={primaryPromptDialog}
              className="tour-primary-details-dialog"
              aria-labelledby={primaryPromptTitle}
              onCancel={(event) => {
                event.preventDefault();
                setShowPrimaryPrompt(false);
              }}
            >
              <div className="tour-travellers-dialog-header">
                <div>
                  <h2 id={primaryPromptTitle}>
                    Complete primary traveller details
                  </h2>
                  <p>
                    Enter the primary contact phone number before issuing
                    tickets. Other fields are optional.
                  </p>
                </div>
                <button
                  type="button"
                  className="tour-travellers-dialog-close"
                  aria-label="Close primary traveller details"
                  onClick={() => setShowPrimaryPrompt(false)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={submitDeferredPrimary}>
                {renderTravellerFields(passengers[0], 0, true)}
                {primaryPromptError && (
                  <p className="tour-discount-error" role="alert">
                    {primaryPromptError}
                  </p>
                )}
                <div className="trip-wizard-actions">
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => setShowPrimaryPrompt(false)}
                  >
                    Back to review
                  </Button>
                  <Button type="submit" disabled={busy}>
                    Save details & issue tickets <ArrowRight size={16} />
                  </Button>
                </div>
              </form>
            </dialog>
          )}
        </ValidatedForm>
      )}

      {leavePromptOpen && (
        <dialog
          ref={leaveDialogRef}
          className="leave-draft-dialog"
          aria-labelledby={leaveDialogTitleId}
          onCancel={(event) => {
            event.preventDefault();
            setLeavePromptOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setLeavePromptOpen(false);
            }
          }}
        >
          <div className="leave-draft-modal-card">
            <div className="leave-draft-icon" aria-hidden="true">
              <Info size={22} />
            </div>
            <h2 id={leaveDialogTitleId}>Leaving booking midway?</h2>
            <p>
              You can keep the details you entered in Drafts and pick up from
              here later.
            </p>
            <div className="leave-draft-actions">
              <button
                type="button"
                className="leave-draft-save-btn"
                onClick={saveDraftAndExit}
              >
                <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                <span>Save to drafts</span>
              </button>
              <button
                type="button"
                className="leave-draft-discard-btn"
                onClick={() => void discardAndExit()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                className="leave-draft-keep-btn"
                onClick={() => setLeavePromptOpen(false)}
              >
                <span>Keep editing</span>
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
