"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Compass,
  Download,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  searchBookingTrips,
  type BookingTrip,
} from "../auth/services/api-client";
import { Button } from "../../ui/Button";
import { FormError } from "../../ui/FormError";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

type SortKey =
  "date" | "fare" | "name" | "route" | "seats" | "climate" | "branch";
type SortDirection = "asc" | "desc";
type ViewMode = "grid" | "table";
type ClimateFilter = "ALL" | "AC" | "NON_AC";
type SeatsFilter = "ALL" | "AVAILABLE" | "5" | "10" | "20" | "UNLIMITED";

const BOOKING_FLOW_STEPS = [
  "Package",
  "Seats",
  "Travellers",
  "Fare",
  "Payment",
] as const;

export function getTourClimates(tour: BookingTrip): Set<"AC" | "NON_AC"> {
  const result = new Set<"AC" | "NON_AC">();
  if (tour.bus?.climate === "AC") result.add("AC");
  if (tour.bus?.climate === "NON_AC") result.add("NON_AC");

  if (tour.prices?.length) {
    for (const price of tour.prices) {
      if (price.busType === "AC") result.add("AC");
      if (price.busType === "NON_AC") result.add("NON_AC");
    }
  }

  const combined = `${tour.route?.name ?? ""} ${tour.bus?.busType ?? ""} ${tour.bus?.busNumber ?? ""} ${tour.tripCode ?? ""}`;
  if (/\bNON[- ]?AC\b/i.test(combined)) {
    result.add("NON_AC");
  } else if (/\bAC\b/i.test(combined)) {
    result.add("AC");
  }

  return result;
}

export function getTourDateParts(tour: BookingTrip) {
  const raw = tour.departureTime ?? tour.travelDate;
  if (!raw) return { yyyyMm: "", yyyyMmDd: "" };
  const d = new Date(raw);
  if (isNaN(d.getTime())) return { yyyyMm: "", yyyyMmDd: "" };

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tour.departureTime ? "Asia/Kolkata" : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const yyyyMmDd = formatter.format(d);
  const yyyyMm = yyyyMmDd.slice(0, 7);
  return { yyyyMm, yyyyMmDd };
}

function getPackageDurationDays(tour: BookingTrip): number {
  if (tour.durationDays && tour.durationDays > 0) return tour.durationDays;
  const start = new Date(tour.travelDate);
  const endRaw = tour.returnDate ?? tour.arrivalTime;
  if (endRaw && !Number.isNaN(start.getTime())) {
    const end = new Date(endRaw);
    if (!Number.isNaN(end.getTime())) {
      const diff = Math.round(
        (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diff >= 1) return diff + (tour.returnDate ? 1 : 0);
    }
  }
  return 1;
}

function getPackageNightsText(tour: BookingTrip): string {
  const days = getPackageDurationDays(tour);
  const nights = Math.max(0, days - 1);
  if (nights === 0) return `${days} day`;
  return `${nights} ${nights === 1 ? "night" : "nights"}`;
}

function packageDisplayName(tour: BookingTrip): string {
  const name = tour.route?.name?.trim();
  if (name) return name;
  return (
    `${tour.route?.source ?? ""} → ${tour.route?.destination ?? ""}`.trim() ||
    tour.tripCode
  );
}

function TableSortHeader({
  columnKey,
  label,
  currentKey,
  currentDirection,
  onSort,
}: {
  columnKey: SortKey;
  label: string;
  currentKey: SortKey;
  currentDirection: SortDirection;
  onSort: (key: SortKey) => void;
}) {
  const isActive = currentKey === columnKey;
  const Icon = isActive
    ? currentDirection === "asc"
      ? ArrowUp
      : ArrowDown
    : ArrowUpDown;

  return (
    <th
      scope="col"
      aria-sort={
        isActive
          ? currentDirection === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className={`booking-table-sort-btn ${isActive ? "is-active" : ""}`}
        onClick={() => onSort(columnKey)}
        title={`Sort by ${label} ${isActive && currentDirection === "asc" ? "descending" : "ascending"}`}
      >
        <span>{label}</span>
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  );
}

export function TourCatalog({
  onBook,
  onChangeType,
  onSelectStep,
}: {
  onBook: (trip: BookingTrip) => void;
  onChangeType?: () => void;
  onSelectStep?: (flowStep: 0 | 1 | 2 | 3) => void;
}) {
  const locale = useFormattingLocale();
  const [tours, setTours] = useState<BookingTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const [search, setSearch] = useState("");
  const [durationFilter, setDurationFilter] = useState<number | "ALL">("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [climateFilter, setClimateFilter] = useState<ClimateFilter>("ALL");
  const [seatsFilter, setSeatsFilter] = useState<SeatsFilter>("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [soldOutClickedName, setSoldOutClickedName] = useState<string | null>(
    null,
  );
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  useEffect(() => {
    let active = true;
    searchBookingTrips({})
      .then((rows) => {
        if (!active) return;
        setTours(rows);
        const firstAvailable = rows.find(
          (trip) => trip.availableSeats == null || trip.availableSeats > 0,
        );
        setHighlightedId(firstAvailable?.id ?? null);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load tour packages. Please try again.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [downloadMenuOpen]);

  const refresh = () => {
    setError("");
    setLoading(true);
    setReload((value) => value + 1);
  };

  const durationOptions = useMemo(() => {
    const daysSet = new Set<number>();
    for (const tour of tours) {
      daysSet.add(getPackageDurationDays(tour));
    }
    return Array.from(daysSet).sort((a, b) => a - b);
  }, [tours]);

  const branchOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const tour of tours) {
      if (tour.branch?.id && tour.branch?.name) {
        map.set(tour.branch.id, tour.branch.name);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tours]);

  const availableMonths = useMemo(() => {
    const map = new Map<string, string>();
    for (const tour of tours) {
      const { yyyyMm } = getTourDateParts(tour);
      if (yyyyMm && !map.has(yyyyMm)) {
        const [year, month] = yyyyMm.split("-").map(Number);
        const label = new Intl.DateTimeFormat(locale, {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(year, month - 1, 1)));
        map.set(yyyyMm, label);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([value, label]) => ({ value, label }));
  }, [tours, locale]);

  const filteredTours = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tours.filter((tour) => {
      if (q) {
        const stopsText = (tour.itinerary ?? [])
          .map((s) => `${s.place ?? ""} ${s.city ?? ""} ${s.title ?? ""}`)
          .join(" ");
        const busText = `${tour.bus?.busNumber ?? ""} ${tour.bus?.registrationNumber ?? ""} ${tour.bus?.busType ?? ""}`;
        const branchText = tour.branch?.name ?? "";
        const searchable = [
          tour.tripCode,
          tour.route?.name ?? "",
          tour.route?.source ?? "",
          tour.route?.destination ?? "",
          stopsText,
          busText,
          branchText,
          String(tour.fare),
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(q)) return false;
      }

      if (durationFilter !== "ALL") {
        if (getPackageDurationDays(tour) !== durationFilter) return false;
      }

      if (branchFilter !== "ALL") {
        const matchesBranch =
          tour.branch?.id === branchFilter ||
          tour.branchIds?.includes(branchFilter);
        if (!matchesBranch) return false;
      }

      if (climateFilter !== "ALL") {
        const climates = getTourClimates(tour);
        if (!climates.has(climateFilter)) return false;
      }

      if (seatsFilter === "AVAILABLE") {
        if (tour.availableSeats != null && tour.availableSeats <= 0)
          return false;
      } else if (seatsFilter === "UNLIMITED") {
        if (tour.availableSeats != null) return false;
      } else if (seatsFilter === "5") {
        if (tour.availableSeats != null && tour.availableSeats < 5)
          return false;
      } else if (seatsFilter === "10") {
        if (tour.availableSeats != null && tour.availableSeats < 10)
          return false;
      } else if (seatsFilter === "20") {
        if (tour.availableSeats != null && tour.availableSeats < 20)
          return false;
      }

      const { yyyyMm, yyyyMmDd } = getTourDateParts(tour);
      if (monthFilter !== "ALL" && yyyyMm !== monthFilter) return false;
      if (dateFilter && yyyyMmDd !== dateFilter) return false;

      return true;
    });
  }, [
    tours,
    search,
    durationFilter,
    branchFilter,
    climateFilter,
    seatsFilter,
    monthFilter,
    dateFilter,
  ]);

  const sortedTours = useMemo(() => {
    return [...filteredTours].sort((a, b) => {
      let diff = 0;
      if (sortKey === "date") {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      } else if (sortKey === "fare") {
        diff = Number(a.fare) - Number(b.fare);
      } else if (sortKey === "name") {
        diff = (a.route?.name ?? "").localeCompare(b.route?.name ?? "");
      } else if (sortKey === "route") {
        const aRoute = `${a.route?.source ?? ""} ${a.route?.destination ?? ""}`;
        const bRoute = `${b.route?.source ?? ""} ${b.route?.destination ?? ""}`;
        diff = aRoute.localeCompare(bRoute);
      } else if (sortKey === "seats") {
        const aSeats = a.availableSeats == null ? 999999 : a.availableSeats;
        const bSeats = b.availableSeats == null ? 999999 : b.availableSeats;
        diff = aSeats - bSeats;
      } else if (sortKey === "climate") {
        const aHasAc = getTourClimates(a).has("AC") ? 1 : 0;
        const bHasAc = getTourClimates(b).has("AC") ? 1 : 0;
        diff = bHasAc - aHasAc;
      } else if (sortKey === "branch") {
        const branchA =
          (a.branchNames ?? []).filter(Boolean).join(" ") ||
          a.branch?.name ||
          "";
        const branchB =
          (b.branchNames ?? []).filter(Boolean).join(" ") ||
          b.branch?.name ||
          "";
        diff =
          branchA.localeCompare(branchB) ||
          (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
      }

      if (diff === 0) {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      }

      return sortDirection === "asc" ? diff : -diff;
    });
  }, [filteredTours, sortKey, sortDirection]);

  const hasAdvancedFilter =
    climateFilter !== "ALL" ||
    seatsFilter !== "ALL" ||
    monthFilter !== "ALL" ||
    Boolean(dateFilter) ||
    viewMode !== "grid" ||
    sortKey !== "date" ||
    sortDirection !== "asc";

  const activeFiltersCount =
    (search.trim() ? 1 : 0) +
    (durationFilter !== "ALL" ? 1 : 0) +
    (branchFilter !== "ALL" ? 1 : 0) +
    (climateFilter !== "ALL" ? 1 : 0) +
    (seatsFilter !== "ALL" ? 1 : 0) +
    (monthFilter !== "ALL" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setDurationFilter("ALL");
    setBranchFilter("ALL");
    setClimateFilter("ALL");
    setSeatsFilter("ALL");
    setMonthFilter("ALL");
    setDateFilter("");
    setSortKey("date");
    setSortDirection("asc");
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  const formatShortDeparture = (tour: BookingTrip) => {
    const raw = tour.departureTime ?? tour.travelDate;
    if (!raw) return "";
    return new Intl.DateTimeFormat(locale || "en-IN", {
      day: "numeric",
      month: "short",
      timeZone: tour.departureTime ? "Asia/Kolkata" : "UTC",
    }).format(new Date(raw));
  };

  const formatPrice = (fare: number | string) =>
    new Intl.NumberFormat(locale || "en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(fare));

  async function handleExportPackages(format: ExportFormat) {
    setDownloadMenuOpen(false);
    await downloadTable(
      "Tour-Packages",
      [
        {
          header: "Package",
          values: sortedTours.map((tour) => packageDisplayName(tour)),
        },
        {
          header: "Code",
          values: sortedTours.map((tour) => tour.tripCode),
        },
        {
          header: "Date",
          values: sortedTours.map((tour) => formatShortDeparture(tour)),
        },
        {
          header: "Duration",
          values: sortedTours.map((tour) => getPackageNightsText(tour)),
        },
        {
          header: "Available places",
          values: sortedTours.map((tour) =>
            tour.availableSeats == null
              ? "Open"
              : tour.availableSeats === 0
                ? "Full"
                : `${tour.availableSeats} left`,
          ),
        },
        {
          header: "Fare",
          values: sortedTours.map((tour) => formatPrice(tour.fare)),
        },
      ],
      format,
      new Date().toISOString().slice(0, 10),
    );
  }

  const firstSoldOutTour = sortedTours.find(
    (tour) => tour.availableSeats === 0,
  );
  const fullAlertName =
    soldOutClickedName ??
    (firstSoldOutTour ? packageDisplayName(firstSoldOutTour) : null);

  return (
    <section
      className="new-booking-page"
      aria-labelledby="new-booking-heading"
      aria-busy={loading}
    >
      <header className="new-booking-header">
        <div className="new-booking-title-group">
          {onChangeType ? (
            <button
              type="button"
              className="new-booking-back-btn"
              aria-label="Back"
              onClick={onChangeType}
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          ) : (
            <Link
              href="/dashboard/bookings"
              className="new-booking-back-btn"
              aria-label="Back to bookings"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </Link>
          )}
          <div>
            <h1 id="new-booking-heading">
              <Translate text="New booking" />
            </h1>
            <p className="new-booking-subtitle">
              <Translate text="Which tour package?" />
            </p>
          </div>
        </div>
        <Link href="/dashboard/bookings" className="new-booking-cancel-btn">
          <X size={14} aria-hidden="true" />
          <span>
            <Translate text="Cancel" />
          </span>
        </Link>
      </header>

      <nav className="new-booking-stepper" aria-label="Booking progress">
        <ol className="new-booking-step-list">
          {BOOKING_FLOW_STEPS.map((label, idx) => {
            const active = idx === 0;
            const clickable = idx >= 1 && Boolean(onSelectStep);
            return (
              <li
                key={label}
                className={`new-booking-step ${active ? "is-active" : ""}`}
                aria-current={active ? "step" : undefined}
              >
                {clickable ? (
                  <button
                    type="button"
                    className="new-booking-step-btn"
                    onClick={() => onSelectStep?.((idx - 1) as 0 | 1 | 2 | 3)}
                  >
                    <span className="new-booking-step-badge" aria-hidden="true">
                      {idx + 1}
                    </span>
                    <span className="new-booking-step-label">
                      <Translate text={label} />
                    </span>
                  </button>
                ) : (
                  <span className="new-booking-step-btn is-current">
                    <span className="new-booking-step-badge" aria-hidden="true">
                      {idx + 1}
                    </span>
                    <span className="new-booking-step-label">
                      <Translate text={label} />
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <div className="new-booking-step-bars" aria-hidden="true">
          {BOOKING_FLOW_STEPS.map((label, idx) => (
            <span
              key={label}
              className={`new-booking-step-bar ${idx === 0 ? "is-active" : ""}`}
            />
          ))}
        </div>
      </nav>

      <FormError message={error} />

      {loading ? (
        <div className="new-booking-state-card" role="status">
          <Compass size={26} aria-hidden="true" />
          <span>Loading available tour packages…</span>
        </div>
      ) : error ? (
        <div className="new-booking-state-card">
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : !tours.length ? (
        <div className="new-booking-state-card">
          <Compass size={30} aria-hidden="true" />
          <h3>No tour packages available right now</h3>
          <p>New tour packages will appear here once they are scheduled.</p>
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh packages
          </Button>
        </div>
      ) : (
        <>
          <div className="new-booking-toolbar">
            <div className="new-booking-search-wrap">
              <Search
                size={16}
                className="new-booking-search-icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="new-booking-search-input"
                placeholder="Search tour package or destination"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search tour package or destination"
              />
              {search && (
                <button
                  type="button"
                  className="new-booking-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Clear search text"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              className={`new-booking-filter-btn ${filterDrawerOpen || hasAdvancedFilter ? "is-active" : ""}`}
              aria-expanded={filterDrawerOpen}
              onClick={() => setFilterDrawerOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
              <span>Filter</span>
              {hasAdvancedFilter && (
                <span className="new-booking-filter-dot" aria-hidden="true" />
              )}
            </button>

            <div className="new-booking-download-wrap" ref={downloadMenuRef}>
              <button
                type="button"
                className="new-booking-download-btn"
                aria-expanded={downloadMenuOpen}
                onClick={() => setDownloadMenuOpen((open) => !open)}
              >
                <Download size={15} aria-hidden="true" />
                <span>Download</span>
              </button>
              {downloadMenuOpen && (
                <div className="new-booking-download-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportPackages("csv")}
                  >
                    CSV (.csv)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportPackages("xlsx")}
                  >
                    Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportPackages("pdf")}
                  >
                    PDF (.pdf)
                  </button>
                </div>
              )}
            </div>
          </div>

          {filterDrawerOpen && (
            <div className="new-booking-advanced-filters">
              <label>
                <span>Bus type</span>
                <CustomSelect
                  value={climateFilter}
                  onChange={(e) =>
                    setClimateFilter(e.target.value as ClimateFilter)
                  }
                >
                  <option value="ALL">All bus types</option>
                  <option value="AC">AC only</option>
                  <option value="NON_AC">Non-AC only</option>
                </CustomSelect>
              </label>
              <label>
                <span>Availability</span>
                <CustomSelect
                  value={seatsFilter}
                  onChange={(e) =>
                    setSeatsFilter(e.target.value as SeatsFilter)
                  }
                >
                  <option value="ALL">All packages</option>
                  <option value="AVAILABLE">Available seats only</option>
                  <option value="5">5+ places</option>
                  <option value="10">10+ places</option>
                  <option value="20">20+ places</option>
                  <option value="UNLIMITED">No limit</option>
                </CustomSelect>
              </label>
              <label>
                <span>Month</span>
                <CustomSelect
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                >
                  <option value="ALL">All months</option>
                  {availableMonths.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </CustomSelect>
              </label>
              <label>
                <span>Exact date</span>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                />
              </label>
              <label>
                <span>Layout</span>
                <CustomSelect
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as ViewMode)}
                >
                  <option value="grid">Cards view</option>
                  <option value="table">Table view</option>
                </CustomSelect>
              </label>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  className="new-booking-reset-btn"
                  onClick={resetFilters}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Clear all
                </button>
              )}
            </div>
          )}

          <div className="new-booking-chips-stack">
            <div
              className="new-booking-chip-row"
              role="group"
              aria-label="Duration filter"
            >
              <button
                type="button"
                className={`new-booking-chip ${durationFilter === "ALL" ? "is-active" : ""}`}
                onClick={() => setDurationFilter("ALL")}
              >
                All
              </button>
              {durationOptions.map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`new-booking-chip ${durationFilter === days ? "is-active" : ""}`}
                  onClick={() =>
                    setDurationFilter((curr) => (curr === days ? "ALL" : days))
                  }
                >
                  {days} {days === 1 ? "Day" : "Days"}
                </button>
              ))}
            </div>

            {branchOptions.length > 0 && (
              <div
                className="new-booking-chip-row"
                role="group"
                aria-label="Branch filter"
              >
                <button
                  type="button"
                  className={`new-booking-chip ${branchFilter === "ALL" ? "is-active" : ""}`}
                  onClick={() => setBranchFilter("ALL")}
                >
                  All branches
                </button>
                {branchOptions.map((branch) => (
                  <button
                    key={branch.id}
                    type="button"
                    className={`new-booking-chip ${branchFilter === branch.id ? "is-active" : ""}`}
                    onClick={() =>
                      setBranchFilter((curr) =>
                        curr === branch.id ? "ALL" : branch.id,
                      )
                    }
                  >
                    {branch.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!sortedTours.length ? (
            <div className="new-booking-state-card">
              <Compass size={30} aria-hidden="true" />
              <h3>No matching tour packages</h3>
              <p>
                Try clearing one of the filters or searching a different
                destination.
              </p>
              <button
                type="button"
                className="new-booking-reset-btn"
                onClick={resetFilters}
              >
                Clear all filters
              </button>
            </div>
          ) : viewMode === "grid" ? (
            <div className="new-booking-cards-grid">
              {sortedTours.map((tour) => {
                const isFull = tour.availableSeats === 0;
                const isLow =
                  tour.availableSeats != null &&
                  tour.availableSeats > 0 &&
                  tour.availableSeats <= 10;
                const isSelected = !isFull && highlightedId === tour.id;
                const pkgTitle = packageDisplayName(tour);

                return (
                  <article
                    key={tour.id}
                    className={`new-booking-card ${isSelected ? "is-selected" : ""} ${isFull ? "is-full" : ""}`}
                    onMouseEnter={() => {
                      if (!isFull) setHighlightedId(tour.id);
                    }}
                    onClick={() => {
                      if (isFull) {
                        setSoldOutClickedName(pkgTitle);
                      } else {
                        setHighlightedId(tour.id);
                      }
                    }}
                  >
                    <div className="new-booking-card-top">
                      <h2 className="new-booking-card-title">{pkgTitle}</h2>
                      {isFull ? (
                        <span className="new-booking-seats-badge is-full">
                          Full
                        </span>
                      ) : tour.availableSeats == null ? (
                        <span className="new-booking-seats-badge is-open">
                          Open
                        </span>
                      ) : (
                        <span
                          className={`new-booking-seats-badge ${isLow ? "is-low" : "is-good"}`}
                        >
                          {tour.availableSeats} left
                        </span>
                      )}
                    </div>

                    <p className="new-booking-card-meta">
                      <CalendarDays size={14} aria-hidden="true" />
                      <span>
                        {formatShortDeparture(tour)} ·{" "}
                        {getPackageNightsText(tour)}
                      </span>
                    </p>

                    <div className="new-booking-card-foot">
                      <div className="new-booking-card-price">
                        <strong>{formatPrice(tour.fare)}</strong>
                        <span>/ person</span>
                      </div>
                      {!isFull && (
                        <button
                          type="button"
                          className="new-booking-select-btn"
                          aria-label={`Select tour package: ${pkgTitle}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onBook(tour);
                          }}
                        >
                          Select
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="booking-tour-table-card">
              <table className="booking-tour-table">
                <thead>
                  <tr>
                    <TableSortHeader
                      columnKey="name"
                      label="Package"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <TableSortHeader
                      columnKey="date"
                      label="Departure"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <TableSortHeader
                      columnKey="seats"
                      label="Places"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <TableSortHeader
                      columnKey="fare"
                      label="Fare"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <TableSortHeader
                      columnKey="branch"
                      label="Branch · Added by"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <th scope="col" className="booking-table-actions-col">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTours.map((tour) => {
                    const isFull = tour.availableSeats === 0;
                    const pkgTitle = packageDisplayName(tour);
                    return (
                      <tr key={tour.id}>
                        <td>
                          <strong>{pkgTitle}</strong>
                          <div className="booking-table-code">
                            {tour.tripCode}
                          </div>
                        </td>
                        <td>
                          {formatShortDeparture(tour)} ·{" "}
                          {getPackageNightsText(tour)}
                        </td>
                        <td>
                          {isFull
                            ? "Full"
                            : tour.availableSeats == null
                              ? "Open"
                              : `${tour.availableSeats} left`}
                        </td>
                        <td>{formatPrice(tour.fare)} / person</td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={tour.branchNames}
                            branchName={tour.branch?.name}
                            addedBy={tour.addedBy}
                          />
                        </td>
                        <td className="booking-table-actions-col">
                          {!isFull && (
                            <button
                              type="button"
                              className="new-booking-select-btn"
                              onClick={() => onBook(tour)}
                            >
                              Select
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {fullAlertName && (
            <div className="new-booking-full-warning" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                All places for &ldquo;{fullAlertName}&rdquo; are full. Choose
                another tour package or date.
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
