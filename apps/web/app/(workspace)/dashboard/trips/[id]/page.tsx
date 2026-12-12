"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BusFront,
  Check,
  Download,
  Pencil,
  Search,
  Share2,
  Ticket,
  X,
} from "lucide-react";
import { RecordSkeleton } from "../../../../../src/ui/Skeleton";
import { fetchAllPages } from "../../../../../src/ui/fetch-all-pages";
import { downloadTable } from "../../../../../src/ui/table-export";
import { CustomSelect } from "../../../../../src/ui/CustomSelect";
import { useFormattingLocale } from "../../../../../src/i18n/format-client";
import { localizeText } from "../../../../../src/i18n/errors";
import { useAuth } from "../../../../../src/features/auth/components/AuthProvider";
import {
  cancelTrip,
  cancelTripSeries,
  getBookings,
  getBuses,
  getDrivers,
  getProfile,
  getTrip,
  getTrips,
  getTripSeries,
  updateTrip,
  type BookingRecord,
  type Bus,
  type Driver,
  type Trip,
  type TripOccurrence,
} from "../../../../../src/features/auth/services/api-client";
import { createTripBrochurePdf } from "../../../../../src/features/transport/TripBrochure";
import { TripShareModal } from "../../../../../src/features/transport/TripShareModal";
import "../../../../../src/styles/tour-package-wizard.css";
import "../../../../../src/styles/tour-package-detail.css";

type TripDetail = Trip & {
  route: Trip["route"] & {
    stops: {
      id: string;
      name: string;
      city?: string | null;
      sequence: number;
      estimatedMinutesFromOrigin?: number | null;
    }[];
  };
};

type ViewMode = "overview" | "assign" | "cancel";

function formatShortRange(start: string, end?: string | null) {
  if (!start) return "—";
  const s = new Date(start);
  if (Number.isNaN(s.getTime())) return "—";
  if (!end) {
    return s.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  }
  const e = new Date(end);
  if (Number.isNaN(e.getTime())) {
    return s.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  }
  if (
    s.getUTCMonth() === e.getUTCMonth() &&
    s.getUTCFullYear() === e.getUTCFullYear()
  ) {
    const month = s.toLocaleDateString("en-IN", {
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

function adultAndChildRates(trip: TripDetail) {
  const defaultPrice =
    trip.prices?.find((p) => p.kind === "PRICE" && p.isDefault) ??
    trip.prices?.find((p) => p.kind === "PRICE");
  const adult = Number(defaultPrice?.amount ?? trip.fare ?? 0);
  const childDisc = trip.prices?.find(
    (p) => p.kind === "DISCOUNT" && p.audience === "CHILD",
  );
  let child = adult;
  if (childDisc && adult > 0) {
    const disc =
      childDisc.amountType === "PERCENTAGE"
        ? (adult * Number(childDisc.amount)) / 100
        : Number(childDisc.amount);
    child = Math.max(0, Math.round(adult - disc));
  }
  return { adult, child };
}

function discountSummary(trip: TripDetail): string {
  const discounts = (trip.prices ?? []).filter((p) => p.kind === "DISCOUNT");
  if (!discounts.length) return "No discount";
  return discounts
    .map((d) => {
      const val =
        d.amountType === "PERCENTAGE"
          ? `${Number(d.amount)}%`
          : `₹${Number(d.amount).toLocaleString("en-IN")}`;
      const name = d.label?.trim() || d.audience?.trim();
      return name ? `${name}: ${val}` : val;
    })
    .join(" · ");
}

function primaryCustomer(row: BookingRecord) {
  const first = row.passengers?.[0];
  if (!first) return "Customer";
  return (
    `${first.firstName ?? ""} ${first.lastName ?? ""}`.trim() || "Customer"
  );
}

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const locale = useFormattingLocale();
  const { user } = useAuth();

  const canUpdateTrip =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("trip:update"));
  const canCreateBooking =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("booking:create"));
  const canCancelTrip =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("trip:cancel")) ||
    Boolean(user?.permissions.includes("trip:delete"));

  const [viewMode, setViewMode] = useState<ViewMode>("overview");
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [series, setSeries] = useState<TripOccurrence[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Bookings search toggle
  const [bookingSearchOpen, setBookingSearchOpen] = useState(false);
  const [bookingSearch, setBookingSearch] = useState("");

  // Modals / PDF actions
  const [shareOpen, setShareOpen] = useState(false);
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");

  // Assign Bus & Driver view state (Image 8)
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedBusId, setSelectedBusId] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [assignScope, setAssignScope] = useState<"single" | "upcoming">(
    "single",
  );
  const [busConflict, setBusConflict] = useState<{
    busId: string;
    conflict: string;
  } | null>(null);
  const [assignSaving, setAssignSaving] = useState(false);

  // Cancel Package view state (Image 9)
  const [cancelScope, setCancelScope] = useState<"single" | "upcoming" | "all">(
    "single",
  );
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [loadedTrip, loadedSeries, bookingPage] = await Promise.all([
        getTrip(id),
        getTripSeries(id).catch(() => [] as TripOccurrence[]),
        getBookings({ tripId: id, limit: "100" }).catch(() => ({
          data: [] as BookingRecord[],
        })),
      ]);
      setTrip(loadedTrip);
      setSeries(loadedSeries);
      setBookings(bookingPage.data);
      setSelectedBusId(loadedTrip.bus?.id ?? "");
      setSelectedDriverId(loadedTrip.driver?.id ?? "");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load tour package"),
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  // Load buses & drivers when entering Assign mode
  useEffect(() => {
    if (viewMode !== "assign") return;
    let active = true;
    void Promise.all([
      fetchAllPages((page) =>
        getBuses({ page: String(page), limit: "100", status: "ACTIVE" }),
      ),
      fetchAllPages((page) =>
        getDrivers({ page: String(page), limit: "100", status: "ACTIVE" }),
      ),
    ])
      .then(([busRows, driverRows]) => {
        if (!active) return;
        setBuses(busRows);
        setDrivers(driverRows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [viewMode]);

  // Check if selected bus is already used on the same date by another active trip
  useEffect(() => {
    if (viewMode !== "assign" || !selectedBusId || !trip) return;
    let active = true;
    const targetBusId = selectedBusId;
    void getTrips({
      busId: targetBusId,
      travelDate: trip.travelDate.slice(0, 10),
      status: "ACTIVE",
      limit: "10",
    })
      .then((res) => {
        if (!active) return;
        const clash = res.data.find((other) => other.id !== trip.id);
        setBusConflict({
          busId: targetBusId,
          conflict: clash ? clash.tripCode : "",
        });
      })
      .catch(() => {
        if (active) setBusConflict({ busId: targetBusId, conflict: "" });
      });
    return () => {
      active = false;
    };
  }, [viewMode, selectedBusId, trip]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter(
      (b) =>
        b.pnr.toLowerCase().includes(q) ||
        primaryCustomer(b).toLowerCase().includes(q),
    );
  }, [bookings, bookingSearch]);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== "CANCELLED"),
    [bookings],
  );

  async function downloadBrochure() {
    if (!trip || brochureBusy) return;
    setBrochureBusy(true);
    setBrochureError("");
    try {
      const profile = await getProfile().catch(() => null);
      const pdf = await createTripBrochurePdf({
        type: "TOUR",
        agencyName:
          trip.agency?.name ??
          profile?.agency?.name ??
          user?.agencyName ??
          "Travel Agency",
        contact:
          trip.agency?.phone ??
          trip.agency?.email ??
          profile?.agency?.phone ??
          user?.email ??
          "",
        tripCode: trip.tripCode,
        routeName: trip.route.name,
        source: trip.route.source,
        destination: trip.route.destination,
        travelDate: trip.travelDate.slice(0, 10),
        returnDate: trip.returnDate?.slice(0, 10) ?? "",
        durationDays: trip.durationDays ? String(trip.durationDays) : "",
        capacity: trip.capacity ? String(trip.capacity) : "",
        itinerary: (trip.itinerary ?? []).map((stop) => ({
          kind: stop.kind,
          city: stop.city,
          title: stop.title ?? undefined,
          place: stop.place ?? undefined,
          dayNumber: stop.dayNumber,
          visitDate: stop.visitDate ?? undefined,
          arrivalTime: stop.arrivalTime ?? undefined,
          departureTime: stop.departureTime ?? undefined,
          overnight: stop.overnight ?? undefined,
          notes: stop.notes ?? undefined,
        })),
        prices: trip.prices ?? [],
      });
      pdf.save(`${trip.tripCode}-brochure.pdf`);
    } catch (cause) {
      setBrochureError(
        cause instanceof Error
          ? cause.message
          : "Unable to prepare PDF brochure.",
      );
    } finally {
      setBrochureBusy(false);
    }
  }

  async function exportBookings() {
    if (!trip) return;
    await downloadTable(
      `${trip.tripCode}-Bookings`,
      [
        { header: "PNR", values: filteredBookings.map((b) => b.pnr) },
        {
          header: "Customer",
          values: filteredBookings.map((b) => primaryCustomer(b)),
        },
        {
          header: "Travellers",
          values: filteredBookings.map((b) => String(b.passengers.length)),
        },
      ],
      "csv",
      trip.travelDate.slice(0, 10),
    );
  }

  async function saveBusAndDriver() {
    if (!trip || assignSaving) return;
    setAssignSaving(true);
    setError("");
    try {
      const payload = {
        busId: selectedBusId || null,
        driverId: selectedDriverId || null,
      };
      if (assignScope === "upcoming" && series.length > 1) {
        const currentDate = trip.travelDate.slice(0, 10);
        const upcomingIds = series
          .filter(
            (occ) =>
              occ.status === "SCHEDULED" &&
              occ.travelDate.slice(0, 10) >= currentDate,
          )
          .map((occ) => occ.id);
        const targetIds = upcomingIds.length ? upcomingIds : [trip.id];
        await Promise.all(targetIds.map((occId) => updateTrip(occId, payload)));
      } else {
        await updateTrip(trip.id, payload);
      }
      await loadAll();
      setViewMode("overview");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to assign bus and driver.",
      );
    } finally {
      setAssignSaving(false);
    }
  }

  async function confirmCancellation() {
    if (!trip || cancelling) return;
    setCancelling(true);
    setError("");
    try {
      if (cancelScope === "single" || series.length <= 1) {
        await cancelTrip(trip.id);
      } else if (cancelScope === "upcoming") {
        await cancelTripSeries(trip.id, trip.travelDate.slice(0, 10));
      } else {
        const earliest =
          series.map((s) => s.travelDate.slice(0, 10)).sort()[0] ||
          trip.travelDate.slice(0, 10);
        await cancelTripSeries(trip.id, earliest);
      }
      setCancelConfirmOpen(false);
      await loadAll();
      setViewMode("overview");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to cancel tour package.",
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading) return <RecordSkeleton />;
  if (!trip) {
    return (
      <div className="tview-page">
        <div className="state-message state-error">
          <strong>{error || "Tour package not found."}</strong>
        </div>
        <Link href="/dashboard/trips" className="tview-action-btn is-white">
          Back to tour packages
        </Link>
      </div>
    );
  }

  const packageName =
    trip.route.name?.trim() ||
    `${trip.route.source} → ${trip.route.destination || "Multiple"}`;
  const totalSeats = trip.totalSeats ?? trip.capacity ?? trip.bus?.totalSeats;
  const remainingSeats =
    trip.availableSeats ?? (totalSeats != null ? totalSeats : null);
  const bookedSeats =
    totalSeats != null && remainingSeats != null
      ? Math.max(0, totalSeats - remainingSeats)
      : bookings
          .filter((b) => b.status === "CONFIRMED")
          .reduce(
            (sum, b) =>
              sum + b.passengers.filter((p) => Number(p.age ?? 5) >= 5).length,
            0,
          );
  const { adult, child } = adultAndChildRates(trip);

  const statusPill =
    trip.status === "CANCELLED"
      ? { label: "Cancelled", cls: "is-cancelled" }
      : totalSeats != null && remainingSeats === 0
        ? { label: "Full", cls: "is-full" }
        : trip.status === "COMPLETED"
          ? { label: "Completed", cls: "is-completed" }
          : { label: "Active", cls: "is-active" };

  // View Mode 2: Bus and Driver Assignment (Image 8)
  if (viewMode === "assign") {
    return (
      <div className="tview-page">
        <header className="tview-header">
          <div className="tview-header-left">
            <button
              type="button"
              className="tview-back-btn"
              aria-label="Back to package details"
              onClick={() => setViewMode("overview")}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1>Bus and driver</h1>
              <p className="tview-sub">
                {packageName} ·{" "}
                {new Date(trip.travelDate).toLocaleDateString(locale, {
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                })}
              </p>
            </div>
          </div>
        </header>

        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="tview-sub-card">
          <div className="twiz-grid-2">
            <label className="twiz-field">
              <span className="twiz-field-label">Bus</span>
              <CustomSelect
                className="twiz-control"
                value={selectedBusId}
                onChange={(e) => {
                  if (e.target.value === "__add_new__") {
                    window.location.assign("/dashboard/buses/new");
                    return;
                  }
                  setSelectedBusId(e.target.value);
                }}
              >
                <option value="">Not assigned</option>
                {buses.map((bus) => (
                  <option key={bus.id} value={bus.id}>
                    {bus.busNumber}
                    {bus.totalSeats ? ` · ${bus.totalSeats} seats` : ""}
                  </option>
                ))}
                <option value="__add_new__">+ Add new bus</option>
              </CustomSelect>
            </label>

            <label className="twiz-field">
              <span className="twiz-field-label">Driver</span>
              <CustomSelect
                className="twiz-control"
                value={selectedDriverId}
                onChange={(e) => {
                  if (e.target.value === "__add_new__") {
                    window.location.assign("/dashboard/drivers/new");
                    return;
                  }
                  setSelectedDriverId(e.target.value);
                }}
              >
                <option value="">Not assigned</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.firstName} {driver.lastName}
                  </option>
                ))}
                <option value="__add_new__">+ Add new driver</option>
              </CustomSelect>
            </label>
          </div>

          <div className="twiz-field">
            <span className="twiz-field-label">Apply to</span>
            <div className="tview-toggle-grid-2">
              <button
                type="button"
                className={`tview-toggle-btn ${assignScope === "single" ? "is-active" : ""}`}
                onClick={() => setAssignScope("single")}
              >
                Only this date
              </button>
              <button
                type="button"
                className={`tview-toggle-btn ${assignScope === "upcoming" ? "is-active" : ""}`}
                disabled={series.length <= 1}
                onClick={() => setAssignScope("upcoming")}
              >
                All upcoming dates
              </button>
            </div>
          </div>

          {selectedBusId &&
            busConflict &&
            busConflict.busId === selectedBusId && (
              <div
                className={
                  busConflict.conflict
                    ? "tview-alert-amber"
                    : "tview-alert-green"
                }
                role="status"
              >
                {busConflict.conflict ? (
                  <>
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      This bus is already assigned to {busConflict.conflict} on
                      this date
                    </span>
                  </>
                ) : (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span>This bus has no other booking on this date</span>
                  </>
                )}
              </div>
            )}

          <div className="tview-sub-footer">
            <button
              type="button"
              className="twiz-btn-next"
              disabled={assignSaving}
              onClick={() => void saveBusAndDriver()}
            >
              <Check size={16} aria-hidden="true" />
              <span>{assignSaving ? "Saving…" : "Save"}</span>
            </button>
            <button
              type="button"
              className="twiz-btn-back"
              disabled={assignSaving}
              onClick={() => setViewMode("overview")}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // View Mode 3: Cancel Package (Image 9)
  if (viewMode === "cancel") {
    return (
      <div className="tview-page">
        <header className="tview-header">
          <div className="tview-header-left">
            <button
              type="button"
              className="tview-back-btn"
              aria-label="Back to package details"
              onClick={() => setViewMode("overview")}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1>Cancel package</h1>
              <p className="tview-sub">
                {packageName} · {trip.tripCode}
              </p>
            </div>
          </div>
        </header>

        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="tview-sub-card">
          <div className="twiz-field">
            <span className="twiz-field-label">Which dates</span>
            <div className="tview-toggle-grid-3">
              <button
                type="button"
                className={`tview-toggle-btn ${cancelScope === "single" ? "is-active" : ""}`}
                onClick={() => setCancelScope("single")}
              >
                Only this date
              </button>
              <button
                type="button"
                className={`tview-toggle-btn ${cancelScope === "upcoming" ? "is-active" : ""}`}
                disabled={series.length <= 1}
                onClick={() => setCancelScope("upcoming")}
              >
                All upcoming
              </button>
              <button
                type="button"
                className={`tview-toggle-btn ${cancelScope === "all" ? "is-active" : ""}`}
                disabled={series.length <= 1}
                onClick={() => setCancelScope("all")}
              >
                All dates
              </button>
            </div>
          </div>

          <div className="tview-alert-amber" role="status">
            <AlertTriangle size={17} aria-hidden="true" />
            <span>
              {activeBookings.length}{" "}
              {activeBookings.length === 1 ? "booking" : "bookings"} will be
              affected
            </span>
          </div>

          {activeBookings.length > 0 && (
            <table className="tview-table">
              <thead>
                <tr>
                  <th scope="col">PNR</th>
                  <th scope="col">Customer</th>
                  <th scope="col" className="is-right">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeBookings.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link
                        prefetch={false}
                        href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                        className="tview-pnr-link"
                      >
                        {row.pnr}
                      </Link>
                    </td>
                    <td data-label="Customer">{primaryCustomer(row)}</td>
                    <td data-label="Amount" className="is-right">
                      ₹{Number(row.totalAmount ?? 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="tview-sub-footer">
            <button
              type="button"
              className="twiz-btn-next"
              onClick={() => setCancelConfirmOpen(true)}
            >
              Cancel package
            </button>
            <button
              type="button"
              className="twiz-btn-back"
              onClick={() => setViewMode("overview")}
            >
              Keep it
            </button>
          </div>
        </div>

        {cancelConfirmOpen && (
          <div
            className="tview-modal-backdrop"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !cancelling)
                setCancelConfirmOpen(false);
            }}
          >
            <section
              className="tview-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-pkg-confirm-title"
            >
              <div className="tview-modal-icon" aria-hidden="true">
                <AlertTriangle size={24} />
              </div>
              <h2 id="cancel-pkg-confirm-title">Cancel this package?</h2>
              <p>
                Have you reviewed the affected bookings? Once confirmed, this
                cannot be undone.
              </p>
              <div className="tview-modal-actions">
                <button
                  type="button"
                  className="twiz-action-pill is-danger"
                  style={{
                    minHeight: 42,
                    padding: "0 20px",
                    border: "1px solid #d60a22",
                    background: "#ffffff",
                    color: "#c8102e",
                  }}
                  disabled={cancelling}
                  onClick={() => void confirmCancellation()}
                >
                  <X size={15} aria-hidden="true" />
                  <span>{cancelling ? "Cancelling…" : "Yes, cancel"}</span>
                </button>
                <button
                  type="button"
                  className="twiz-btn-back"
                  disabled={cancelling}
                  onClick={() => setCancelConfirmOpen(false)}
                >
                  Keep it
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  // View Mode 1: Package Detail Overview (Image 7)
  return (
    <div className="tview-page">
      <header className="tview-header">
        <div className="tview-header-left">
          <Link
            prefetch={false}
            href="/dashboard/trips"
            className="tview-back-btn"
            aria-label="Back to tour packages"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1>{packageName}</h1>
            <p className="tview-sub">
              {trip.tripCode} ·{" "}
              {formatShortRange(trip.travelDate, trip.returnDate)}
            </p>
          </div>
        </div>

        <div className="tview-header-badges">
          <span className={`tview-status-pill ${statusPill.cls}`}>
            {statusPill.label}
          </span>
          <span className="tview-places-badge">
            {remainingSeats != null
              ? `${remainingSeats} places left`
              : "Open places"}
          </span>
        </div>
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      {brochureError && (
        <div className="state-message state-error" role="alert">
          {brochureError}
        </div>
      )}

      <div className="tview-grid">
        <div className="tview-main-stack">
          <section className="tview-card" aria-label="Package summary">
            <div className="tview-info-grid">
              <div className="tview-info-item">
                <span>Route</span>
                <strong>
                  {trip.route.source} → {trip.route.destination || "Multiple"}
                </strong>
              </div>
              <div className="tview-info-item">
                <span>Branch</span>
                <strong>
                  {trip.branchNames?.length
                    ? trip.branchNames.join(", ")
                    : trip.branch.name}
                </strong>
              </div>
              <div className="tview-info-item">
                <span>Adult rate</span>
                <strong>₹{adult.toLocaleString("en-IN")}</strong>
              </div>
              <div className="tview-info-item">
                <span>Child rate</span>
                <strong>₹{child.toLocaleString("en-IN")}</strong>
              </div>
              <div className="tview-info-item">
                <span>Discount</span>
                <strong>{discountSummary(trip)}</strong>
              </div>
              <div className="tview-info-item">
                <span>Bus</span>
                <strong>{trip.bus?.busNumber ?? "Not assigned"}</strong>
              </div>
              <div className="tview-info-item">
                <span>Driver</span>
                <strong>
                  {trip.driver
                    ? `${trip.driver.firstName} ${trip.driver.lastName}`
                    : "Not assigned"}
                </strong>
              </div>
            </div>
          </section>

          <section
            className="tview-card"
            aria-labelledby="availability-heading"
          >
            <h2 id="availability-heading" className="tview-card-title">
              Place availability
            </h2>
            <div className="tview-availability-grid">
              <div className="tview-stat-box">
                <span>Total</span>
                <strong>{totalSeats ?? "Open"}</strong>
              </div>
              <div className="tview-stat-box">
                <span>Booked</span>
                <strong>{bookedSeats}</strong>
              </div>
            </div>
            <div className="tview-remaining-box">
              <span>Remaining</span>
              <strong>{remainingSeats ?? "Unlimited"}</strong>
            </div>
          </section>

          <section
            className="tview-card"
            aria-labelledby="pkg-bookings-heading"
          >
            <div className="tview-bookings-head">
              <h2 id="pkg-bookings-heading" className="tview-card-title">
                Bookings for this package
              </h2>
              <div className="tview-bookings-tools">
                <button
                  type="button"
                  className="tview-icon-pill"
                  aria-label="Search bookings"
                  onClick={() => setBookingSearchOpen((open) => !open)}
                >
                  <Search size={15} />
                </button>
                <button
                  type="button"
                  className="tview-tool-pill"
                  disabled={!filteredBookings.length}
                  onClick={() => void exportBookings()}
                >
                  Download
                </button>
              </div>
            </div>

            {bookingSearchOpen && (
              <input
                type="search"
                className="tview-inline-search"
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                placeholder="Search PNR or customer name"
              />
            )}

            {filteredBookings.length === 0 ? (
              <p className="tview-sub">No bookings yet for this departure.</p>
            ) : (
              <table className="tview-table">
                <thead>
                  <tr>
                    <th scope="col">PNR</th>
                    <th scope="col">Customer</th>
                    <th scope="col" className="is-right">
                      Travellers
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link
                          prefetch={false}
                          href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                          className="tview-pnr-link"
                        >
                          {row.pnr}
                        </Link>
                      </td>
                      <td data-label="Customer">{primaryCustomer(row)}</td>
                      <td data-label="Travellers" className="is-right">
                        {row.passengers.length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="tview-actions-card" aria-label="Next actions">
          <h2 className="tview-card-title">Next actions</h2>

          {canCreateBooking && trip.status !== "CANCELLED" && (
            <Link
              prefetch={false}
              href={`/dashboard/bookings/new?tourId=${encodeURIComponent(trip.id)}`}
              className="tview-action-btn is-red"
            >
              <Ticket size={16} aria-hidden="true" />
              <span>Add booking</span>
            </Link>
          )}

          {canUpdateTrip && (
            <Link
              prefetch={false}
              href={`/dashboard/trips/${encodeURIComponent(trip.id)}/edit`}
              className="tview-action-btn is-white"
            >
              <Pencil size={15} aria-hidden="true" />
              <span>Edit</span>
            </Link>
          )}

          {canUpdateTrip && (
            <button
              type="button"
              className="tview-action-btn is-blush"
              onClick={() => setViewMode("assign")}
            >
              <BusFront size={16} aria-hidden="true" />
              <span>Assign bus &amp; driver</span>
            </button>
          )}

          <button
            type="button"
            className="tview-action-btn is-green"
            onClick={() => setShareOpen(true)}
          >
            <Share2 size={15} aria-hidden="true" />
            <span>Share &amp; brochure</span>
          </button>

          <button
            type="button"
            className="tview-action-btn is-white"
            disabled={brochureBusy}
            onClick={() => void downloadBrochure()}
          >
            <Download size={15} aria-hidden="true" />
            <span>{brochureBusy ? "Preparing PDF…" : "Download PDF"}</span>
          </button>

          {canCancelTrip && trip.status !== "CANCELLED" && (
            <button
              type="button"
              className="tview-action-btn is-danger-outline"
              onClick={() => setViewMode("cancel")}
            >
              <X size={15} aria-hidden="true" />
              <span>Cancel package</span>
            </button>
          )}
        </aside>
      </div>

      {shareOpen && (
        <TripShareModal trip={trip} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}
