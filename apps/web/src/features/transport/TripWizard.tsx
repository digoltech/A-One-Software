"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  Check,
  Clock,
  Info,
  MapPin,
  Plus,
  X,
} from "lucide-react";
import { RecordSkeleton } from "../../ui/Skeleton";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { LocationInput } from "../../ui/LocationInput";
import { CustomSelect } from "../../ui/CustomSelect";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { RequiredMark } from "../../ui/RequiredMark";
import { randomUuid } from "../../ui/random-id";
import { useAuth } from "../auth/components/AuthProvider";
import {
  completeTripDraft,
  createTrip,
  deleteTripDraft,
  getAgencies,
  getBranchesPage,
  getBuses,
  getDrivers,
  getRoutes,
  getTrip,
  getTripDraft,
  getTrips,
  saveTripDraft,
  updateTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type Trip,
} from "../auth/services/api-client";
import { generateRouteCode } from "./route-code";
import { countTourDays } from "./tour-duration";
import { buildTourRepeatDates, TourRepeatCalendar } from "./TourRepeatCalendar";
import { validateTourStops } from "./itinerary-preview";
import {
  TourPricingEditor,
  tourCategoryLabel,
  type TourBusType,
  type TourPriceDraft,
  type TourSeatType,
} from "./TourPricingEditor";
import { TripCreated, type TripCreationResult } from "./TripCreated";
import {
  QuickCreateFleetModal,
  type QuickCreateFleetKind,
} from "./QuickCreateFleetModal";
import "../../styles/tour-package-wizard.css";

type StopDraft = {
  kind: string;
  city: string;
  title: string;
  place: string;
  dayNumber: string;
  visitDate: string;
  arrivalTime: string;
  departureTime: string;
  overnight: string;
  notes: string;
};

type Draft = {
  type: "TOUR";
  agencyId: string;
  branchId: string;
  branchIds: string[];
  routeId: string;
  routeMode: "existing" | "new";
  routeName: string;
  source: string;
  destination: string;
  tripCode: string;
  travelDate: string;
  returnDate: string;
  durationDays: string;
  departureTime: string;
  arrivalTime: string;
  busId: string;
  driverId: string;
  capacity: string;
  fare: string;
  status: string;
};

type ValidationIssue = {
  key: string;
  step: number;
  label: string;
  message: string;
};

const WIZARD_STEPS = [
  "Package details",
  "Day-wise plan",
  "Pricing",
  "Schedule",
  "Preview",
] as const;

const WEEKDAY_BUTTONS = [
  { index: 1, short: "Mon", full: "Monday" },
  { index: 2, short: "Tue", full: "Tuesday" },
  { index: 3, short: "Wed", full: "Wednesday" },
  { index: 4, short: "Thu", full: "Thursday" },
  { index: 5, short: "Fri", full: "Friday" },
  { index: 6, short: "Sat", full: "Saturday" },
  { index: 0, short: "Sun", full: "Sunday" },
] as const;

function todayInIndia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function localDateTime(value: string | null) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (name: string) =>
    parts.find((item) => item.type === name)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function istTime(value: string) {
  return new Date(`${value}:00+05:30`);
}

function formatShortRange(start: string, end?: string) {
  if (!start) return "Not set";
  const s = new Date(`${start.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(s.getTime())) return start;
  if (!end || end === start) {
    return s.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  }
  const e = new Date(`${end.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(e.getTime())) return start;
  if (
    s.getUTCMonth() === e.getUTCMonth() &&
    s.getUTCFullYear() === e.getUTCFullYear()
  ) {
    const month = e.toLocaleDateString("en-IN", {
      month: "short",
      timeZone: "UTC",
    });
    return `${s.getUTCDate()}–${e.getUTCDate()} ${month}`;
  }
  const sFmt = s.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const eFmt = e.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${sFmt} – ${eFmt}`;
}

function stopTimeSubtitle(stop: StopDraft) {
  if (stop.arrivalTime) return stop.arrivalTime.slice(11, 16);
  if (stop.departureTime) return stop.departureTime.slice(11, 16);
  if (stop.overnight) return `Stay: ${stop.overnight}`;
  if (stop.place && stop.title) return stop.place;
  if (stop.city) return stop.city;
  return "Time not set";
}

function deriveSeatConfigFromBus(bus: Bus): {
  capacity: string;
  busTypes: TourBusType[];
  seatTypes: TourSeatType[];
} {
  const busTypes: TourBusType[] = [bus.climate === "NON_AC" ? "NON_AC" : "AC"];
  const seatTypes: TourSeatType[] =
    bus.busType === "SEATER_SLEEPER"
      ? ["SEATER", "SLEEPER"]
      : bus.busType === "SLEEPER"
        ? ["SLEEPER"]
        : ["SEATER"];
  return {
    capacity: bus.totalSeats ? String(bus.totalSeats) : "",
    busTypes,
    seatTypes,
  };
}

function blankStop(dayNumber = "1", visitDate = ""): StopDraft {
  return {
    kind: "STOP",
    city: "",
    title: "",
    place: "",
    dayNumber,
    visitDate,
    arrivalTime: "",
    departureTime: "",
    overnight: "",
    notes: "",
  };
}

function formatInr(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "Not set";
  return `₹${value.toLocaleString("en-IN")}`;
}

export function TripWizard({
  tripId,
  onSaved,
  onCancel,
}: {
  tripId?: string;
  onSaved?: (trip: Trip) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const confirm = useConfirmation();
  const formRef = useRef<HTMLFormElement>(null);
  const saveInFlight = useRef(false);

  const [step, setStep] = useState(() => {
    if (typeof window !== "undefined" && !tripId) {
      const n = Number(new URLSearchParams(window.location.search).get("step"));
      if (!Number.isNaN(n) && n >= 1 && n <= 5) return n;
    }
    return 1;
  });

  const [draft, setDraft] = useState<Draft>(() => ({
    type: "TOUR",
    agencyId: user?.agencyId ?? "",
    branchId: user?.branchId ?? "",
    branchIds: user?.branchId ? [user.branchId] : [],
    routeId: "",
    routeMode: "new",
    routeName: "",
    source: "",
    destination: "",
    tripCode: "",
    travelDate: "",
    returnDate: "",
    durationDays: "",
    departureTime: "",
    arrivalTime: "",
    busId: "",
    driverId: "",
    capacity: "",
    fare: "",
    status: "SCHEDULED",
  }));

  const [prices, setPrices] = useState<TourPriceDraft[]>([]);
  const [selectedBusTypes, setSelectedBusTypes] = useState<TourBusType[]>([]);
  const [selectedSeatTypes, setSelectedSeatTypes] = useState<TourSeatType[]>(
    [],
  );
  const [pricingErrors, setPricingErrors] = useState<Record<string, string>>(
    {},
  );

  const [stops, setStops] = useState<StopDraft[]>([]);
  const [editingStopIndex, setEditingStopIndex] = useState<number | null>(null);

  const [repeatChoice, setRepeatChoice] = useState<"ONCE" | "REPEAT">("ONCE");
  const [repeatStyle, setRepeatStyle] = useState<"WEEKLY" | "DATES">("DATES");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [exactDates, setExactDates] = useState<string[]>([]);
  void setRepeatStyle;
  void setWeekdays;
  void setRepeatEndDate;

  const [routes, setRoutes] = useState<Route[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [quickCreateKind, setQuickCreateKind] =
    useState<QuickCreateFleetKind | null>(null);
  const [existingTrips, setExistingTrips] = useState<Trip[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [bookingCount, setBookingCount] = useState(0);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [cancelOpen, setCancelOpen] = useState(false);
  const discardedRef = useRef(false);
  const autoSavePayloadRef = useRef<{
    enabled: boolean;
    draftId?: string;
    agencyId: string;
    tripCode: string;
    data: Record<string, unknown>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [created, setCreated] = useState<TripCreationResult | null>(null);

  const selectedBranch =
    branches.find((b) => b.id === draft.branchId) ?? branches[0];
  const agencyId =
    user?.agencyId ||
    draft.agencyId ||
    selectedBranch?.agencyId ||
    agencies[0]?.id ||
    "";

  function goToStep(nextStep: number) {
    const clamped = Math.min(5, Math.max(1, nextStep));
    setStep(clamped);
    setError("");
    if (!tripId && !onSaved && typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("type");
      if (clamped > 1) nextUrl.searchParams.set("step", String(clamped));
      else nextUrl.searchParams.delete("step");
      window.history.pushState(null, "", nextUrl.pathname + nextUrl.search);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    if (tripId) return;
    const onPop = () => {
      const n = Number(new URLSearchParams(window.location.search).get("step"));
      setStep(!Number.isNaN(n) && n >= 1 && n <= 5 ? n : 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [tripId]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getRoutes({
        limit: "100",
        status: tripId ? "" : "ACTIVE",
        type: "TOUR",
      }),
      getBuses({
        limit: "100",
        status: tripId ? "" : "ACTIVE",
      }),
      getDrivers({
        limit: "100",
        status: tripId ? "" : "ACTIVE",
      }),
      getTrips({
        limit: "100",
      }).catch(() => ({ data: [] as Trip[] })),
      user?.agencyId || user?.role !== "SUPER_ADMIN"
        ? fetchAllPages((p) =>
            getBranchesPage(user?.agencyId || "default", p),
          ).then((rows) =>
            rows.map((b) => ({
              ...b,
              agencyId: (b as Branch).agencyId || user?.agencyId || "default",
            })),
          )
        : getAgencies().then(async (items) => {
            const agencyRows = items as { id: string; name: string }[];
            if (active) setAgencies(agencyRows);
            if (!agencyRows.length) return [];
            const lists = await Promise.all(
              agencyRows.map((a) =>
                fetchAllPages((p) => getBranchesPage(a.id, p)).then((rows) =>
                  rows.map((b) => ({
                    ...b,
                    agencyId: (b as Branch).agencyId || a.id,
                  })),
                ),
              ),
            );
            return lists.flat();
          }),
      tripId ? getTrip(tripId) : Promise.resolve(null),
    ])
      .then(
        async ([
          routePage,
          busPage,
          driverPage,
          tripPage,
          branchRows,
          trip,
        ]) => {
          if (!active) return;
          setRoutes(routePage.data);
          setBuses(busPage.data);
          setDrivers(driverPage.data);
          setExistingTrips(tripPage.data);
          const branchList = branchRows as Branch[];
          setBranches(branchList);

          if (!tripId) {
            setDraft((current) => ({
              ...current,
              tripCode: `TRP-${randomUuid().slice(0, 8).toUpperCase()}`,
              agencyId:
                current.agencyId ||
                user?.agencyId ||
                branchList[0]?.agencyId ||
                "",
              branchId:
                current.branchId || user?.branchId || branchList[0]?.id || "",
              branchIds: current.branchIds.length
                ? current.branchIds
                : user?.branchId
                  ? [user.branchId]
                  : branchList[0]?.id
                    ? [branchList[0].id]
                    : [],
            }));

            const draftParam = new URLSearchParams(window.location.search).get(
              "draft",
            );
            if (draftParam) {
              const saved = await getTripDraft(draftParam);
              const data = saved.data as {
                draft?: Draft;
                stops?: StopDraft[];
                prices?: TourPriceDraft[];
                adultPrice?: string;
                childPrice?: string;
                gstPercent?: string;
                step?: number;
                tourRepeatMode?: "NONE" | "WEEKLY" | "DATES";
                weekly?: { weekdays?: number[]; endDate?: string };
                tourDates?: string[];
              };
              if (data.draft) {
                setDraft((current) => ({
                  ...current,
                  ...data.draft,
                  tripCode:
                    saved.tripCode || data.draft?.tripCode || current.tripCode,
                }));
              }
              if (data.stops) setStops(data.stops);
              if (data.prices) setPrices(data.prices);
              if (data.tourRepeatMode && data.tourRepeatMode !== "NONE") {
                setRepeatChoice("REPEAT");
                setRepeatStyle(data.tourRepeatMode);
              }
              if (data.weekly?.weekdays) setWeekdays(data.weekly.weekdays);
              if (data.weekly?.endDate) setRepeatEndDate(data.weekly.endDate);
              if (data.tourDates) setExactDates(data.tourDates);
              if (data.step) setStep(Math.min(5, Math.max(1, data.step)));
              setDraftId(saved.id);
            }
          } else if (trip) {
            const tripTravelDate = trip.travelDate.slice(0, 10);
            const tripReturnDate = trip.returnDate?.slice(0, 10) ?? "";
            setDraft({
              type: "TOUR",
              agencyId:
                (trip as Trip & { agencyId?: string }).agencyId ??
                user?.agencyId ??
                "",
              branchId: trip.branch.id,
              branchIds: trip.branchIds?.length
                ? trip.branchIds
                : [trip.branch.id],
              routeId: trip.route.id,
              routeMode: "existing",
              routeName: trip.route.name,
              source: trip.route.source,
              destination: trip.route.destination,
              tripCode: trip.tripCode,
              travelDate: tripTravelDate,
              returnDate: tripReturnDate,
              durationDays: tripReturnDate
                ? countTourDays(tripTravelDate, tripReturnDate)
                : trip.durationDays == null
                  ? ""
                  : String(trip.durationDays),
              departureTime: localDateTime(trip.departureTime ?? null),
              arrivalTime: localDateTime(trip.arrivalTime),
              busId: trip.bus?.id ?? "",
              driverId: trip.driver?.id ?? "",
              capacity: trip.capacity == null ? "" : String(trip.capacity),
              fare: String(trip.fare),
              status: trip.status,
            });

            setStops(
              (trip.itinerary ?? []).map((s) => ({
                kind: s.kind ?? "STOP",
                city: s.city ?? "",
                title: s.title ?? "",
                place: s.place ?? "",
                dayNumber: s.dayNumber ? String(s.dayNumber) : "1",
                visitDate: s.visitDate?.slice(0, 10) ?? tripTravelDate,
                arrivalTime: localDateTime(s.arrivalTime ?? null),
                departureTime: localDateTime(s.departureTime ?? null),
                overnight: s.overnight ?? "",
                notes: s.notes ?? "",
              })),
            );

            const loadedPrices: TourPriceDraft[] = trip.prices?.length
              ? trip.prices.map((p) => ({
                  kind: p.kind,
                  label:
                    p.kind === "PRICE" && p.busType && p.seatType
                      ? tourCategoryLabel(p.busType, p.seatType, p.berthType)
                      : p.label,
                  amount: String(p.amount),
                  amountType: p.amountType,
                  basis: p.basis,
                  audience: p.audience ?? "",
                  details: p.details ?? "",
                  busType: p.busType ?? undefined,
                  seatType: p.seatType ?? undefined,
                  berthType: p.berthType ?? null,
                  isDefault: p.isDefault ?? false,
                }))
              : Number(trip.fare) > 0
                ? [
                    {
                      kind: "PRICE",
                      label: tourCategoryLabel("AC", "SEATER"),
                      amount: String(trip.fare),
                      amountType: "FIXED",
                      basis: "PERSON",
                      audience: "",
                      details: "",
                      busType: "AC",
                      seatType: "SEATER",
                      berthType: null,
                      isDefault: true,
                    },
                  ]
                : [];
            setPrices(loadedPrices);
            setBookingCount(trip._count?.bookings ?? 0);
          }

          try {
            const rawSnapshot = sessionStorage.getItem(
              "aone_trip_wizard_snapshot",
            );
            const createdRouteId = sessionStorage.getItem(
              "aone_trip_wizard_created_route",
            );
            const createdBusId = sessionStorage.getItem(
              "aone_trip_wizard_created_bus",
            );
            const createdDriverId = sessionStorage.getItem(
              "aone_trip_wizard_created_driver",
            );
            if (rawSnapshot) {
              const parsed = JSON.parse(rawSnapshot) as {
                key?: string;
                step?: number;
                draft?: Draft;
                prices?: TourPriceDraft[];
                selectedBusTypes?: TourBusType[];
                selectedSeatTypes?: TourSeatType[];
                stops?: StopDraft[];
                repeatChoice?: "ONCE" | "REPEAT";
                repeatStyle?: "WEEKLY" | "DATES";
                weekdays?: number[];
                repeatEndDate?: string;
                exactDates?: string[];
              };
              if (parsed.key === (tripId || "new")) {
                if (parsed.draft) {
                  const createdRoute = createdRouteId
                    ? routePage.data.find((r) => r.id === createdRouteId)
                    : undefined;
                  const createdBus = createdBusId
                    ? busPage.data.find((b) => b.id === createdBusId)
                    : undefined;
                  const busSeatConfig = createdBus
                    ? deriveSeatConfigFromBus(createdBus)
                    : null;
                  setDraft((current) => ({
                    ...current,
                    ...parsed.draft,
                    ...(createdRoute
                      ? {
                          routeMode: "existing" as const,
                          routeId: createdRoute.id,
                          routeName: createdRoute.name,
                          source: createdRoute.source,
                          destination: createdRoute.destination,
                        }
                      : {}),
                    busId: createdBusId || parsed.draft?.busId || current.busId,
                    driverId:
                      createdDriverId ||
                      parsed.draft?.driverId ||
                      current.driverId,
                    capacity:
                      busSeatConfig?.capacity ||
                      parsed.draft?.capacity ||
                      current.capacity,
                  }));
                  if (busSeatConfig) {
                    setSelectedBusTypes(busSeatConfig.busTypes);
                    setSelectedSeatTypes(busSeatConfig.seatTypes);
                  } else {
                    if (parsed.selectedBusTypes)
                      setSelectedBusTypes(parsed.selectedBusTypes);
                    if (parsed.selectedSeatTypes)
                      setSelectedSeatTypes(parsed.selectedSeatTypes);
                  }
                } else {
                  if (parsed.selectedBusTypes)
                    setSelectedBusTypes(parsed.selectedBusTypes);
                  if (parsed.selectedSeatTypes)
                    setSelectedSeatTypes(parsed.selectedSeatTypes);
                }
                if (parsed.prices) setPrices(parsed.prices);
                if (parsed.stops) setStops(parsed.stops);
                if (parsed.repeatChoice) setRepeatChoice(parsed.repeatChoice);
                if (parsed.repeatStyle) setRepeatStyle(parsed.repeatStyle);
                if (parsed.weekdays) setWeekdays(parsed.weekdays);
                if (parsed.repeatEndDate !== undefined)
                  setRepeatEndDate(parsed.repeatEndDate);
                if (parsed.exactDates) setExactDates(parsed.exactDates);
                if (parsed.step) setStep(Math.min(5, Math.max(1, parsed.step)));
              }
            }
            sessionStorage.removeItem("aone_trip_wizard_snapshot");
            sessionStorage.removeItem("aone_trip_wizard_created_route");
            sessionStorage.removeItem("aone_trip_wizard_created_bus");
            sessionStorage.removeItem("aone_trip_wizard_created_driver");
          } catch {
            // Ignore storage errors
          }

          setLoading(false);
        },
      )
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load tour package form",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [tripId, user?.agencyId, user?.branchId, user?.role]);

  const visibleRoutes = routes.filter(
    (r) =>
      !agencyId ||
      !(r as Route & { agencyId?: string }).agencyId ||
      (r as Route & { agencyId?: string }).agencyId === agencyId,
  );
  const selectedRoute = visibleRoutes.find((r) => r.id === draft.routeId);
  const availableBranches = branches.filter(
    (b) =>
      (!agencyId || !b.agencyId || b.agencyId === agencyId) &&
      (!b.status || b.status === "ACTIVE"),
  );
  const activeBranchFilterIds = draft.branchIds.length
    ? draft.branchIds
    : draft.branchId
      ? [draft.branchId]
      : [];
  const availableBuses = [...buses].sort((a, b) => {
    if (!activeBranchFilterIds.length) return 0;
    const aMatch = [
      ...(a.branchIds ?? []),
      a.branchId ?? "",
      a.branch?.id ?? "",
    ].some((id) => activeBranchFilterIds.includes(id));
    const bMatch = [
      ...(b.branchIds ?? []),
      b.branchId ?? "",
      b.branch?.id ?? "",
    ].some((id) => activeBranchFilterIds.includes(id));
    if (aMatch === bMatch) return 0;
    return aMatch ? -1 : 1;
  });
  const availableDrivers = [...drivers].sort((a, b) => {
    if (!activeBranchFilterIds.length) return 0;
    const aMatch = [...(a.branchIds ?? []), a.branch?.id ?? ""].some((id) =>
      activeBranchFilterIds.includes(id),
    );
    const bMatch = [...(b.branchIds ?? []), b.branch?.id ?? ""].some((id) =>
      activeBranchFilterIds.includes(id),
    );
    if (aMatch === bMatch) return 0;
    return aMatch ? -1 : 1;
  });
  const selectedBus = buses.find((b) => b.id === draft.busId);
  const selectedDriver = drivers.find((d) => d.id === draft.driverId);

  const repeatDatesPreview = useMemo(() => {
    if (tripId || repeatChoice !== "REPEAT" || !draft.travelDate) return [];
    const start = new Date(`${draft.travelDate}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime())) return [];
    const fallbackEnd = new Date(start.getTime() + 27 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const endDate =
      repeatStyle === "DATES"
        ? [...exactDates].sort().at(-1) || draft.travelDate
        : repeatEndDate || fallbackEnd;
    return buildTourRepeatDates(
      draft.travelDate,
      endDate,
      repeatStyle === "WEEKLY" ? weekdays : [],
      repeatStyle === "DATES" ? exactDates : [],
    );
  }, [
    tripId,
    repeatChoice,
    repeatStyle,
    draft.travelDate,
    repeatEndDate,
    weekdays,
    exactDates,
  ]);

  const findInUseTrip = (
    kind: "bus" | "driver",
    id: string,
  ): Trip | undefined => {
    const today = todayInIndia();
    const dStart = draft.travelDate;
    const dEnd = draft.returnDate || draft.travelDate;
    const spanMs =
      dStart && dEnd
        ? Math.max(
            0,
            new Date(`${dEnd}T00:00:00.000Z`).getTime() -
              new Date(`${dStart}T00:00:00.000Z`).getTime(),
          )
        : 0;
    const dateRanges: { start: string; end: string }[] =
      !tripId && repeatChoice === "REPEAT" && repeatDatesPreview.length > 0
        ? repeatDatesPreview.map((start) => ({
            start,
            end: new Date(new Date(`${start}T00:00:00.000Z`).getTime() + spanMs)
              .toISOString()
              .slice(0, 10),
          }))
        : dStart
          ? [{ start: dStart, end: dEnd }]
          : [];
    return existingTrips.find((t) => {
      if (tripId && t.id === tripId) return false;
      if (kind === "bus" ? t.bus?.id !== id : t.driver?.id !== id) return false;
      if (t.status === "CANCELLED" || t.status === "COMPLETED") return false;
      const tStart = t.travelDate.slice(0, 10);
      const tEnd = (t.returnDate || t.travelDate).slice(0, 10);
      if (dateRanges.length > 0) {
        return dateRanges.some(
          (range) => tStart <= range.end && tEnd >= range.start,
        );
      }
      return tEnd >= today;
    });
  };
  const findInUseTripForBus = (busId: string) => findInUseTrip("bus", busId);
  const findInUseTripForDriver = (driverId: string) =>
    findInUseTrip("driver", driverId);
  const selectedBusConflict = selectedBus
    ? findInUseTripForBus(selectedBus.id)
    : undefined;

  const selectBus = (busId: string) => {
    setError("");
    const pickedBus = buses.find((b) => b.id === busId);
    if (!pickedBus) {
      setDraft((prev) => ({ ...prev, busId }));
      return;
    }
    const conflict = findInUseTripForBus(busId);
    if (conflict) {
      setError(
        `This bus is already assigned to an overlapping trip (${conflict.tripCode}). Select another bus.`,
      );
      return;
    }
    const config = deriveSeatConfigFromBus(pickedBus);
    setDraft((prev) => ({
      ...prev,
      busId,
      capacity: config.capacity || prev.capacity,
    }));
    setSelectedBusTypes(config.busTypes);
    setSelectedSeatTypes(config.seatTypes);
  };

  const setBranchesField = (ids: string[]) => {
    setError("");
    setIssues((prev) =>
      prev.filter(
        (item) => item.key !== "branchIds" && item.key !== "branchId",
      ),
    );
    setDraft((prev) => ({
      ...prev,
      branchIds: ids,
      branchId: ids[0] ?? "",
    }));
  };

  const routeCode = generateRouteCode(
    draft.source,
    draft.destination,
    true,
    visibleRoutes.map((route) => route.code),
  );

  const setField = (key: Exclude<keyof Draft, "branchIds">, value: string) => {
    setError("");
    setIssues((prev) => prev.filter((item) => item.key !== key));
    setDraft((prev) => {
      const pickedBranch =
        key === "branchId" ? branches.find((b) => b.id === value) : undefined;
      const next: Draft = {
        ...prev,
        [key]: value,
        ...(key === "branchId"
          ? {
              branchIds: value ? [value] : [],
              busId: "",
              driverId: "",
              ...(pickedBranch?.agencyId
                ? { agencyId: pickedBranch.agencyId }
                : {}),
            }
          : {}),
      };
      if (key === "travelDate" || key === "returnDate") {
        next.durationDays = countTourDays(next.travelDate, next.returnDate);
      }
      if (key === "travelDate" && prev.departureTime) {
        const hhmm = prev.departureTime.slice(11, 16);
        next.departureTime =
          hhmm && next.travelDate ? `${next.travelDate}T${hhmm}` : "";
      }
      if (
        (key === "routeName" || key === "source" || key === "destination") &&
        prev.routeMode === "existing"
      ) {
        next.routeMode = "new";
        next.routeId = "";
      }
      return next;
    });
  };

  function chooseExistingRoute(
    routeId: string,
    routeOverride?: {
      id: string;
      name: string;
      source: string;
      destination?: string | null;
    },
  ) {
    setError("");
    setIssues((prev) =>
      prev.filter(
        (item) => !["routeName", "source", "routeId"].includes(item.key),
      ),
    );
    if (!routeId) {
      setDraft((prev) => ({
        ...prev,
        routeMode: "new",
        routeId: "",
      }));
      return;
    }
    const route =
      routeOverride ?? visibleRoutes.find((item) => item.id === routeId);
    if (!route) return;
    setDraft((prev) => ({
      ...prev,
      routeMode: "existing",
      routeId: route.id,
      routeName: route.name,
      source: route.source,
      destination: route.destination ?? "",
    }));
  }

  function addStop() {
    setStops((rows) => {
      const last = rows[rows.length - 1];
      const nextDay = last?.dayNumber || "1";
      const nextDate = last?.visitDate || draft.travelDate || "";
      const nextIndex = rows.length;
      setEditingStopIndex(nextIndex);
      return [...rows, blankStop(nextDay, nextDate)];
    });
  }

  function updateStop(index: number, key: keyof StopDraft, value: string) {
    setStops((rows) =>
      rows.map((row, position) => {
        if (position !== index) return row;
        const updated = { ...row, [key]: value };
        if (key === "dayNumber" && draft.travelDate) {
          const num = Number(value);
          if (Number.isInteger(num) && num >= 1) {
            const d = new Date(`${draft.travelDate}T00:00:00.000Z`);
            if (Number.isFinite(d.getTime())) {
              d.setUTCDate(d.getUTCDate() + num - 1);
              const computed = d.toISOString().slice(0, 10);
              if (!draft.returnDate || computed <= draft.returnDate) {
                updated.visitDate = computed;
              }
            }
          }
        }
        return updated;
      }),
    );
  }

  function removeStop(index: number) {
    setStops((rows) => rows.filter((_, position) => position !== index));
    setEditingStopIndex(null);
  }

  function collectIssues(): ValidationIssue[] {
    const found: ValidationIssue[] = [];
    const nextPricingErrors: Record<string, string> = {};
    if (user?.role === "SUPER_ADMIN" && agencies.length > 1 && !agencyId) {
      found.push({
        key: "agencyId",
        step: 1,
        label: "Agency",
        message: "Select an agency.",
      });
    }
    if (!(draft.branchIds.length || draft.branchId)) {
      found.push({
        key: "branchIds",
        step: 1,
        label: "Branches",
        message: "Select at least one branch.",
      });
    }
    if (!draft.routeId) {
      found.push({
        key: "routeId",
        step: 1,
        label: "Route",
        message: "Select a route.",
      });
    }
    if (!draft.busId) {
      found.push({
        key: "busId",
        step: 1,
        label: "Bus",
        message: "Select a bus and seat layout.",
      });
    } else if (selectedBusConflict) {
      found.push({
        key: "busId",
        step: 1,
        label: "Bus",
        message: `The selected bus is already assigned to an overlapping trip (${selectedBusConflict.tripCode}). Choose another bus.`,
      });
    }
    if (!draft.travelDate) {
      found.push({
        key: "travelDate",
        step: 1,
        label: "Start date",
        message: "Choose a start date.",
      });
    } else if (!tripId && draft.travelDate < todayInIndia()) {
      found.push({
        key: "travelDate",
        step: 1,
        label: "Start date",
        message: "Start date must be today or in the future.",
      });
    }
    if (!draft.returnDate) {
      found.push({
        key: "returnDate",
        step: 1,
        label: "End date",
        message: "Choose an end date.",
      });
    } else if (draft.travelDate && draft.returnDate < draft.travelDate) {
      found.push({
        key: "returnDate",
        step: 1,
        label: "End date",
        message: "End date must be on or after the start date.",
      });
    }

    const stopErrors = validateTourStops(stops, draft);
    Object.entries(stopErrors).forEach(([key, msg]) => {
      found.push({ key, step: 2, label: "Day-wise plan", message: msg });
    });

    const categories = prices.filter((price) => price.kind === "PRICE");
    if (
      !categories.length ||
      categories.filter((price) => price.isDefault).length !== 1 ||
      categories.some((price) => !price.busType || !price.seatType)
    ) {
      const msg = "Add at least one seat category price and choose a default.";
      nextPricingErrors.categories = msg;
      found.push({
        key: "categories",
        step: 3,
        label: "Seat pricing",
        message: msg,
      });
    }
    prices.forEach((price, index) => {
      if (
        !price.label.trim() ||
        !price.amount.trim() ||
        !Number.isFinite(Number(price.amount)) ||
        Number(price.amount) < 0.01 ||
        (price.amountType === "PERCENTAGE" && Number(price.amount) > 100)
      ) {
        const msg = `Complete price or discount ${index + 1} with a valid amount.`;
        nextPricingErrors[`price-${index}`] = msg;
        found.push({
          key: `price-${index}`,
          step: 3,
          label: price.label || `Pricing item ${index + 1}`,
          message: msg,
        });
      }
      if (
        price.kind === "DISCOUNT" &&
        price.audience === "CUSTOM" &&
        !price.label.trim()
      ) {
        const msg = "Name this custom discount.";
        nextPricingErrors[`price-${index}`] = msg;
        found.push({
          key: `price-${index}`,
          step: 3,
          label: "Custom discount",
          message: msg,
        });
      }
    });
    setPricingErrors(nextPricingErrors);
    if (
      draft.capacity.trim() &&
      (!Number.isInteger(Number(draft.capacity)) || Number(draft.capacity) < 1)
    ) {
      found.push({
        key: "capacity",
        step: 3,
        label: "Total places",
        message: "Total places must be at least 1.",
      });
    }

    if (!tripId && repeatChoice === "REPEAT") {
      if (repeatStyle === "WEEKLY" && !weekdays.length) {
        found.push({
          key: "weekdays",
          step: 4,
          label: "Schedule days",
          message: "Select at least one weekday to repeat.",
        });
      }
      if (repeatStyle === "WEEKLY" && repeatEndDate && draft.travelDate) {
        if (
          repeatEndDate < draft.travelDate ||
          Date.parse(`${repeatEndDate}T00:00:00.000Z`) -
            Date.parse(`${draft.travelDate}T00:00:00.000Z`) >
            365 * 86_400_000
        ) {
          found.push({
            key: "repeatEndDate",
            step: 4,
            label: "Until date",
            message: "End date must be within one year of the start date.",
          });
        }
      }
      if (repeatStyle === "DATES" && !exactDates.length) {
        found.push({
          key: "exactDates",
          step: 4,
          label: "Schedule dates",
          message: "Select at least one repeat date on the calendar.",
        });
      }
      if (repeatDatesPreview.length === 0) {
        found.push({
          key: "repeatSchedule",
          step: 4,
          label: "Schedule",
          message: "Selected schedule does not produce any valid dates.",
        });
      }
    }

    return found;
  }

  function handleNextStep(targetStep: number) {
    const stepIssues = collectIssues().filter((item) => item.step === step);
    if (stepIssues.length > 0) {
      setIssues(stepIssues);
      setError(stepIssues[0].message);
      return;
    }
    setIssues([]);
    goToStep(targetStep);
  }

  async function save() {
    if (saveInFlight.current || created) return;
    const allIssues = collectIssues();
    if (allIssues.length > 0) {
      setIssues(allIssues);
      setError("Please fill all required tour package details before saving.");
      return;
    }
    if (
      tripId &&
      bookingCount > 0 &&
      !(await confirm({
        title: "Save tour changes?",
        description:
          "This tour package already has bookings. Changes may affect existing travellers. Save changes?",
        confirmLabel: "Save changes",
      }))
    ) {
      return;
    }

    saveInFlight.current = true;
    setSaving(true);
    setError("");
    setIssues([]);

    try {
      const effectiveBranchId =
        draft.branchId || user?.branchId || availableBranches[0]?.id || "";
      const submittedPrices = prices;
      const baseFare = Number(
        submittedPrices.find((p) => p.kind === "PRICE" && p.isDefault)
          ?.amount ??
          submittedPrices.find((p) => p.kind === "PRICE")?.amount ??
          0,
      );
      const isNewRoute = draft.routeMode === "new" || !draft.routeId;
      const basePayload = {
        agencyId: agencyId || "default",
        branchId: effectiveBranchId,
        branchIds: draft.branchIds.length
          ? draft.branchIds
          : [effectiveBranchId],
        type: "TOUR" as const,
        routeId: !isNewRoute ? draft.routeId : undefined,
        newRoute: isNewRoute
          ? {
              name: draft.routeName.trim(),
              code: routeCode,
              source: draft.source.trim(),
              destination: draft.destination.trim(),
            }
          : undefined,
        tripCode: draft.tripCode.trim(),
        travelDate: new Date(`${draft.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: draft.departureTime
          ? istTime(draft.departureTime).toISOString()
          : null,
        arrivalTime: draft.arrivalTime
          ? istTime(draft.arrivalTime).toISOString()
          : null,
        busId: draft.busId || null,
        driverId: draft.driverId || null,
        capacity: draft.capacity.trim() ? Number(draft.capacity) : null,
        fare: baseFare,
        returnDate: draft.returnDate || null,
        durationDays: draft.durationDays ? Number(draft.durationDays) : null,
        prices: submittedPrices.map((p) => ({
          kind: p.kind,
          label: p.label.trim(),
          amount: Number(p.amount),
          amountType: p.amountType,
          basis: p.basis,
          audience: p.audience || null,
          details: p.details || null,
          busType: p.busType ?? null,
          seatType: p.seatType ?? null,
          berthType: p.berthType ?? null,
          isDefault: p.isDefault ?? false,
        })),
        status: draft.status,
        itinerary: stops.map((s) => ({
          kind: s.kind || "STOP",
          city: s.city || null,
          title: s.title || null,
          place: s.place || null,
          dayNumber: s.dayNumber ? Number(s.dayNumber) : null,
          visitDate: s.visitDate || null,
          arrivalTime: s.arrivalTime
            ? istTime(s.arrivalTime).toISOString()
            : null,
          departureTime: s.departureTime
            ? istTime(s.departureTime).toISOString()
            : null,
          overnight: s.overnight || null,
          notes: s.notes || null,
        })),
      };

      const repeatingTour = !tripId && repeatChoice === "REPEAT";
      if (repeatingTour) {
        const datesToCreate = repeatDatesPreview;
        const seriesId = randomUuid();
        const startDate = new Date(`${draft.travelDate}T00:00:00.000Z`);
        const baseCode = draft.tripCode.trim().slice(0, 29);
        const shiftIso = (value: string | null | undefined, offset: number) => {
          if (!value) return value ?? null;
          const date = new Date(value);
          date.setUTCDate(date.getUTCDate() + offset);
          return date.toISOString();
        };

        const createdTrips: Trip[] = [];
        const skipped: { date: string; reason: string }[] = [];
        let sharedRouteId = basePayload.routeId;

        for (const dateStr of datesToCreate) {
          const delta = Math.round(
            (new Date(`${dateStr}T00:00:00.000Z`).getTime() -
              startDate.getTime()) /
              86_400_000,
          );
          try {
            const createdRow = await createTrip({
              ...basePayload,
              routeId: sharedRouteId,
              newRoute: sharedRouteId ? undefined : basePayload.newRoute,
              seriesId,
              tripCode: `${baseCode}-${dateStr.replaceAll("-", "")}`,
              travelDate: new Date(`${dateStr}T00:00:00.000Z`).toISOString(),
              returnDate: draft.returnDate
                ? (shiftIso(
                    new Date(`${draft.returnDate}T00:00:00.000Z`).toISOString(),
                    delta,
                  )?.slice(0, 10) ?? null)
                : null,
              departureTime: shiftIso(basePayload.departureTime, delta),
              arrivalTime: shiftIso(basePayload.arrivalTime, delta),
              itinerary: basePayload.itinerary.map((stop) => ({
                ...stop,
                visitDate:
                  shiftIso(stop.visitDate, delta)?.slice(0, 10) ?? null,
                arrivalTime: shiftIso(stop.arrivalTime, delta),
                departureTime: shiftIso(stop.departureTime, delta),
              })),
            });
            if (!sharedRouteId && createdRow.route?.id) {
              sharedRouteId = createdRow.route.id;
            }
            createdTrips.push(createdRow);
          } catch (cause) {
            skipped.push({
              date: dateStr,
              reason:
                cause instanceof Error
                  ? cause.message
                  : "Unable to create this departure.",
            });
          }
        }

        const firstCreated = createdTrips[0];
        if (!firstCreated) {
          throw new Error(
            skipped.map((x) => `${x.date}: ${x.reason}`).join(" · ") ||
              "No tour packages were created.",
          );
        }
        if (draftId) await completeTripDraft(draftId, firstCreated.id);
        if (onSaved) {
          onSaved(firstCreated);
          return;
        }
        setCreated({
          type: "TOUR",
          tripId: firstCreated.id,
          tripCode: firstCreated.tripCode,
          count: createdTrips.length,
          skipped,
          travelDate: draft.travelDate,
          returnDate: draft.returnDate,
          durationDays: draft.durationDays,
          capacity: draft.capacity,
          stops: stops.map((s) => ({
            ...s,
            dayNumber: s.dayNumber ? Number(s.dayNumber) : null,
          })),
          prices: submittedPrices.map((p) => ({
            ...p,
            amount: Number(p.amount),
          })),
        });
        return;
      }

      const saved = tripId
        ? await updateTrip(tripId, basePayload)
        : await createTrip(basePayload);
      if (onSaved) {
        onSaved(saved);
      } else if (tripId) {
        router.push(`/dashboard/tours/${saved.id}`);
        router.refresh();
      } else {
        if (draftId) await completeTripDraft(draftId, saved.id);
        setCreated({
          type: "TOUR",
          tripId: saved.id,
          tripCode: saved.tripCode,
          count: 1,
          skipped: [],
          travelDate: draft.travelDate,
          returnDate: draft.returnDate,
          durationDays: draft.durationDays,
          capacity: draft.capacity,
          stops: stops.map((s) => ({
            ...s,
            dayNumber: s.dayNumber ? Number(s.dayNumber) : null,
          })),
          prices: submittedPrices.map((p) => ({
            ...p,
            amount: Number(p.amount),
          })),
        });
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save tour package.",
      );
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  async function saveDraftAndExit() {
    setSaving(true);
    try {
      const saved = await saveTripDraft({
        id: draftId,
        agencyId: agencyId || "default",
        tripCode: draft.tripCode,
        data: {
          draft,
          stops,
          prices,
          pricingBusTypes: selectedBusTypes,
          pricingSeatTypes: selectedSeatTypes,
          step,
          wizardVersion: 3,
          tourRepeatMode: repeatChoice === "REPEAT" ? repeatStyle : "NONE",
          weekly: { weekdays, endDate: repeatEndDate, dayTimings: [] },
          tourDates: exactDates,
        },
      });
      discardedRef.current = true;
      router.push(
        `/dashboard/tours?draftSaved=${encodeURIComponent(saved.tripCode)}`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save draft.",
      );
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    autoSavePayloadRef.current =
      !tripId &&
      !created &&
      !saving &&
      Boolean(
        draft.routeId ||
        draft.source.trim() ||
        draft.destination.trim() ||
        draft.routeName.trim(),
      )
        ? {
            enabled: true,
            draftId,
            agencyId: agencyId || "default",
            tripCode: draft.tripCode,
            data: {
              draft,
              stops,
              prices,
              pricingBusTypes: selectedBusTypes,
              pricingSeatTypes: selectedSeatTypes,
              step,
              wizardVersion: 3,
              tourRepeatMode: repeatChoice === "REPEAT" ? repeatStyle : "NONE",
              weekly: { weekdays, endDate: repeatEndDate, dayTimings: [] },
              tourDates: exactDates,
            },
          }
        : null;
  });

  useEffect(() => {
    return () => {
      const payload = autoSavePayloadRef.current;
      if (payload?.enabled && !discardedRef.current) {
        void saveTripDraft({
          id: payload.draftId,
          agencyId: payload.agencyId,
          tripCode: payload.tripCode,
          data: payload.data,
        }).catch(() => {});
      }
    };
  }, []);

  if (loading) return <RecordSkeleton />;
  if (created) {
    return (
      <TripCreated
        result={created}
        source={draft.source || selectedRoute?.source || ""}
        destination={draft.destination || selectedRoute?.destination || ""}
        routeName={draft.routeName || selectedRoute?.name || "Tour package"}
        departure={created.departure || draft.travelDate}
        agencyName={user?.agencyName ?? "Travel Agency"}
        contact={user?.email ?? ""}
      />
    );
  }
  if (
    user &&
    user.role !== "SUPER_ADMIN" &&
    !user.permissions.includes(tripId ? "trip:update" : "trip:create")
  ) {
    return (
      <div className="state-message">
        You do not have permission to change tour packages.
      </div>
    );
  }

  const issueFor = (key: string) =>
    issues.find((item) => item.key === key)?.message;
  const scheduleSummary =
    !tripId && repeatChoice === "REPEAT"
      ? repeatStyle === "WEEKLY" && weekdays.length > 0
        ? `Every ${weekdays
            .map(
              (idx) => WEEKDAY_BUTTONS.find((w) => w.index === idx)?.full ?? "",
            )
            .filter(Boolean)
            .join(", ")} · ${repeatDatesPreview.length} dates`
        : `${repeatDatesPreview.length} dates`
      : draft.travelDate
        ? `Once · ${formatShortRange(draft.travelDate)}`
        : "Once";

  return (
    <div className="twiz-page">
      <header className="twiz-header">
        <div className="twiz-header-left">
          <button
            type="button"
            className="twiz-back-btn"
            aria-label={step > 1 ? "Previous step" : "Back to tour packages"}
            onClick={() => {
              if (step > 1) goToStep(step - 1);
              else if (tripId) router.push(`/dashboard/tours/${tripId}`);
              else if (onCancel) onCancel();
              else router.push("/dashboard/tours");
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1>{tripId ? "Edit tour package" : "New tour package"}</h1>
            <p className="twiz-step-sub">
              Step {step} / 5{step === 2 ? " · Optional" : ""}
              {step === 5 ? " · Review" : ""}
            </p>
          </div>
        </div>

        {tripId ? (
          <Link
            prefetch={false}
            href={`/dashboard/tours/${encodeURIComponent(tripId)}`}
            className="twiz-cancel-btn"
          >
            <X size={15} />
            <span>Cancel</span>
          </Link>
        ) : (
          <button
            type="button"
            className="twiz-cancel-btn"
            onClick={() => setCancelOpen(true)}
          >
            <X size={15} />
            <span>Cancel</span>
          </button>
        )}
      </header>

      <nav className="twiz-stepper" aria-label="Tour package setup steps">
        <div className="twiz-mobile-stepper">
          <button
            type="button"
            className="twiz-mobile-nav-btn"
            aria-label="Previous step"
            disabled={saving || step <= 1}
            onClick={() => goToStep(step - 1)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <div className="twiz-mobile-step-pill">
            <span className="twiz-step-circle">{step}</span>
            <strong>{WIZARD_STEPS[step - 1]}</strong>
          </div>
          <button
            type="button"
            className="twiz-mobile-nav-btn"
            aria-label="Next step"
            disabled={saving || step >= WIZARD_STEPS.length}
            onClick={() => goToStep(step + 1)}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="twiz-steps-row">
          {WIZARD_STEPS.map((label, index) => {
            const stepNum = index + 1;
            const isActive = step === stepNum;
            const isDone = step > stepNum;
            return (
              <div key={label} className="twiz-steps-row">
                <button
                  type="button"
                  className={`twiz-step-btn ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""}`}
                  aria-current={isActive ? "step" : undefined}
                  disabled={saving}
                  onClick={() => goToStep(stepNum)}
                >
                  <span className="twiz-step-circle">
                    {isDone ? <Check size={13} strokeWidth={3} /> : stepNum}
                  </span>
                  <span>{label}</span>
                </button>
                {index < WIZARD_STEPS.length - 1 && (
                  <span className="twiz-step-connector" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      </nav>

      {(error || issues.length > 0) && (
        <div className="twiz-alert-error" role="alert">
          <strong>{error || issues[0]?.message}</strong>
          {issues.length > 0 && (
            <div className="twiz-alert-links">
              {issues.map((item) => (
                <button
                  key={`${item.step}-${item.key}`}
                  type="button"
                  className="twiz-alert-jump"
                  onClick={() => {
                    goToStep(item.step);
                    requestAnimationFrame(() =>
                      formRef.current
                        ?.querySelector<HTMLElement>(`[name="${item.key}"]`)
                        ?.focus(),
                    );
                  }}
                >
                  Step {item.step}: {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <form
        ref={formRef}
        noValidate
        className="twiz-card"
        onSubmit={(event) => {
          event.preventDefault();
          if (step < 5) handleNextStep(step + 1);
          else void save();
        }}
      >
        {step === 1 && (
          <>
            {user?.role === "SUPER_ADMIN" && agencies.length > 1 && (
              <label className="twiz-field">
                <span className="twiz-field-label">
                  Agency <RequiredMark required />
                </span>
                <CustomSelect
                  name="agencyId"
                  className="twiz-control"
                  value={draft.agencyId}
                  onChange={(e) => {
                    setField("agencyId", e.target.value);
                    setBranchesField([]);
                  }}
                >
                  <option value="">Select agency</option>
                  {agencies.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </CustomSelect>
              </label>
            )}

            <div className="twiz-field">
              <BranchMultiSelect
                branches={availableBranches}
                selectedIds={draft.branchIds}
                onChange={setBranchesField}
                currentBranchId={user?.branchId ?? undefined}
                label="Branches"
                required
              />
              {issueFor("branchIds") && (
                <span className="twiz-field-error">
                  {issueFor("branchIds")}
                </span>
              )}
            </div>

            <label className="twiz-field">
              <span className="twiz-field-label">
                Route <RequiredMark required />
              </span>
              <CustomSelect
                name="routeId"
                className={`twiz-control ${issueFor("routeId") ? "is-invalid" : ""}`}
                value={draft.routeId}
                onChange={(e) => {
                  if (e.target.value === "__add_new__") {
                    setQuickCreateKind("route");
                    return;
                  }
                  setIssues((prev) =>
                    prev.filter((item) => item.key !== "routeId"),
                  );
                  chooseExistingRoute(e.target.value);
                }}
              >
                <option value="">Select route</option>
                <option value="__add_new__">+ Add new route</option>
                {visibleRoutes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.source} → {r.destination || r.name} ({r.code})
                  </option>
                ))}
              </CustomSelect>
              {selectedRoute && (
                <span
                  className="twiz-field-label"
                  style={{ fontWeight: 500, opacity: 0.8 }}
                >
                  {selectedRoute.name} · {selectedRoute.source} →{" "}
                  {selectedRoute.destination}
                  {selectedRoute.distanceKm
                    ? ` · ${selectedRoute.distanceKm} km`
                    : ""}
                </span>
              )}
              {issueFor("routeId") && (
                <span className="twiz-field-error">{issueFor("routeId")}</span>
              )}
            </label>

            <div className="twiz-grid-3">
              <label className="twiz-field">
                <span className="twiz-field-label">
                  Start date <RequiredMark required />
                </span>
                <div className="twiz-input-wrap">
                  <Calendar
                    size={16}
                    className="twiz-input-icon"
                    aria-hidden="true"
                  />
                  <input
                    required
                    type="date"
                    name="travelDate"
                    min={!tripId ? todayInIndia() : undefined}
                    className={`twiz-control has-left-icon ${issueFor("travelDate") ? "is-invalid" : ""}`}
                    value={draft.travelDate}
                    onChange={(e) => setField("travelDate", e.target.value)}
                  />
                </div>
                {issueFor("travelDate") && (
                  <span className="twiz-field-error">
                    {issueFor("travelDate")}
                  </span>
                )}
              </label>

              <label className="twiz-field">
                <span className="twiz-field-label">
                  End date <RequiredMark required />
                </span>
                <div className="twiz-input-wrap">
                  <Calendar
                    size={16}
                    className="twiz-input-icon"
                    aria-hidden="true"
                  />
                  <input
                    required
                    type="date"
                    name="returnDate"
                    min={draft.travelDate}
                    className={`twiz-control has-left-icon ${issueFor("returnDate") ? "is-invalid" : ""}`}
                    value={draft.returnDate}
                    onChange={(e) => setField("returnDate", e.target.value)}
                  />
                </div>
                {issueFor("returnDate") && (
                  <span className="twiz-field-error">
                    {issueFor("returnDate")}
                  </span>
                )}
              </label>

              <label className="twiz-field">
                <span className="twiz-field-label">Duration (auto)</span>
                <input
                  readOnly
                  tabIndex={-1}
                  aria-label="Calculated tour duration"
                  className="twiz-control"
                  value={(() => {
                    const days = Number(
                      draft.durationDays ||
                        (draft.travelDate
                          ? countTourDays(draft.travelDate, draft.returnDate)
                          : "0"),
                    );
                    if (!days) return "";
                    const nights = Math.max(0, days - 1);
                    return `${days} ${days === 1 ? "Day" : "Days"} / ${nights} ${nights === 1 ? "Night" : "Nights"}`;
                  })()}
                  placeholder="Auto-calculated"
                />
              </label>
            </div>

            <label className="twiz-field">
              <span className="twiz-field-label">
                Departure time (optional)
              </span>
              <div className="twiz-input-wrap">
                <Clock
                  size={16}
                  className="twiz-input-icon"
                  aria-hidden="true"
                />
                <input
                  type="time"
                  name="departureTime"
                  className="twiz-control has-left-icon"
                  value={
                    draft.departureTime ? draft.departureTime.slice(11, 16) : ""
                  }
                  onChange={(e) => {
                    const hhmm = e.target.value;
                    const baseDate = draft.travelDate || todayInIndia();
                    setField(
                      "departureTime",
                      hhmm ? `${baseDate}T${hhmm}` : "",
                    );
                  }}
                />
              </div>
            </label>

            <div className="twiz-grid-2">
              <label className="twiz-field">
                <span className="twiz-field-label">Bus *</span>
                <CustomSelect
                  name="busId"
                  className="twiz-control"
                  value={draft.busId}
                  required
                  onChange={(e) => {
                    if (e.target.value === "__add_new__") {
                      setQuickCreateKind("bus");
                      return;
                    }
                    selectBus(e.target.value);
                  }}
                >
                  <option value="">Select bus</option>
                  <option value="__add_new__">+ Add new bus</option>
                  {availableBuses.map((bus) => {
                    const seatLabel =
                      bus.busType === "SEATER_SLEEPER"
                        ? "Seater / Sleeper"
                        : bus.busType === "SLEEPER"
                          ? "Sleeper"
                          : "Seater";
                    const operatorLabel =
                      bus.operator?.name || bus.operatorName || "Self";
                    const inUseTrip = findInUseTripForBus(bus.id);
                    const isDisabled = Boolean(inUseTrip);
                    return (
                      <option key={bus.id} value={bus.id} disabled={isDisabled}>
                        {bus.busNumber} · {seatLabel} ({bus.totalSeats} seats) ·{" "}
                        {operatorLabel}
                        {isDisabled && inUseTrip
                          ? ` · In use (${inUseTrip.tripCode})`
                          : ""}
                      </option>
                    );
                  })}
                </CustomSelect>
                {selectedBusConflict && (
                  <small
                    style={{ color: "#b91c1c", fontSize: 12, fontWeight: 600 }}
                  >
                    Already assigned to overlapping trip (
                    {selectedBusConflict.tripCode}). Please select another bus.
                  </small>
                )}
                {selectedBus && (
                  <span
                    className="twiz-field-label"
                    style={{ fontWeight: 500, opacity: 0.8 }}
                  >
                    {selectedBus.busType} ·{" "}
                    {selectedBus.climate === "AC" ? "AC" : "Non-AC"} ·{" "}
                    {selectedBus.totalSeats} seats
                    {selectedBus.registrationNumber
                      ? ` · ${selectedBus.registrationNumber}`
                      : ""}
                    {selectedBus.operator?.name
                      ? ` · ${selectedBus.operator.name}`
                      : ""}
                  </span>
                )}
              </label>

              <label className="twiz-field">
                <span className="twiz-field-label">Driver (optional)</span>
                <CustomSelect
                  name="driverId"
                  className="twiz-control"
                  value={draft.driverId}
                  onChange={(e) => {
                    if (e.target.value === "__add_new__") {
                      setQuickCreateKind("driver");
                      return;
                    }
                    setField("driverId", e.target.value);
                  }}
                >
                  <option value="">Select driver (optional)</option>
                  <option value="__add_new__">+ Add new driver</option>
                  {availableDrivers.map((driver) => {
                    const inUseTrip = findInUseTripForDriver(driver.id);
                    const isDisabled = Boolean(
                      inUseTrip && driver.id !== draft.driverId,
                    );
                    return (
                      <option
                        key={driver.id}
                        value={driver.id}
                        disabled={isDisabled}
                      >
                        {driver.firstName} {driver.lastName} ·{" "}
                        {driver.operator?.name || "Self"}
                        {isDisabled && inUseTrip
                          ? ` · In use (${inUseTrip.tripCode})`
                          : ""}
                      </option>
                    );
                  })}
                </CustomSelect>
                {selectedDriver && (
                  <span
                    className="twiz-field-label"
                    style={{ fontWeight: 500, opacity: 0.8 }}
                  >
                    {selectedDriver.firstName} {selectedDriver.lastName} ·{" "}
                    {selectedDriver.operator?.name || "Self"} ·{" "}
                    {selectedDriver.phone}
                    {selectedDriver.licenseNumber
                      ? ` · Lic: ${selectedDriver.licenseNumber}`
                      : ""}
                  </span>
                )}
              </label>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="twiz-plan-header">
              <h2>
                Day 1
                {draft.travelDate
                  ? ` · ${new Date(`${draft.travelDate}T00:00:00.000Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}`
                  : ""}
              </h2>
              <button type="button" className="twiz-add-pill" onClick={addStop}>
                <Plus size={15} aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>

            {stops.length === 0 ? (
              <div className="twiz-plan-empty">
                <p>No day-wise stops added yet.</p>
                <button
                  type="button"
                  className="twiz-add-pill"
                  onClick={addStop}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>Add first stop</span>
                </button>
              </div>
            ) : (
              <div className="twiz-plan-list">
                {stops.map((stop, index) => {
                  const isEditing = editingStopIndex === index;
                  return (
                    <div key={index} className="twiz-plan-item">
                      <div className="twiz-plan-row">
                        <div className="twiz-plan-left">
                          <span className="twiz-plan-icon" aria-hidden="true">
                            <MapPin size={17} />
                          </span>
                          <div className="twiz-plan-text">
                            <strong>
                              {stop.title ||
                                stop.place ||
                                stop.city ||
                                `Schedule item ${index + 1}`}
                            </strong>
                            <span>
                              {stop.dayNumber && Number(stop.dayNumber) > 1
                                ? `Day ${stop.dayNumber} · `
                                : ""}
                              {stopTimeSubtitle(stop)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="twiz-edit-pill"
                          onClick={() =>
                            setEditingStopIndex(isEditing ? null : index)
                          }
                        >
                          {isEditing ? "Done" : "Edit"}
                        </button>
                      </div>

                      {isEditing && (
                        <div className="twiz-plan-editor">
                          <div className="twiz-grid-2">
                            <label className="twiz-field">
                              <span className="twiz-field-label">
                                Activity / Title
                              </span>
                              <input
                                className="twiz-control"
                                value={stop.title}
                                onChange={(e) =>
                                  updateStop(index, "title", e.target.value)
                                }
                                placeholder="e.g. Depart from Anand"
                              />
                            </label>
                            <label className="twiz-field">
                              <span className="twiz-field-label">Type</span>
                              <CustomSelect
                                className="twiz-control"
                                value={stop.kind}
                                onChange={(e) =>
                                  updateStop(index, "kind", e.target.value)
                                }
                              >
                                <option value="STOP">Travel stop</option>
                                <option value="MEAL">Meal</option>
                                <option value="HOTEL">Hotel / stay</option>
                                <option value="ACTIVITY">Activity</option>
                                <option value="OTHER">Other</option>
                              </CustomSelect>
                            </label>
                            <label className="twiz-field">
                              <span className="twiz-field-label">City</span>
                              <LocationInput
                                kind="city"
                                className="twiz-control"
                                value={stop.city}
                                onValueChange={(value) =>
                                  updateStop(index, "city", value)
                                }
                                placeholder="City"
                              />
                            </label>
                            <label className="twiz-field">
                              <span className="twiz-field-label">
                                Place / Hotel
                              </span>
                              <input
                                className="twiz-control"
                                value={stop.place}
                                onChange={(e) =>
                                  updateStop(index, "place", e.target.value)
                                }
                                placeholder="Pickup point or hotel"
                              />
                            </label>
                            <label className="twiz-field">
                              <span className="twiz-field-label">
                                Day number
                              </span>
                              <input
                                type="number"
                                min="1"
                                className="twiz-control"
                                value={stop.dayNumber}
                                onChange={(e) =>
                                  updateStop(index, "dayNumber", e.target.value)
                                }
                              />
                            </label>
                            <label className="twiz-field">
                              <span className="twiz-field-label">Time</span>
                              <input
                                type="time"
                                className="twiz-control"
                                value={
                                  stop.arrivalTime
                                    ? stop.arrivalTime.slice(11, 16)
                                    : ""
                                }
                                onChange={(e) => {
                                  const dateBase =
                                    stop.visitDate ||
                                    draft.travelDate ||
                                    todayInIndia();
                                  updateStop(
                                    index,
                                    "arrivalTime",
                                    e.target.value
                                      ? `${dateBase}T${e.target.value}`
                                      : "",
                                  );
                                }}
                              />
                            </label>
                          </div>
                          <div className="twiz-plan-editor-actions">
                            <button
                              type="button"
                              className="twiz-action-pill is-danger"
                              onClick={() => removeStop(index)}
                            >
                              Remove stop
                            </button>
                            <button
                              type="button"
                              className="twiz-edit-pill"
                              onClick={() => setEditingStopIndex(null)}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="twiz-info-banner" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                If you do not want to add a day-wise plan, press
                &ldquo;Skip&rdquo;.
              </span>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="twiz-plan-header">
              <h2 className="twiz-section-title">
                Seat pricing &amp; discounts
              </h2>
            </div>

            <div className="twiz-info-banner" role="note">
              <BusIcon size={16} aria-hidden="true" />
              <span>
                {selectedBus ? (
                  <>
                    Selected bus: <strong>{selectedBus.busNumber}</strong> ·{" "}
                    {selectedBus.busType === "SEATER_SLEEPER"
                      ? "Seater / Sleeper"
                      : selectedBus.busType === "SLEEPER"
                        ? "Sleeper"
                        : "Seater"}{" "}
                    · {selectedBus.climate === "AC" ? "AC" : "Non-AC"} ·{" "}
                    {selectedBus.totalSeats} seats ·{" "}
                    {selectedBus.operator?.name ||
                      selectedBus.operatorName ||
                      "Self"}
                  </>
                ) : (
                  "No bus selected yet — you can set pricing now and assign a bus later."
                )}
              </span>
            </div>

            <TourPricingEditor
              mode="tour"
              prices={prices}
              setPrices={setPrices}
              selectedBusTypes={selectedBusTypes}
              setSelectedBusTypes={setSelectedBusTypes}
              selectedSeatTypes={selectedSeatTypes}
              setSelectedSeatTypes={setSelectedSeatTypes}
              errors={pricingErrors}
              setErrors={setPricingErrors}
            />

            <div className="twiz-info-banner" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                Children below 5 years travel free without occupying a seat.
              </span>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            {tripId ? (
              <div className="twiz-grid-2">
                <label className="twiz-field">
                  <span className="twiz-field-label">Package status</span>
                  <CustomSelect
                    className="twiz-control"
                    value={draft.status}
                    onChange={(e) => setField("status", e.target.value)}
                  >
                    <option value="SCHEDULED">Active (Scheduled)</option>
                    <option value="IN_PROGRESS">In progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </CustomSelect>
                </label>
                <div className="twiz-info-banner" role="note">
                  <Info size={16} aria-hidden="true" />
                  <span>
                    Repeat schedule applies only when creating a new series.
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="twiz-field">
                  <span className="twiz-field-label">
                    How often will it run
                  </span>
                  <div
                    className="twiz-repeat-toggles"
                    role="group"
                    aria-label="Package frequency"
                  >
                    <button
                      type="button"
                      className={`twiz-repeat-option ${repeatChoice === "ONCE" ? "is-active" : ""}`}
                      onClick={() => setRepeatChoice("ONCE")}
                    >
                      Once (single tour)
                    </button>
                    <button
                      type="button"
                      className={`twiz-repeat-option ${repeatChoice === "REPEAT" ? "is-active" : ""}`}
                      onClick={() => setRepeatChoice("REPEAT")}
                    >
                      Repeat (multiple tours)
                    </button>
                  </div>
                </div>

                {repeatChoice === "REPEAT" &&
                  (() => {
                    const days = Number(draft.durationDays) || 1;
                    const formatChipRange = (d: string) => {
                      const s = new Date(`${d}T00:00:00.000Z`);
                      if (days > 1 && !Number.isNaN(s.getTime())) {
                        return formatShortRange(
                          d,
                          new Date(s.getTime() + (days - 1) * 86400000)
                            .toISOString()
                            .slice(0, 10),
                        );
                      }
                      return formatShortRange(d);
                    };
                    const repeatOnlyDates = exactDates
                      .filter((d) => d && d !== draft.travelDate)
                      .sort();
                    return (
                      <>
                        <div className="tour-repeat-step">
                          <div className="tour-repeat-detail-panel tour-repeat-dates-panel">
                            <h3>Select tour package dates</h3>
                            <div className="tour-repeat-dates-layout">
                              <div className="tour-repeat-calendar-pane">
                                <TourRepeatCalendar
                                  startDate={draft.travelDate}
                                  primaryDate={draft.travelDate}
                                  selected={repeatOnlyDates}
                                  onChange={setExactDates}
                                  durationDays={days}
                                  showSummary={false}
                                  itemLabel="tour package"
                                />
                              </div>
                              <div className="tour-repeat-selected-pane">
                                {draft.travelDate && (
                                  <div className="tour-repeat-base-date">
                                    <span>Tour date</span>
                                    <strong>
                                      {formatChipRange(draft.travelDate)}
                                    </strong>
                                  </div>
                                )}
                                <h4>
                                  Selected dates ({repeatOnlyDates.length})
                                </h4>
                                {repeatOnlyDates.length > 0 ? (
                                  <div className="tour-repeat-date-chips">
                                    {repeatOnlyDates.map((d) => {
                                      const label = formatChipRange(d);
                                      return (
                                        <button
                                          type="button"
                                          key={d}
                                          aria-label={`Remove ${label}`}
                                          onClick={() =>
                                            setExactDates((prev) =>
                                              prev.filter((item) => item !== d),
                                            )
                                          }
                                        >
                                          {label}{" "}
                                          <X size={13} aria-hidden="true" />
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="tour-repeat-empty">
                                    Choose dates on the calendar.
                                  </p>
                                )}
                                <p className="tour-repeat-info">
                                  <Info size={16} aria-hidden="true" /> The tour
                                  package will be available on these selected
                                  dates only.
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="twiz-info-banner" role="status">
                          <Calendar size={16} aria-hidden="true" />
                          <span>
                            {repeatDatesPreview.length > 0
                              ? `This will create ${repeatDatesPreview.length} ${repeatDatesPreview.length === 1 ? "date" : "dates"} (${repeatDatesPreview
                                  .slice(0, 4)
                                  .map((d) => formatChipRange(d))
                                  .join(
                                    " · ",
                                  )}${repeatDatesPreview.length > 4 ? ` +${repeatDatesPreview.length - 4} more` : ""})`
                              : "Select dates on the calendar to schedule repeat tours"}
                          </span>
                        </div>
                      </>
                    );
                  })()}
              </>
            )}
          </>
        )}

        {step === 5 && (
          <>
            <div className="twiz-review-grid">
              <div className="twiz-review-item">
                <span>Package</span>
                <strong>{draft.routeName || "Not set"}</strong>
              </div>
              <div className="twiz-review-item">
                <span>Route</span>
                <strong>
                  {draft.source || "—"} → {draft.destination || "Multiple"}
                </strong>
              </div>
              <div className="twiz-review-item">
                <span>Dates</span>
                <strong>
                  {formatShortRange(draft.travelDate, draft.returnDate)}
                </strong>
              </div>
              <div className="twiz-review-item">
                <span>Default price</span>
                <strong>
                  {formatInr(
                    Number(
                      (
                        prices.find((p) => p.kind === "PRICE" && p.isDefault) ??
                        prices.find((p) => p.kind === "PRICE")
                      )?.amount ?? 0,
                    ),
                  )}
                </strong>
              </div>
              <div className="twiz-review-item">
                <span>Seat categories</span>
                <strong>
                  {prices.filter((p) => p.kind === "PRICE").length} added
                </strong>
              </div>
              <div className="twiz-review-item">
                <span>Total seats</span>
                <strong>{draft.capacity || "Unlimited"}</strong>
              </div>
              <div className="twiz-review-item">
                <span>Schedule</span>
                <strong>{scheduleSummary}</strong>
              </div>
            </div>
          </>
        )}

        <div className="twiz-footer">
          {step > 1 && (
            <button
              type="button"
              className="twiz-btn-back"
              disabled={saving}
              onClick={() => goToStep(step - 1)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              className="twiz-btn-skip"
              disabled={saving}
              onClick={() => goToStep(3)}
            >
              <ArrowRight size={16} aria-hidden="true" />
              <span>Skip</span>
            </button>
          )}

          {step < 5 ? (
            <button type="submit" className="twiz-btn-next" disabled={saving}>
              <span>Next</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" className="twiz-btn-create" disabled={saving}>
              <Check size={17} aria-hidden="true" />
              <span>
                {saving
                  ? "Saving…"
                  : tripId
                    ? "Save changes"
                    : "Create tour package"}
              </span>
            </button>
          )}
        </div>
      </form>

      {cancelOpen && (
        <div
          className="trip-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCancelOpen(false);
          }}
        >
          <section
            className="trip-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-cancel-title"
          >
            <button
              type="button"
              className="trip-modal-close"
              aria-label="Close"
              onClick={() => setCancelOpen(false)}
            >
              ×
            </button>
            <h2 id="trip-cancel-title">Save as draft before leaving?</h2>
            <p>
              Save your progress to Drafts to resume later, or discard your
              entered details.
            </p>
            <div className="trip-modal-actions">
              <button
                type="button"
                className="twiz-btn-back"
                onClick={() => setCancelOpen(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="twiz-btn-skip"
                onClick={async () => {
                  discardedRef.current = true;
                  if (draftId) await deleteTripDraft(draftId);
                  if (onCancel) onCancel();
                  else router.push("/dashboard/tours");
                }}
              >
                Discard
              </button>
              <button
                type="button"
                className="twiz-btn-next"
                disabled={saving}
                onClick={() => void saveDraftAndExit()}
              >
                Save as draft
              </button>
            </div>
          </section>
        </div>
      )}
      {quickCreateKind && (
        <QuickCreateFleetModal
          kind={quickCreateKind}
          onClose={() => setQuickCreateKind(null)}
          onRouteCreated={async (created) => {
            setRoutes((prev) =>
              prev.some((r) => r.id === created.id)
                ? prev
                : [
                    {
                      ...(created as Route),
                      destination: created.destination ?? "",
                      status: "ACTIVE",
                    },
                    ...prev,
                  ],
            );
            chooseExistingRoute(created.id, created);
            try {
              const res = await getRoutes({ limit: "100" });
              setRoutes(res.data);
            } catch {
              // Keep optimistic route if refresh fails
            }
          }}
          onBusCreated={async (created) => {
            try {
              const res = await getBuses({ limit: "100" });
              setBuses(res.data);
            } catch {
              // Keep existing buses if refresh fails
            }
            setField("busId", created.id);
          }}
          onDriverCreated={async (created) => {
            try {
              const res = await getDrivers({ limit: "100" });
              setDrivers(res.data);
            } catch {
              // Keep existing drivers if refresh fails
            }
            setField("driverId", created.id);
          }}
        />
      )}
    </div>
  );
}
