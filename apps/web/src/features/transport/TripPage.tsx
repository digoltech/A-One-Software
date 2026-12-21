"use client";
import { BulkDeleteButton } from "../../ui/BulkDeleteButton";
import { DeleteRecordButton } from "../../ui/DeleteRecordButton";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { CustomSelect } from "../../ui/CustomSelect";
import { DraftsTable } from "../../ui/DraftsTable";
import {
  RecordVisibilitySelect,
  type RecordVisibility,
} from "../../ui/RecordVisibilitySelect";

import "../../styles/transport.css";

import { cn } from "../../lib/utils";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MapPin,
  Pencil,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { TripWizard } from "./TripWizard";
import { TripShareModal } from "./TripShareModal";
import {
  QuickCreateFleetModal,
  type QuickCreateFleetKind,
} from "./QuickCreateFleetModal";
import { WhatsAppIcon } from "../../ui/WhatsAppIcon";
import {
  useConfirmation,
  confirmStatusChange,
} from "../../ui/ConfirmationModal";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { SectionHeader } from "../../ui/SectionHeader";
import { RecordSkeleton, TableSkeleton } from "../../ui/Skeleton";
import { TableExportModal } from "../../ui/TableExportModal";
import "../../styles/experience.css";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createTrip,
  createRecurringTrips,
  deleteTripDraft,
  getBuses,
  getBranches,
  getDrivers,
  getRoutes,
  getTrips,
  getTrip,
  getTripDrafts,
  restoreTransportRecord,
  previewRecurringTrips,
  updateTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type Trip,
  type TripDraft,
  type PageResult,
  type RecurringTripInput,
} from "../auth/services/api-client";

type TripPeriodFilter = "" | "week" | "month" | "upcoming";
type TripSortKey =
  "code" | "package" | "route" | "date" | "places" | "branch" | "status";

function todayInIndia() {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

function formatTripShortDate(value: string, locale: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(locale || "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function tripPackageName(trip: Trip) {
  const name = trip.route.name?.trim();
  if (name) return name;
  return `${trip.route.source} → ${trip.route.destination || "Multiple"}`;
}

function tripRouteLabel(trip: Trip) {
  return `${trip.route.source} → ${trip.route.destination || "Multiple"}`;
}

function tripPlacesLabel(trip: Trip) {
  const totalSeats = trip.totalSeats ?? trip.capacity ?? trip.bus?.totalSeats;
  if (totalSeats != null && trip.availableSeats != null) {
    return `${trip.availableSeats} left / ${totalSeats}`;
  }
  if (totalSeats != null) {
    return `${totalSeats} capacity`;
  }
  return "Open";
}

function tripStatusBadge(trip: Trip) {
  if (trip.deletedAt) {
    return { label: "Deleted", tone: "is-cancelled" };
  }
  if (trip.status === "CANCELLED") {
    return { label: "Cancelled", tone: "is-cancelled" };
  }
  const totalSeats = trip.totalSeats ?? trip.capacity ?? trip.bus?.totalSeats;
  if (totalSeats != null && trip.availableSeats === 0) {
    return { label: "Full", tone: "is-full" };
  }
  if (trip.status === "COMPLETED") {
    return { label: "Completed", tone: "is-completed" };
  }
  if (trip.status === "IN_PROGRESS") {
    return { label: "In progress", tone: "is-active" };
  }
  return { label: "Active", tone: "is-active" };
}

function pageButtons(current: number, totalPages: number): (number | "dots")[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const items: (number | "dots")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("dots");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < totalPages - 1) items.push("dots");
  items.push(totalPages);
  return items;
}

export function TripPage({
  initialPage,
  initialError = "",
  mode = "list",
  tripId,
}: {
  initialPage?: PageResult<Trip> | null;
  initialError?: string;
  mode?: "list" | "new" | "edit";
  tripId?: string;
}) {
  const t = useTranslations();
  const pageSize = useTablePageSize();
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchParam = searchParams.get("branchId") ?? "";
  const confirm = useConfirmation();
  const [originalStatus, setOriginalStatus] = useState<string>();
  const [optionsReady, setOptionsReady] = useState(false);
  const [recordReady, setRecordReady] = useState(!tripId);
  const formattingLocale = useFormattingLocale();
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>(initialPage?.data ?? []);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [quickCreateKind, setQuickCreateKind] =
    useState<QuickCreateFleetKind | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const { branches: hookBranches, employees } = useAgencyBranchesAndEmployees();
  const [agencies] = useState<{ id: string; name: string }[]>([]);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<TripPeriodFilter>("");
  const [status, setStatus] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [tripDrafts, setTripDrafts] = useState<TripDraft[]>([]);
  const [travelDateFilter, setTravelDateFilter] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState(branchParam);
  const [prevBranchParam, setPrevBranchParam] = useState(branchParam);
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedDownloadOpen, setSelectedDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [selectedMap, setSelectedMap] = useState<Record<string, Trip>>({});
  const [sortKey, setSortKey] = useState<TripSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  if (prevBranchParam !== branchParam) {
    setPrevBranchParam(branchParam);
    setBranchFilter(branchParam);
    setPage(1);
  }
  const [pages, setPages] = useState(initialPage?.meta.totalPages ?? 1);
  const [total, setTotal] = useState(initialPage?.meta.total ?? 0);
  const [activePackageCount, setActivePackageCount] = useState(
    initialPage?.meta.total ?? 0,
  );
  const [open, setOpen] = useState(mode !== "list");
  const [editingId, setEditingId] = useState<string | null>(tripId ?? null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(initialPage === undefined);
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState("");
  const skipInitialLoad = useRef(initialPage !== undefined && !branchParam);
  const [form, setForm] = useState<Record<string, string>>({
    branchId: user?.branchId ?? "",
  });
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [recurrencePreview, setRecurrencePreview] = useState<
    Awaited<ReturnType<typeof previewRecurringTrips>>
  >([]);
  const update = (key: string, value: string) => {
    setRecurrencePreview([]);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const can = (action: string) =>
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes(`trip:${action}`);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const draftsList = await getTripDrafts("active").catch(() => []);
      setTripDrafts(draftsList);
      if (visibility === "drafts") {
        setLoading(false);
        return;
      }
      const [result, activeSummary] = await Promise.all([
        getTrips({
          page: String(page),
          limit: String(pageSize),
          search,
          status,
          period: period || undefined,
          visibility,
          travelDate: travelDateFilter,
          routeId: routeFilter,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(employeeFilter ? { employee: employeeFilter } : {}),
        }),
        getTrips({ limit: "1", status: "ACTIVE", visibility: "active" }),
      ]);
      setTrips(result.data);
      setActivePackageCount(activeSummary.meta.total);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load tour packages"),
      );
    } finally {
      setLoading(false);
    }
  }, [
    branchFilter,
    employeeFilter,
    page,
    pageSize,
    period,
    search,
    status,
    visibility,
    travelDateFilter,
    routeFilter,
  ]);
  useEffect(() => {
    if (mode !== "list") return;
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      void getTrips({ limit: "1", status: "ACTIVE", visibility: "active" })
        .then((activeSummary) => {
          setActivePackageCount(activeSummary.meta.total);
        })
        .catch(() => {});
      return;
    }
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, mode]);
  useEffect(() => {
    if (!downloadMenuOpen && !selectedDownloadOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (
        downloadMenuOpen &&
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        selectedDownloadOpen &&
        selectedDownloadRef.current &&
        !selectedDownloadRef.current.contains(event.target as Node)
      ) {
        setSelectedDownloadOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDownloadMenuOpen(false);
        setSelectedDownloadOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [downloadMenuOpen, selectedDownloadOpen]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (new URLSearchParams(window.location.search).has("draftSaved"))
        setMessage("Tour draft saved. Resume it from the Drafts list.");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (mode !== "list") return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        getRoutes({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        getBuses({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        getDrivers({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        user?.id
          ? getBranches(user.agencyId || "default").catch(() => [])
          : Promise.resolve([]),
      ])
        .then(([routePage, busPage, driverPage, branchRows]) => {
          setRoutes(routePage.data);
          setBuses(busPage.data);
          setDrivers(driverPage.data);
          setBranches(branchRows as Branch[]);
          setOptionsReady(true);
        })
        .catch((cause) =>
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load tour options"),
          ),
        );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, tripId, user?.id, user?.agencyId]);
  async function save() {
    if (!can(editingId ? "update" : "create") || !optionsReady || !recordReady)
      return;
    const required = [
      [form.tripCode, "Trip code"],
      [form.branchId, "Branch"],
      [form.routeId, "Route"],
      [form.busId, "Bus"],
      [form.driverId, "Driver"],
      [form.travelDate, "Travel date"],
      [form.departureTime, "Departure"],
      [form.arrivalTime, "Arrival"],
    ] as const;
    const missing = required.find(([value]) => !value?.trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return;
    }
    if (user?.role === "SUPER_ADMIN" && !form.agencyId) {
      setError(localizeText("Agency is required."));
      return;
    }
    if (
      !Number.isFinite(Number(form.fare ?? "0")) ||
      Number(form.fare ?? "0") < 0
    ) {
      setError(localizeText("Fare must be zero or greater."));
      return;
    }
    if (new Date(form.arrivalTime) <= new Date(form.departureTime)) {
      setError(localizeText("Arrival must be after departure."));
      return;
    }
    if (
      !(await confirmStatusChange(
        confirm,
        form.tripCode ?? "Trip",
        originalStatus,
        form.status,
      ))
    )
      return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...form,
        agencyId: user?.agencyId ?? form.agencyId,
        travelDate: new Date(`${form.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: new Date(form.departureTime).toISOString(),
        arrivalTime: new Date(form.arrivalTime).toISOString(),
      };
      let savedId = editingId;
      if (editingId) await updateTrip(editingId, payload);
      else if (repeatWeekly) {
        const schedule = recurrencePayload();
        const preview = await previewRecurringTrips(schedule);
        setRecurrencePreview(preview);
        setSaving(false);
        return;
      } else savedId = (await createTrip(payload)).id;
      router.push(`/dashboard/tours/${savedId}`);
      router.refresh();
      setForm({});
      setOpen(false);
      setEditingId(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save tour"),
      );
    } finally {
      setSaving(false);
    }
  }
  function recurrencePayload(): RecurringTripInput {
    return {
      agencyId: user?.agencyId ?? form.agencyId,
      branchId: form.branchId ?? "",
      routeId: form.routeId ?? "",
      busId: form.busId ?? "",
      driverId: form.driverId ?? "",
      tripCode: form.tripCode ?? "",
      startDate: form.travelDate ?? "",
      endDate: repeatEndDate,
      weekdays,
      departureTime: new Date(form.departureTime ?? "").toISOString(),
      arrivalTime: new Date(form.arrivalTime ?? "").toISOString(),
      fare: Number(form.fare ?? 0),
    };
  }
  async function generateRecurring() {
    if (
      saving ||
      !(await confirm({
        title: "Generate recurring tours?",
        description:
          "Create all available tours in the reviewed schedule. Existing tours will be skipped.",
        confirmLabel: "Generate tours",
        destructive: false,
      }))
    )
      return;
    setSaving(true);
    setError("");
    try {
      const result = await createRecurringTrips(recurrencePayload());
      setMessage(
        `${result.created.length} ${t("tours created")}; ${result.skipped.length} ${t("skipped")}. ${result.skipped
          .slice(0, 3)
          .map((item) => `${item.date}: ${item.reason}`)
          .join(" · ")}`,
      );
      setForm({});
      setOpen(false);
      setRepeatWeekly(false);
      setRecurrencePreview([]);
      router.push("/dashboard/tours");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to generate recurring tours"),
      );
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    if (mode !== "list" || !tripId) return;
    let active = true;
    void getTrip(tripId)
      .then((trip) => {
        if (!active) return;
        const localDate = (value: string | null) => {
          if (!value) return "";
          const date = new Date(value);
          date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
          return date.toISOString().slice(0, 16);
        };
        setOriginalStatus(trip.status);
        setForm({
          tripCode: trip.tripCode,
          agencyId:
            (trip as Trip & { agencyId?: string }).agencyId ??
            user?.agencyId ??
            "",
          branchId: trip.branch.id,
          routeId: trip.route.id,
          busId: trip.bus?.id ?? "",
          driverId: trip.driver?.id ?? "",
          travelDate: trip.travelDate.slice(0, 10),
          departureTime: localDate(trip.departureTime),
          arrivalTime: localDate(trip.arrivalTime),
          status: trip.status,
          fare: String(trip.fare),
        });
        setRecordReady(true);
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
  }, [mode, tripId, user?.id, user?.agencyId]);
  const branchOptions = branches.length > 0 ? branches : hookBranches;
  const sortedTrips = useMemo(() => {
    if (!sortKey) return trips;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...trips].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "code":
          cmp = a.tripCode.localeCompare(b.tripCode);
          break;
        case "package":
          cmp = tripPackageName(a).localeCompare(tripPackageName(b));
          break;
        case "route":
          cmp = tripRouteLabel(a).localeCompare(tripRouteLabel(b));
          break;
        case "date":
          cmp =
            new Date(a.travelDate).getTime() - new Date(b.travelDate).getTime();
          break;
        case "places": {
          const placesA =
            a.availableSeats ??
            a.totalSeats ??
            a.capacity ??
            a.bus?.totalSeats ??
            0;
          const placesB =
            b.availableSeats ??
            b.totalSeats ??
            b.capacity ??
            b.bus?.totalSeats ??
            0;
          cmp = placesA - placesB;
          break;
        }
        case "branch": {
          const branchA =
            (a.branchNames ?? []).filter(Boolean).join(" ") ||
            a.branch?.name ||
            "";
          const branchB =
            (b.branchNames ?? []).filter(Boolean).join(" ") ||
            b.branch?.name ||
            "";
          cmp =
            branchA.localeCompare(branchB) ||
            (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
          break;
        }
        case "status":
          cmp = tripStatusBadge(a).label.localeCompare(
            tripStatusBadge(b).label,
          );
          break;
      }
      return cmp * factor;
    });
  }, [sortDir, sortKey, trips]);
  const selectedIds = useMemo(() => Object.keys(selectedMap), [selectedMap]);
  const visibleTripIds = useMemo(
    () => sortedTrips.map((trip) => trip.id),
    [sortedTrips],
  );
  const allPageSelected =
    visibleTripIds.length > 0 &&
    visibleTripIds.every((id) => Boolean(selectedMap[id]));
  const somePageSelected = visibleTripIds.some((id) =>
    Boolean(selectedMap[id]),
  );
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = !allPageSelected && somePageSelected;
    }
  }, [allPageSelected, somePageSelected]);
  const hasAdvancedFilter = Boolean(
    employeeFilter || travelDateFilter || routeFilter,
  );
  const hasAnyFilter = Boolean(
    search ||
    period ||
    status ||
    branchFilter ||
    visibility !== "active" ||
    hasAdvancedFilter,
  );
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);
  const paginationItems = useMemo(
    () => pageButtons(page, pages),
    [page, pages],
  );
  function toggleSort(key: TripSortKey) {
    if (sortKey === key) {
      if (sortDir === "asc") {
        setSortDir("desc");
      } else {
        setSortKey(null);
        setSortDir("asc");
      }
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  }
  function renderSortIcon(key: TripSortKey) {
    if (sortKey !== key) return <ArrowUpDown size={13} aria-hidden="true" />;
    return sortDir === "asc" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  }
  function toggleTripSelection(trip: Trip) {
    setSelectedMap((current) => {
      if (current[trip.id]) {
        const next = { ...current };
        delete next[trip.id];
        return next;
      }
      return { ...current, [trip.id]: trip };
    });
  }
  function toggleAllPage() {
    setSelectedMap((current) => {
      const next = { ...current };
      if (allPageSelected) {
        for (const id of visibleTripIds) delete next[id];
      } else {
        for (const trip of sortedTrips) next[trip.id] = trip;
      }
      return next;
    });
  }
  function clearSelection() {
    setSelectedMap({});
    setSelectedDownloadOpen(false);
  }
  async function handleExportSelected(format: ExportFormat) {
    setSelectedDownloadOpen(false);
    const rows = Object.values(selectedMap);
    if (rows.length === 0) return;
    setExporting(true);
    try {
      await downloadTable(
        "Tour-Packages-Selected",
        [
          { header: "Code", values: rows.map((row) => row.tripCode) },
          {
            header: "Package",
            values: rows.map((row) => tripPackageName(row)),
          },
          { header: "Route", values: rows.map((row) => tripRouteLabel(row)) },
          {
            header: "Date",
            values: rows.map((row) =>
              formatTripShortDate(row.travelDate, formattingLocale),
            ),
          },
          { header: "Places", values: rows.map((row) => tripPlacesLabel(row)) },
          {
            header: "Status",
            values: rows.map((row) => tripStatusBadge(row).label),
          },
        ],
        format,
        todayInIndia(),
      );
    } finally {
      setExporting(false);
    }
  }
  function resetAllFilters() {
    setSearch("");
    setPeriod("");
    setStatus("");
    setBranchFilter("");
    setEmployeeFilter("");
    setTravelDateFilter("");
    setRouteFilter("");
    setVisibility("active");
    setPage(1);
  }

  const content = (
    <>
      {open && can(editingId ? "update" : "create") && recordReady && (
        <Card className="record-section record-form">
          <SectionHeader
            eyebrow={
              <LocalizedValue
                value={editingId ? "Update schedule" : "New schedule"}
              />
            }
            title={
              <LocalizedValue value={editingId ? "Edit tour" : "Create tour"} />
            }
            description={
              <Translate text="Set up a normal tour or a tour package." />
            }
          />
          <div className="record-form-grid">
            {user?.role === "SUPER_ADMIN" && (
              <label>
                <Translate text={"Agency"} />
                <CustomSelect
                  value={form.agencyId ?? ""}
                  onChange={(e) => {
                    update("agencyId", e.target.value);
                    update("branchId", "");
                  }}
                >
                  <option value="">
                    <Translate text={"Select agency"} />
                  </option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </CustomSelect>
              </label>
            )}
            <label>
              <Translate text={"Tour code"} />
              <input
                value={form.tripCode ?? ""}
                onChange={(e) => update("tripCode", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Fare per seat (INR)"} />
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.fare ?? "0"}
                onChange={(e) => update("fare", e.target.value)}
              />
            </label>
            {editingId && (
              <label>
                <Translate text={"Status"} />
                <CustomSelect
                  value={form.status ?? "SCHEDULED"}
                  onChange={(e) => update("status", e.target.value)}
                >
                  <option>
                    <Translate text={"SCHEDULED"} />
                  </option>
                  <option>
                    <Translate text={"IN_PROGRESS"} />
                  </option>
                  <option>
                    <Translate text={"COMPLETED"} />
                  </option>
                  <option>
                    <Translate text={"CANCELLED"} />
                  </option>
                </CustomSelect>
              </label>
            )}
            <label>
              <Translate text={"Branch"} />
              <CustomSelect
                value={form.branchId ?? ""}
                onChange={(e) => update("branchId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select branch"} />
                </option>
                {branches
                  .filter(
                    (branch) =>
                      user?.role !== "SUPER_ADMIN" ||
                      branch.agencyId === form.agencyId,
                  )
                  .map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
              </CustomSelect>
            </label>
            <label>
              <Translate text={"Route"} />
              <CustomSelect
                value={form.routeId ?? ""}
                onChange={(e) => update("routeId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select route"} />
                </option>
                {routes
                  .filter(
                    (route) =>
                      user?.role !== "SUPER_ADMIN" ||
                      (route as Route & { agencyId?: string }).agencyId ===
                        form.agencyId,
                  )
                  .map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.name}
                    </option>
                  ))}
              </CustomSelect>
            </label>
            <label>
              <Translate text={"Bus"} />
              <CustomSelect
                value={form.busId ?? ""}
                onChange={(e) => {
                  if (e.target.value === "__add_new__") {
                    setQuickCreateKind("bus");
                    return;
                  }
                  update("busId", e.target.value);
                }}
              >
                <option value="">
                  <Translate text={"Select active bus"} />
                </option>
                <option value="__add_new__">+ Add new bus</option>
                {buses
                  .filter(
                    (bus) =>
                      (!form.branchId ||
                        bus.branch.id === form.branchId ||
                        bus.branchIds?.includes(form.branchId)) &&
                      (user?.role !== "SUPER_ADMIN" ||
                        (bus as Bus & { agencyId?: string }).agencyId ===
                          form.agencyId),
                  )
                  .map((bus) => (
                    <option key={bus.id} value={bus.id}>
                      {bus.busNumber} · {bus.registrationNumber}
                    </option>
                  ))}
              </CustomSelect>
            </label>
            <label>
              <Translate text={"Driver"} />
              <CustomSelect
                value={form.driverId ?? ""}
                onChange={(e) => {
                  if (e.target.value === "__add_new__") {
                    setQuickCreateKind("driver");
                    return;
                  }
                  update("driverId", e.target.value);
                }}
              >
                <option value="">
                  <Translate text={"Select active driver"} />
                </option>
                <option value="__add_new__">+ Add new driver</option>
                {drivers
                  .filter(
                    (driver) =>
                      (!form.branchId ||
                        driver.branch.id === form.branchId ||
                        driver.branchIds?.includes(form.branchId)) &&
                      (user?.role !== "SUPER_ADMIN" ||
                        (driver as Driver & { agencyId?: string }).agencyId ===
                          form.agencyId),
                  )
                  .map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.firstName} {driver.lastName}
                    </option>
                  ))}
              </CustomSelect>
            </label>
            <label>
              <Translate text={"Travel date"} />
              <input
                type="date"
                value={form.travelDate ?? ""}
                onChange={(e) => update("travelDate", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Departure"} />
              <input
                type="datetime-local"
                value={form.departureTime ?? ""}
                onChange={(e) => update("departureTime", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Arrival"} />
              <input
                type="datetime-local"
                value={form.arrivalTime ?? ""}
                onChange={(e) => update("arrivalTime", e.target.value)}
              />
            </label>
          </div>
          {!editingId && (
            <section className="trip-style-370">
              <label className="trip-style-370-2">
                <input
                  type="checkbox"
                  checked={repeatWeekly}
                  onChange={(event) => {
                    setRepeatWeekly(event.target.checked);
                    setRecurrencePreview([]);
                  }}
                />
                <Translate text={"Repeat weekly"} />
              </label>
              {repeatWeekly && (
                <div className="trip-style-370-3">
                  <label>
                    <Translate text={"Repeat until"} />
                    <input
                      type="date"
                      min={form.travelDate}
                      value={repeatEndDate}
                      onChange={(event) => {
                        setRepeatEndDate(event.target.value);
                        setRecurrencePreview([]);
                      }}
                    />
                  </label>
                  <fieldset>
                    <legend className="trip-style-370-4">
                      <Translate text={"Days of week"} />
                    </legend>
                    <div className="trip-style-370-5">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                        (day, index) => (
                          <label className="trip-style-370-6" key={day}>
                            <input
                              type="checkbox"
                              checked={weekdays.includes(index)}
                              onChange={(event) => {
                                setWeekdays((current) =>
                                  event.target.checked
                                    ? [...current, index].sort()
                                    : current.filter(
                                        (value) => value !== index,
                                      ),
                                );
                                setRecurrencePreview([]);
                              }}
                            />
                            {day}
                          </label>
                        ),
                      )}
                    </div>
                  </fieldset>
                  {recurrencePreview.length > 0 && (
                    <div className="trip-style-370-7">
                      <strong>
                        {recurrencePreview.filter((item) => item.create).length}{" "}
                        <Translate text={"tours can be created ·"} />{" "}
                        {
                          recurrencePreview.filter((item) => !item.create)
                            .length
                        }{" "}
                        <Translate text={"skipped"} />
                      </strong>
                      <ul className="trip-style-370-8">
                        {recurrencePreview.map((item) => (
                          <li
                            key={item.date}
                            className={
                              item.create
                                ? "trip-style-370-9"
                                : "trip-style-370-10"
                            }
                          >
                            {item.date} · {item.tripCode}
                            {item.reason ? ` · ${item.reason}` : ""}
                          </li>
                        ))}
                      </ul>
                      <Button
                        className="trip-style-370-11"
                        onClick={() => void generateRecurring()}
                        disabled={saving}
                      >
                        <Translate text={"Create valid tours"} />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
          <div className="trip-style-371">
            <Button
              onClick={() => void save()}
              disabled={saving || !optionsReady || !recordReady}
            >
              <Save size={15} />
              <LocalizedValue
                value={
                  saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : repeatWeekly
                        ? "Preview weekly tours"
                        : "Save tour"
                }
              />
            </Button>
            <Link
              prefetch={false}
              className="button button-secondary"
              href={tripId ? `/dashboard/tours/${tripId}` : "/dashboard/tours"}
            >
              <Translate text="Cancel" />
            </Link>
          </div>
        </Card>
      )}
      {mode === "list" && (
        <section className="trips-page" aria-labelledby="tour-packages-title">
          <header className="trips-header">
            <div>
              <h1 id="tour-packages-title">
                <Translate text="Tour packages" />
              </h1>
              <p className="trips-subtitle">
                {activePackageCount.toLocaleString(formattingLocale)} active
              </p>
            </div>
          </header>

          {message && (
            <div className="state-message" role="status">
              <strong>
                <LocalizedValue value={message} />
              </strong>
            </div>
          )}
          {error && (
            <div className={cn("state-message state-error")}>
              <strong>{error}</strong>
            </div>
          )}

          <div className="trips-toolbar">
            <div className="trips-search-wrap">
              <Search
                size={16}
                className="trips-search-icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="trips-search-input"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder={t("Search package, code, or route")}
                aria-label={t("Search package, code, or route")}
              />
              {search && (
                <button
                  type="button"
                  className="trips-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {can("create") && (
              <Link
                prefetch={false}
                href="/dashboard/tours/new"
                className="trips-new-button"
              >
                <Plus size={16} aria-hidden="true" />
                <span>
                  <Translate text="Add tour package" />
                </span>
              </Link>
            )}

            <div className="trips-download-wrap" ref={downloadMenuRef}>
              <button
                type="button"
                className="trips-download-button"
                aria-expanded={downloadMenuOpen}
                disabled={exporting}
                onClick={() => setDownloadMenuOpen((current) => !current)}
              >
                <Download size={15} aria-hidden="true" />
                <span>
                  <Translate text={exporting ? "Downloading…" : "Download"} />
                </span>
              </button>
              <TableExportModal
                open={downloadMenuOpen}
                title="Tour packages"
                fileName={todayInIndia()}
                rows={trips}
                totalRecords={total}
                selectedRows={trips.filter((row) =>
                  selectedIds.includes(row.id),
                )}
                fetchAllRows={() =>
                  fetchAllPages((nextPage) =>
                    getTrips({
                      page: String(nextPage),
                      limit: "100",
                      search,
                      status,
                      period: period || undefined,
                      travelDate: travelDateFilter,
                      routeId: routeFilter,
                      visibility,
                      ...(branchFilter ? { branchId: branchFilter } : {}),
                      ...(employeeFilter ? { employee: employeeFilter } : {}),
                    }),
                  )
                }
                columns={[
                  { id: "code", label: "Code", value: (row) => row.tripCode },
                  {
                    id: "package",
                    label: "Package",
                    value: (row) => tripPackageName(row),
                  },
                  {
                    id: "route",
                    label: "Route",
                    value: (row) => tripRouteLabel(row),
                  },
                  {
                    id: "date",
                    label: "Date",
                    value: (row) =>
                      formatTripShortDate(row.travelDate, formattingLocale),
                  },
                  {
                    id: "places",
                    label: "Places",
                    value: (row) => tripPlacesLabel(row),
                  },
                  {
                    id: "status",
                    label: "Status",
                    value: (row) => tripStatusBadge(row).label,
                  },
                ]}
                onClose={() => setDownloadMenuOpen(false)}
              />
            </div>
          </div>

          <div
            className="trips-dropdown-row"
            role="group"
            aria-label="Package filters"
          >
            <RecordVisibilitySelect
              ariaLabel="Filter records"
              className={`trips-dropdown ${visibility !== "active" ? "is-active" : ""}`}
              value={visibility as RecordVisibility}
              draftCount={tripDrafts.length}
              onChange={(next) => {
                setVisibility(next);
                setPage(1);
              }}
            />

            <CustomSelect
              className={`trips-dropdown ${period ? "is-active" : ""}`}
              aria-label={t("Date filter")}
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value as TripPeriodFilter);
                setPage(1);
              }}
            >
              <option value="">{t("All dates")}</option>
              <option value="week">{t("This week")}</option>
              <option value="month">{t("This month")}</option>
              <option value="upcoming">{t("Upcoming")}</option>
            </CustomSelect>

            <CustomSelect
              className={`trips-dropdown ${status ? "is-active" : ""}`}
              aria-label={t("Status filter")}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All statuses")}</option>
              <option value="ACTIVE">{t("Active")}</option>
              <option value="FULL">{t("Full")}</option>
              <option value="CANCELLED">{t("Cancelled")}</option>
            </CustomSelect>

            <CustomSelect
              className={`trips-dropdown ${branchFilter ? "is-active" : ""}`}
              aria-label={t("Branch filter")}
              value={branchFilter}
              onChange={(event) => {
                setBranchFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All branches")}</option>
              {branchOptions.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </CustomSelect>

            <button
              type="button"
              className={`trips-more-button ${filterDrawerOpen || hasAdvancedFilter ? "is-active" : ""}`}
              aria-expanded={filterDrawerOpen}
              onClick={() => setFilterDrawerOpen((current) => !current)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>
                <Translate text="More" />
              </span>
              {hasAdvancedFilter && (
                <span className="trips-filter-dot" aria-hidden="true" />
              )}
            </button>
          </div>

          {filterDrawerOpen && (
            <div className="trips-advanced-filters">
              <label>
                <span>Staff</span>
                <CustomSelect
                  value={employeeFilter}
                  onChange={(event) => {
                    setEmployeeFilter(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All staff</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.name}>
                      {employee.name}
                    </option>
                  ))}
                </CustomSelect>
              </label>
              <label>
                <span>Travel date</span>
                <input
                  type="date"
                  value={travelDateFilter}
                  onChange={(event) => {
                    setTravelDateFilter(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                <span>Route</span>
                <CustomSelect
                  value={routeFilter}
                  onChange={(event) => {
                    setRouteFilter(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All routes</option>
                  {routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.name}
                    </option>
                  ))}
                </CustomSelect>
              </label>
              {hasAnyFilter && (
                <button
                  type="button"
                  className="trips-reset-button"
                  onClick={resetAllFilters}
                >
                  Clear all
                </button>
              )}
            </div>
          )}

          <div
            className="trips-selection-bar"
            role="region"
            aria-label="Selection actions"
          >
            <span className="trips-selection-count">
              {selectedIds.length} <Translate text="selected" />
            </span>

            <div className="trips-bulk-actions">
              <div className="trips-bulk-wrap" ref={selectedDownloadRef}>
                <button
                  type="button"
                  className="icon-action-btn"
                  disabled={selectedIds.length === 0 || exporting}
                  aria-expanded={selectedDownloadOpen}
                  title="Download selected"
                  aria-label="Download selected"
                  onClick={() => setSelectedDownloadOpen((current) => !current)}
                >
                  <Download size={15} aria-hidden="true" />
                </button>
                {selectedDownloadOpen && (
                  <div className="trips-download-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleExportSelected("csv")}
                    >
                      CSV (.csv)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleExportSelected("xlsx")}
                    >
                      Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleExportSelected("pdf")}
                    >
                      PDF (.pdf)
                    </button>
                  </div>
                )}
              </div>

              <BulkDeleteButton
                resource="trips"
                ids={selectedIds.filter((id) => !selectedMap[id]?.deletedAt)}
                disabled={
                  selectedIds.filter((id) => !selectedMap[id]?.deletedAt)
                    .length === 0 || !can("cancel")
                }
                className="trips-bulk-btn is-danger"
                onComplete={() => {
                  clearSelection();
                  void load();
                }}
              />

              <button
                type="button"
                className="icon-action-btn"
                disabled={selectedIds.length === 0}
                title="Clear selection"
                aria-label="Clear selection"
                onClick={clearSelection}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="trips-table-card">
            {visibility === "drafts" ? (
              <DraftsTable
                rows={tripDrafts.map((d) => {
                  const rawDraft = (
                    d.data as {
                      draft?: {
                        routeName?: string;
                        source?: string;
                        destination?: string;
                      };
                    } | null
                  )?.draft;
                  const label =
                    rawDraft?.routeName ||
                    (rawDraft?.source && rawDraft?.destination
                      ? `${rawDraft.source} → ${rawDraft.destination}`
                      : rawDraft?.source || "Untitled tour");
                  return {
                    id: d.id,
                    title: d.tripCode,
                    subtitle: label,
                    updatedAt: d.updatedAt ?? "",
                    resumeHref: `/dashboard/tours/new?draft=${encodeURIComponent(d.id)}`,
                  };
                })}
                columns={{ primary: "Code", secondary: "Route / Title" }}
                emptyTitle="No tour drafts"
                emptyDescription="Unfinished tour packages you leave before saving will appear here."
                emptyIcon={<MapPin size={24} aria-hidden="true" />}
                tableClassName="trips-table"
                scrollClassName="trips-table-scroll"
                emptyClassName="trips-empty"
                onDeleteDrafts={async (ids) => {
                  await Promise.all(ids.map((id) => deleteTripDraft(id)));
                  await load();
                }}
              />
            ) : loading ? (
              <TableSkeleton columns={6} rows={6} />
            ) : sortedTrips.length === 0 ? (
              <div className="trips-empty">
                <MapPin size={24} aria-hidden="true" />
                <strong>No tour packages found</strong>
                <p>
                  {hasAnyFilter
                    ? "Try clearing an active filter or searching a different code or route."
                    : "Create your first tour package to list departures here."}
                </p>
                {hasAnyFilter ? (
                  <button
                    type="button"
                    className="trips-empty-action"
                    onClick={resetAllFilters}
                  >
                    Clear filters
                  </button>
                ) : (
                  can("create") && (
                    <Link
                      href="/dashboard/tours/new"
                      className="trips-empty-action"
                    >
                      + Add tour package
                    </Link>
                  )
                )}
              </div>
            ) : (
              <>
                <div className="trips-table-scroll">
                  <table className="trips-table">
                    <thead>
                      <tr>
                        <th scope="col" className="trips-checkbox-col">
                          <input
                            ref={selectAllRef}
                            type="checkbox"
                            className="trips-checkbox"
                            aria-label="Select all packages on page"
                            checked={allPageSelected}
                            onChange={toggleAllPage}
                          />
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "code"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "code" ? "is-active" : ""}`}
                            onClick={() => toggleSort("code")}
                          >
                            <span>Code</span>
                            {renderSortIcon("code")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "package"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "package" ? "is-active" : ""}`}
                            onClick={() => toggleSort("package")}
                          >
                            <span>Package</span>
                            {renderSortIcon("package")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "date"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "date" ? "is-active" : ""}`}
                            onClick={() => toggleSort("date")}
                          >
                            <span>Date</span>
                            {renderSortIcon("date")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "places"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "places" ? "is-active" : ""}`}
                            onClick={() => toggleSort("places")}
                          >
                            <span>Places</span>
                            {renderSortIcon("places")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "branch"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "branch" ? "is-active" : ""}`}
                            onClick={() => toggleSort("branch")}
                          >
                            <span>Branch · Added by</span>
                            {renderSortIcon("branch")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "status"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            className={`trips-sort-btn ${sortKey === "status" ? "is-active" : ""}`}
                            onClick={() => toggleSort("status")}
                          >
                            <span>Status</span>
                            {renderSortIcon("status")}
                          </button>
                        </th>
                        <th scope="col" style={{ textAlign: "center" }}>
                          <Translate text="Actions" />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedTrips.map((trip) => {
                        const pill = tripStatusBadge(trip);
                        const isSelected = Boolean(selectedMap[trip.id]);
                        return (
                          <tr
                            key={trip.id}
                            className={cn(
                              trip.status === "CANCELLED" && "is-cancelled-row",
                              isSelected && "is-selected-row",
                            )}
                          >
                            <td className="trips-checkbox-col">
                              <input
                                type="checkbox"
                                className="trips-checkbox"
                                aria-label={`Select ${trip.tripCode}`}
                                checked={isSelected}
                                onChange={() => toggleTripSelection(trip)}
                              />
                            </td>
                            <td>
                              <Link
                                prefetch={false}
                                href={`/dashboard/tours/${encodeURIComponent(trip.id)}`}
                                className="trips-code-link"
                              >
                                {trip.tripCode}
                              </Link>
                            </td>
                            <td className="trips-cell-package">
                              <div>{tripPackageName(trip)}</div>
                              {trip.route.name?.trim() &&
                                trip.route.name.trim().toLowerCase() !==
                                  tripRouteLabel(trip).toLowerCase() && (
                                  <small className="trips-cell-sub">
                                    {tripRouteLabel(trip)}
                                  </small>
                                )}
                            </td>
                            <td className="trips-cell-date">
                              {formatTripShortDate(
                                trip.travelDate,
                                formattingLocale,
                              )}
                              {trip.returnDate &&
                              trip.returnDate.slice(0, 10) !==
                                trip.travelDate.slice(0, 10)
                                ? ` – ${formatTripShortDate(trip.returnDate, formattingLocale)}`
                                : ""}
                            </td>
                            <td className="trips-cell-places">
                              {tripPlacesLabel(trip)}
                            </td>
                            <td>
                              <RecordOwnershipCell
                                branchNames={trip.branchNames}
                                branchName={trip.branch?.name}
                                addedBy={trip.addedBy}
                              />
                            </td>
                            <td>
                              <div className="trip-status-stack">
                                <span className={cn("trip-pill", pill.tone)}>
                                  {pill.label}
                                </span>
                                {trip.deletedAt && (
                                  <div className="trip-deleted-meta">
                                    <small>
                                      Deleted{" "}
                                      {new Date(
                                        trip.deletedAt,
                                      ).toLocaleDateString()}
                                    </small>
                                    {trip.purgeAt && (
                                      <small>
                                        Auto delete{" "}
                                        {new Date(
                                          trip.purgeAt,
                                        ).toLocaleDateString()}
                                      </small>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="trips-cell-actions">
                              <div className="trips-row-actions">
                                {trip.deletedAt ? (
                                  <div
                                    className="trips-icon-actions"
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                    }}
                                  >
                                    <Link
                                      prefetch={false}
                                      href={`/dashboard/tours/${encodeURIComponent(trip.id)}`}
                                      className="trips-icon-btn"
                                      aria-label={`View ${trip.tripCode}`}
                                      title="View"
                                    >
                                      <Eye size={15} aria-hidden="true" />
                                    </Link>
                                    {can("cancel") && (
                                      <RestoreRecordButton
                                        onRestore={async () => {
                                          await restoreTransportRecord(
                                            "trips",
                                            trip.id,
                                          );
                                          await load();
                                        }}
                                      />
                                    )}
                                  </div>
                                ) : (
                                  <div className="trips-icon-actions">
                                    <Link
                                      prefetch={false}
                                      href={`/dashboard/tours/${encodeURIComponent(trip.id)}`}
                                      className="trips-icon-btn"
                                      aria-label={`View ${trip.tripCode}`}
                                      title="View"
                                    >
                                      <Eye size={15} aria-hidden="true" />
                                    </Link>
                                    {can("update") && (
                                      <Link
                                        prefetch={false}
                                        href={`/dashboard/tours/${encodeURIComponent(trip.id)}/edit`}
                                        className="trips-icon-btn"
                                        aria-label={`Edit ${trip.tripCode}`}
                                        title="Edit"
                                      >
                                        <Pencil size={14} aria-hidden="true" />
                                      </Link>
                                    )}
                                    <button
                                      type="button"
                                      className="trips-icon-btn is-whatsapp"
                                      onClick={() => setShareTrip(trip)}
                                      aria-label={`Share ${trip.tripCode}`}
                                      title="Share on WhatsApp"
                                    >
                                      <WhatsAppIcon size={15} />
                                    </button>
                                    {can("cancel") && (
                                      <DeleteRecordButton
                                        resource="trips"
                                        id={trip.id}
                                        triggerClassName="trips-icon-btn is-danger"
                                        triggerAriaLabel={`Delete ${trip.tripCode}`}
                                        triggerIconOnly
                                        onDeleted={load}
                                      />
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="trips-mobile-list">
                  {sortedTrips.map((trip) => {
                    const pill = tripStatusBadge(trip);
                    const isSelected = Boolean(selectedMap[trip.id]);
                    return (
                      <div key={trip.id} className="trips-mobile-card">
                        <div className="trips-mobile-card-row">
                          <input
                            type="checkbox"
                            className="trips-checkbox"
                            aria-label={`Select ${trip.tripCode}`}
                            checked={isSelected}
                            onChange={() => toggleTripSelection(trip)}
                          />
                          <div className="trips-mobile-card-body">
                            <div className="trips-mobile-top">
                              <Link
                                prefetch={false}
                                href={`/dashboard/tours/${encodeURIComponent(trip.id)}`}
                                className="trips-code-link"
                              >
                                {trip.tripCode}
                              </Link>
                            </div>
                            <div className="trips-mobile-kv">
                              <span>Package</span>
                              <strong>{tripPackageName(trip)}</strong>
                            </div>
                            <div className="trips-mobile-kv">
                              <span>Route</span>
                              <strong>{tripRouteLabel(trip)}</strong>
                            </div>
                            <div className="trips-mobile-kv">
                              <span>Date</span>
                              <strong>
                                {formatTripShortDate(
                                  trip.travelDate,
                                  formattingLocale,
                                )}
                              </strong>
                            </div>
                            <div className="trips-mobile-kv">
                              <span>Seats</span>
                              <strong>{tripPlacesLabel(trip)}</strong>
                            </div>
                            <div className="trips-mobile-kv">
                              <span>Status</span>
                              <span className={cn("trip-pill", pill.tone)}>
                                {pill.label}
                              </span>
                            </div>
                            {!trip.deletedAt && (
                              <div className="trips-mobile-actions">
                                {(can("update") || can("cancel")) && (
                                  <div className="trips-row-actions">
                                    {can("update") && (
                                      <Link
                                        prefetch={false}
                                        href={`/dashboard/tours/${encodeURIComponent(trip.id)}/edit`}
                                        className="trips-action-pill"
                                      >
                                        Edit
                                      </Link>
                                    )}
                                    {can("cancel") && (
                                      <DeleteRecordButton
                                        resource="trips"
                                        id={trip.id}
                                        triggerClassName="trips-action-pill is-danger"
                                        triggerAriaLabel={`Delete ${trip.tripCode}`}
                                        onDeleted={load}
                                      />
                                    )}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  className="trips-action-pill is-whatsapp"
                                  onClick={() => setShareTrip(trip)}
                                >
                                  <WhatsAppIcon size={14} />
                                  <span>Share</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {total > 0 && (
            <div className="trips-pagination">
              <span className="trips-pagination-summary">
                {rangeStart}–{rangeEnd} /{" "}
                {total.toLocaleString(formattingLocale)}
              </span>
              <nav className="trips-page-buttons" aria-label="Pagination">
                {pages > 1 && (
                  <button
                    type="button"
                    className="trips-page-btn"
                    aria-label="Previous page"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                )}
                {paginationItems.map((item, idx) =>
                  item === "dots" ? (
                    <span key={`dots-${idx}`} className="trips-page-dots">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      className={`trips-page-btn ${page === item ? "is-active" : ""}`}
                      aria-current={page === item ? "page" : undefined}
                      onClick={() => setPage(item)}
                    >
                      {item}
                    </button>
                  ),
                )}
                {pages > 1 && (
                  <button
                    type="button"
                    className="trips-page-btn"
                    aria-label="Next page"
                    disabled={page >= pages}
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                )}
              </nav>
            </div>
          )}
        </section>
      )}
      {shareTrip && (
        <TripShareModal trip={shareTrip} onClose={() => setShareTrip(null)} />
      )}
      {quickCreateKind && (
        <QuickCreateFleetModal
          kind={quickCreateKind}
          onClose={() => setQuickCreateKind(null)}
          onBusCreated={async (created) => {
            try {
              const res = await getBuses({ limit: "100" });
              setBuses(res.data);
            } catch {
              // Keep existing buses if refresh fails
            }
            update("busId", created.id);
          }}
          onDriverCreated={async (created) => {
            try {
              const res = await getDrivers({ limit: "100" });
              setDrivers(res.data);
            } catch {
              // Keep existing drivers if refresh fails
            }
            update("driverId", created.id);
          }}
        />
      )}
      {mode !== "list" && !can(editingId ? "update" : "create") && (
        <div className="state-message">
          {t("You do not have permission to change this record.")}
        </div>
      )}
      {mode === "edit" && !recordReady && !error && <RecordSkeleton />}
    </>
  );
  return mode === "list" ? content : <TripWizard tripId={tripId} />;
}
