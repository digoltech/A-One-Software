"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Info,
  LoaderCircle,
  Plus,
  Search,
  Share2,
  Ticket,
  X,
} from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { createTicketDocument } from "@traos/shared/ticket";
import { downloadTicketPdf } from "./ticket-export";

import "../../styles/booking.css";
import "../../styles/record-ownership.css";

import { cn } from "../../lib/utils";
import { useAuth } from "../auth/components/AuthProvider";
import { EditRecordLink } from "../../ui/RecordPage";
import { SectionHeader } from "../../ui/SectionHeader";
import { Badge } from "../../ui/Badge";
import {
  getBookingByPnr,
  getBookingDrafts,
  getBookings,
  releaseTourHold,
  type BookingRecord,
} from "../auth/services/api-client";
import { cancelBookingFinance } from "../auth/services/api-client";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { BookingShareModal } from "./BookingShareModal";
import {
  deleteLocalBookingDraft,
  formatDraftRelativeTime,
  loadLocalBookingDrafts,
} from "./booking-drafts";

type UnifiedDraftItem = {
  id: string;
  tripId: string;
  tripCode: string;
  packageName: string;
  customerLabel: string;
  stepLabel: string;
  stepIndex: number;
  updatedAt: string;
  holdToken?: string | null;
  isLocal: boolean;
};

type PeriodFilter = "" | "today" | "yesterday" | "week" | "month";

function todayInIndia() {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

const initialTodayInIndia = todayInIndia();

function formatShortDate(dateValue: string, locale: string) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(locale || "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function packageLabel(row: BookingRecord) {
  const name = row.trip.route.name?.trim();
  if (name) return name;
  return `${row.trip.route.source} → ${row.trip.route.destination}`;
}

function primaryPassengerName(row: BookingRecord) {
  const first = row.passengers[0];
  if (!first) return "Customer";
  return (
    `${first.firstName ?? ""} ${first.lastName ?? ""}`.trim() || "Customer"
  );
}

function passengersSummary(row: BookingRecord) {
  const name = primaryPassengerName(row);
  const extra = row.passengers.length - 1;
  return extra > 0 ? `${name} +${extra}` : name;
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

export function BookingHistory({
  compact = false,
  initialSearch = "",
  initialStatus = "",
}: {
  compact?: boolean;
  initialSearch?: string;
  initialStatus?: string;
  initialType?: string;
}) {
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const t = useTranslations();
  const locale = useFormattingLocale();
  const confirm = useConfirmation();
  const preferredPageSize = useTablePageSize();
  const [activeTab, setActiveTab] = useState<"all" | "drafts">("all");
  const [pnr, setPnr] = useState(initialSearch);
  const [tripCode, setTripCode] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>("");
  const [status, setStatus] = useState(initialStatus);
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [totalAllCount, setTotalAllCount] = useState(0);
  const [draftCount, setDraftCount] = useState(0);
  const [packageOptions, setPackageOptions] = useState<
    { id: string; tripCode: string; name: string }[]
  >([]);
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [drafts, setDrafts] = useState<UnifiedDraftItem[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftSearch, setDraftSearch] = useState("");
  const [draftPeriod, setDraftPeriod] = useState<"" | "today" | "week">("");
  const [draftStepFilter, setDraftStepFilter] = useState("");
  const [draftFilterOpen, setDraftFilterOpen] = useState(false);
  const [draftDownloadOpen, setDraftDownloadOpen] = useState(false);
  const draftDownloadRef = useRef<HTMLDivElement>(null);
  const [removingDraftId, setRemovingDraftId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bulkCancelling, setBulkCancelling] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [shareBooking, setShareBooking] = useState<BookingRecord | null>(null);
  const [today, setToday] = useState(initialTodayInIndia);

  const pageSize = compact ? 5 : Math.min(preferredPageSize || 10, 10);
  const canCreateBooking =
    user?.role === "ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("booking:create"));

  const isPastBooking = (row: BookingRecord) =>
    row.trip.travelDate.slice(0, 10) < today;
  const isCancelledBooking = (row: BookingRecord) =>
    row.status === "CANCELLED" || row.trip.status === "CANCELLED";
  const rowTone = (row: BookingRecord) =>
    isCancelledBooking(row)
      ? "booking-row-cancelled"
      : isPastBooking(row)
        ? "booking-row-past"
        : undefined;

  async function downloadTicket(row: BookingRecord) {
    if (downloadingId) return;
    if (
      (row.status === "CANCELLED" || row.trip.status === "CANCELLED") &&
      !(await confirm({
        title: "Cancelled ticket",
        description: `This journey is cancelled. Ticket ${row.pnr} is not valid for travel. Continue only if you want a copy for your records.`,
        confirmLabel: "Continue to download",
        destructive: false,
      }))
    )
      return;
    setDownloadingId(row.id);
    setError("");
    try {
      const booking = await getBookingByPnr(row.pnr);
      await downloadTicketPdf(
        createTicketDocument(booking),
        "standard",
        locale,
        t,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to download ticket",
      );
    } finally {
      setDownloadingId(null);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBookings({
        page: String(page),
        limit: String(pageSize),
        search: pnr,
        tripCode,
        ...(selectedTripId ? { tripId: selectedTripId } : {}),
        date,
        ...(period ? { period } : {}),
        ...(status ? { status } : {}),
        ...(branchFilter ? { branchId: branchFilter } : {}),
        ...(employeeFilter ? { employee: employeeFilter } : {}),
      });
      setRows(result.data);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
      if (typeof result.meta.todayCount === "number") {
        setTodayCount(result.meta.todayCount);
      }
      if (typeof result.meta.totalAllCount === "number") {
        setTotalAllCount(result.meta.totalAllCount);
      }
      if (typeof result.meta.draftCount === "number") {
        const localCount = loadLocalBookingDrafts().length;
        setDraftCount(Math.max(result.meta.draftCount, localCount));
      }
      if (Array.isArray(result.meta.packageOptions)) {
        setPackageOptions(result.meta.packageOptions);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load bookings"),
      );
    } finally {
      setLoading(false);
    }
  }, [
    branchFilter,
    date,
    employeeFilter,
    page,
    pageSize,
    period,
    pnr,
    selectedTripId,
    status,
    tripCode,
  ]);

  const loadDrafts = useCallback(async () => {
    setDraftsLoading(true);
    setError("");
    try {
      const localList = loadLocalBookingDrafts();
      const serverList = await getBookingDrafts().catch(() => []);
      const localHoldTokens = new Set(
        localList.map((d) => d.holdToken).filter(Boolean),
      );
      const localTripIds = new Set(localList.map((d) => d.tripId));
      const merged: UnifiedDraftItem[] = [
        ...localList.map((d) => ({
          id: d.id,
          tripId: d.tripId,
          tripCode: d.tripCode,
          packageName: d.packageName,
          customerLabel: d.customerLabel,
          stepLabel: d.stepLabel,
          stepIndex: d.stepIndex,
          updatedAt: d.updatedAt,
          holdToken: d.holdToken,
          isLocal: true,
        })),
        ...serverList
          .filter(
            (s) => !localHoldTokens.has(s.token) && !localTripIds.has(s.tripId),
          )
          .map((s) => ({
            id: s.id,
            tripId: s.tripId,
            tripCode: s.tripCode,
            packageName: s.packageName,
            customerLabel: `${s.quantity} ${s.quantity === 1 ? "traveller" : "travellers"}`,
            stepLabel: "Step 2: Places",
            stepIndex: 0,
            updatedAt: s.expiresAt,
            holdToken: s.token,
            isLocal: false,
          })),
      ].sort(
        (a, b) => Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || ""),
      );
      setDrafts(merged);
      setDraftCount(merged.length);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load booking drafts"),
      );
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  async function handleRemoveDraft(draft: UnifiedDraftItem) {
    if (removingDraftId) return;
    setRemovingDraftId(draft.id);
    try {
      if (draft.isLocal) deleteLocalBookingDraft(draft.id);
      if (draft.holdToken) {
        await releaseTourHold(draft.holdToken).catch(() => undefined);
      }
      await loadDrafts();
    } finally {
      setRemovingDraftId(null);
    }
  }

  async function cancelSelected(
    selectedRows: BookingRecord[],
    clearSelection: () => void,
  ) {
    const confirmedRows = selectedRows.filter(
      (row) => row.status === "CONFIRMED",
    );
    if (!confirmedRows.length || bulkCancelling) return;
    const accepted = await confirm({
      title: `Cancel ${confirmedRows.length} selected booking${confirmedRows.length === 1 ? "" : "s"}?`,
      description: `This cancels ${confirmedRows.map((row) => row.pnr).join(", ")}. Eligible refunds will be recorded automatically with no cancellation fee. Booking and payment history will be retained.`,
      confirmLabel: "Cancel selected bookings",
      destructive: true,
    });
    if (!accepted) return;
    setBulkCancelling(true);
    setError("");
    try {
      for (const row of confirmedRows)
        await cancelBookingFinance(row.id, "Cancelled from booking history");
      clearSelection();
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Some selected bookings could not be cancelled. Refresh the list and review them.",
      );
      await load();
    } finally {
      setBulkCancelling(false);
    }
  }

  async function handleExport(format: ExportFormat) {
    if (exporting) return;
    setExporting(true);
    setDownloadMenuOpen(false);
    try {
      const allRows = await fetchAllPages((nextPage) =>
        getBookings({
          page: String(nextPage),
          limit: "100",
          search: pnr,
          tripCode,
          ...(selectedTripId ? { tripId: selectedTripId } : {}),
          date,
          ...(period ? { period } : {}),
          ...(status ? { status } : {}),
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(employeeFilter ? { employee: employeeFilter } : {}),
        }),
      );
      await downloadTable(
        "Bookings",
        [
          { header: "PNR", values: allRows.map((item) => item.pnr) },
          {
            header: "Customer",
            values: allRows.map((item) => primaryPassengerName(item)),
          },
          {
            header: "Tour package",
            values: allRows.map(
              (item) =>
                `${packageLabel(item)} · ${formatShortDate(item.trip.travelDate, locale)}`,
            ),
          },
          {
            header: "Passengers",
            values: allRows.map((item) => passengersSummary(item)),
          },
          {
            header: "Amount",
            values: allRows.map(
              (item) =>
                `${item.currency} ${formatDecimal(Number(item.totalAmount))}`,
            ),
          },
          {
            header: "Status",
            values: allRows.map((item) => {
              if (item.cancellationRequest?.status === "PENDING")
                return "Cancel request";
              if (isCancelledBooking(item)) return "Cancelled";
              if ((item.dueAmount ?? 0) > 0.01)
                return `Due ${item.currency} ${Math.round(item.dueAmount ?? 0)}`;
              return "Confirmed";
            }),
          },
        ],
        format,
        todayInIndia(),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to export bookings"),
      );
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (activeTab === "drafts") {
      const timer = window.setTimeout(() => void loadDrafts(), 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activeTab, loadDrafts]);

  useEffect(() => {
    if (!downloadMenuOpen && !draftDownloadOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        draftDownloadRef.current &&
        !draftDownloadRef.current.contains(event.target as Node)
      ) {
        setDraftDownloadOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [downloadMenuOpen, draftDownloadOpen]);

  const filteredDrafts = useMemo(() => {
    const q = draftSearch.trim().toLowerCase();
    const tz = "Asia/Kolkata";
    const dayFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const todayKey = today;
    const weekAgoMs = Date.parse(`${today}T00:00:00+05:30`) - 7 * 86_400_000;

    return drafts.filter((item) => {
      if (q) {
        const hay =
          `${item.packageName} ${item.customerLabel} ${item.tripCode} ${item.stepLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (draftStepFilter && String(item.stepIndex) !== draftStepFilter) {
        return false;
      }
      if (draftPeriod === "today") {
        const d = new Date(item.updatedAt);
        if (Number.isNaN(d.getTime()) || dayFmt.format(d) !== todayKey) {
          return false;
        }
      } else if (draftPeriod === "week") {
        const ms = Date.parse(item.updatedAt);
        if (!Number.isFinite(ms) || ms < weekAgoMs) {
          return false;
        }
      }
      return true;
    });
  }, [drafts, draftSearch, draftStepFilter, draftPeriod, today]);

  async function handleExportDrafts(format: ExportFormat) {
    setDraftDownloadOpen(false);
    await downloadTable(
      "Booking-Drafts",
      [
        {
          header: "Draft",
          values: filteredDrafts.map(
            (d) => `${d.packageName} · ${d.customerLabel}`,
          ),
        },
        {
          header: "Saved at",
          values: filteredDrafts.map((d) => d.stepLabel),
        },
        {
          header: "Last saved",
          values: filteredDrafts.map((d) =>
            formatDraftRelativeTime(d.updatedAt, locale),
          ),
        },
      ],
      format,
      todayInIndia(),
    );
  }

  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayInIndia()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const hasAdvancedFilter = Boolean(
    branchFilter || employeeFilter || date || tripCode,
  );
  const hasAnyFilter = Boolean(
    pnr || period || status || selectedTripId || hasAdvancedFilter,
  );
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);
  const paginationItems = useMemo(
    () => pageButtons(page, pages),
    [page, pages],
  );

  function resetAllFilters() {
    setPnr("");
    setPeriod("");
    setStatus("");
    setSelectedTripId("");
    setTripCode("");
    setDate("");
    setBranchFilter("");
    setEmployeeFilter("");
    setPage(1);
  }

  if (compact) {
    return (
      <section aria-labelledby="recent-bookings-title">
        <SectionHeader
          eyebrow={<Translate text={"Operations"} />}
          title={<LocalizedValue value={"Recent bookings"} />}
          description={<Translate text={"Your latest bookings at a glance."} />}
          id="recent-bookings-title"
        />
        {error && (
          <div className={cn("state-message state-error")} role="alert">
            {error}
          </div>
        )}
        <DataTable
          mobileCards
          compactCards
          className="ownership-table booking-ownership-table"
          exportRows={(scope) =>
            fetchAllPages((nextPage) =>
              getBookings({
                page: String(nextPage),
                limit: "100",
                search: scope === "filtered" ? pnr : "",
              }),
            )
          }
          title="Recent bookings"
          data={rows}
          rowKey={(row) => row.id}
          rowClassName={rowTone}
          loading={loading}
          searchValue={pnr}
          onSearchChange={(val) => {
            setPnr(val);
            setPage(1);
          }}
          searchPlaceholder="Search PNR, passenger name, email or phone number"
          filters={[]}
          pagination={{
            page,
            pageSize: 5,
            total,
            totalPages: pages,
            onPageChange: setPage,
          }}
          selectionActions={(selectedRows, clearSelection) => {
            const cancellableCount = selectedRows.filter(
              (row) => row.status === "CONFIRMED",
            ).length;
            return cancellableCount > 0 &&
              user?.permissions.includes("finance:cancel") ? (
              <button
                type="button"
                className="data-table-selection-action data-table-selection-danger"
                disabled={bulkCancelling}
                onClick={() =>
                  void cancelSelected(selectedRows, clearSelection)
                }
              >
                {bulkCancelling ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <X size={16} />
                )}
                {bulkCancelling
                  ? "Cancelling…"
                  : `Cancel ${cancellableCount} booking${cancellableCount === 1 ? "" : "s"}`}
              </button>
            ) : null;
          }}
          columns={[
            {
              id: "0",
              header: "PNR",
              sortValue: (row: BookingRecord) => row.pnr,
              render: (row: BookingRecord) => row.pnr,
            },
            {
              id: "1",
              header: "Trip · route · date",
              sortValue: (row: BookingRecord) =>
                `${row.trip.travelDate} ${row.trip.tripCode}`,
              exportValue: (row: BookingRecord) =>
                `${row.trip.tripCode} · ${row.trip.route.source} → ${row.trip.route.destination} · ${new Date(row.trip.travelDate).toLocaleDateString(getFormattingLocale())}`,
              render: (row: BookingRecord) =>
                `${row.trip.tripCode} ${row.trip.route.source} ${row.trip.route.destination}`,
            },
            {
              id: "2",
              header: "Customer · passengers · total",
              sortValue: (row: BookingRecord) => primaryPassengerName(row),
              render: (row: BookingRecord) =>
                `${row.passengers.length} passengers · ${row.currency} ${formatDecimal(Number(row.totalAmount))}`,
            },
            {
              id: "3",
              header: "Status",
              sortValue: (row: BookingRecord) => row.status,
              render: (row: BookingRecord) => row.status,
            },
            { id: "ownership", header: "Branch · added by" },
            { id: "4", header: "Actions", sortable: false },
          ]}
          renderRow={(row, selectionCell) => (
            <tr key={row.id} className={rowTone(row)}>
              {selectionCell}
              <td>
                <Link
                  prefetch={false}
                  className="text-link"
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                >
                  {row.pnr}
                </Link>
              </td>
              <td>
                <div className="booking-history-journey">
                  <Link
                    prefetch={false}
                    className="text-link"
                    href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}
                  >
                    <strong>{row.trip.tripCode}</strong>
                  </Link>
                  <span>
                    {row.trip.route.source} → {row.trip.route.destination}
                  </span>
                  <small>{formatShortDate(row.trip.travelDate, locale)}</small>
                </div>
              </td>
              <td>
                <div className="booking-history-total">
                  <strong>
                    {row.passengers.length}{" "}
                    {row.passengers.length === 1 ? "passenger" : "passengers"}
                  </strong>
                  <span>
                    {row.currency} {formatDecimal(Number(row.totalAmount))}
                  </span>
                </div>
              </td>
              <td>
                <Badge
                  className={
                    isCancelledBooking(row)
                      ? "booking-status-cancelled"
                      : "booking-status-confirmed"
                  }
                >
                  {isCancelledBooking(row) ? "CANCELLED" : row.status}
                </Badge>
              </td>
              <td>
                <RecordOwnershipCell
                  branchNames={row.branchNames ?? [row.branchId]}
                  addedBy={row.addedBy}
                />
              </td>
              <td className="data-table-actions-cell">
                <div className="table-actions">
                  <EditRecordLink
                    href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}/edit`}
                  />
                  <button
                    type="button"
                    className="button button-secondary record-edit-link"
                    onClick={() => setShareBooking(row)}
                  >
                    <Share2 size={15} aria-hidden="true" />
                    {t("Share")}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary record-edit-link"
                    disabled={downloadingId !== null}
                    onClick={() => void downloadTicket(row)}
                  >
                    <Download size={15} aria-hidden="true" />
                    {t("Download")}
                  </button>
                </div>
              </td>
            </tr>
          )}
        />
        {shareBooking && (
          <BookingShareModal
            booking={shareBooking}
            onClose={() => setShareBooking(null)}
          />
        )}
      </section>
    );
  }

  return (
    <section className="tickets-page" aria-labelledby="booking-history-title">
      <header className="tickets-header">
        <div>
          <h1 id="booking-history-title">
            <Translate text="All bookings" />
          </h1>
          <p className="tickets-subtitle">
            {activeTab === "drafts" ? (
              <Translate text="Incomplete bookings, finish later" />
            ) : (
              <>
                Today {todayCount.toLocaleString(locale)} · Total{" "}
                {totalAllCount.toLocaleString(locale)}
              </>
            )}
          </p>
        </div>
        {canCreateBooking && (
          <Link
            prefetch={false}
            href="/dashboard/bookings/new"
            className="tickets-new-button"
          >
            <Plus size={16} aria-hidden="true" />
            <span>
              <Translate text="New booking" />
            </span>
          </Link>
        )}
      </header>

      <div className="tickets-tabs" role="tablist" aria-label="Booking view">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "all"}
          className={`tickets-tab ${activeTab === "all" ? "is-active" : ""}`}
          onClick={() => setActiveTab("all")}
        >
          <Translate text="All" />
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "drafts"}
          className={`tickets-tab ${activeTab === "drafts" ? "is-active" : ""}`}
          onClick={() => setActiveTab("drafts")}
        >
          <Translate text="Drafts" /> ({draftCount})
        </button>
      </div>

      {activeTab === "all" ? (
        <>
          <div className="tickets-toolbar">
            <div className="tickets-search-wrap">
              <Search
                size={16}
                className="tickets-search-icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="tickets-search-input"
                value={pnr}
                onChange={(event) => {
                  setPnr(event.target.value);
                  setPage(1);
                }}
                placeholder={t("Search PNR, name or phone")}
                aria-label={t("Search PNR, name or phone")}
              />
              {pnr && (
                <button
                  type="button"
                  className="tickets-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setPnr("");
                    setPage(1);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              className={`tickets-filter-button ${filterDrawerOpen || hasAdvancedFilter ? "is-active" : ""}`}
              aria-expanded={filterDrawerOpen}
              onClick={() => setFilterDrawerOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
              <span>
                <Translate text="Filter" />
              </span>
              {hasAdvancedFilter && (
                <span className="tickets-filter-dot" aria-hidden="true" />
              )}
            </button>

            <div className="tickets-download-wrap" ref={downloadMenuRef}>
              <button
                type="button"
                className="tickets-download-button"
                disabled={exporting}
                aria-expanded={downloadMenuOpen}
                onClick={() => setDownloadMenuOpen((open) => !open)}
              >
                {exporting ? (
                  <LoaderCircle size={15} className="spin" aria-hidden="true" />
                ) : (
                  <Download size={15} aria-hidden="true" />
                )}
                <span>
                  <Translate text={exporting ? "Exporting…" : "Download"} />
                </span>
              </button>
              {downloadMenuOpen && (
                <div className="tickets-download-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("csv")}
                  >
                    CSV (.csv)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("xlsx")}
                  >
                    Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("pdf")}
                  >
                    PDF (.pdf)
                  </button>
                </div>
              )}
            </div>
          </div>

          {filterDrawerOpen && (
            <div className="tickets-advanced-filters">
              <label>
                <span>Branch</span>
                <select
                  value={branchFilter}
                  onChange={(event) => {
                    setBranchFilter(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All branches</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Staff</span>
                <select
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
                </select>
              </label>
              <label>
                <span>Travel date</span>
                <input
                  type="date"
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                <span>Trip code</span>
                <input
                  type="text"
                  value={tripCode}
                  placeholder="e.g. TRP-102"
                  onChange={(event) => {
                    setTripCode(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              {hasAnyFilter && (
                <button
                  type="button"
                  className="tickets-reset-button"
                  onClick={resetAllFilters}
                >
                  Clear all
                </button>
              )}
            </div>
          )}

          <div className="tickets-chips-stack">
            <div
              className="tickets-chip-row"
              role="group"
              aria-label="Booking date range"
            >
              {(
                [
                  { id: "", label: "All dates" },
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "week", label: "This week" },
                  { id: "month", label: "This month" },
                ] as { id: PeriodFilter; label: string }[]
              ).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`tickets-chip ${period === item.id ? "is-active" : ""}`}
                  onClick={() => {
                    setPeriod(item.id);
                    setPage(1);
                  }}
                >
                  <Translate text={item.label} />
                </button>
              ))}
            </div>

            <div
              className="tickets-chip-row"
              role="group"
              aria-label="Booking status"
            >
              {[
                { id: "", label: "All" },
                { id: "CONFIRMED", label: "Confirmed" },
                { id: "PAYMENT_DUE", label: "Payment due" },
                { id: "CANCELLATION_REQUEST", label: "Cancel request" },
                { id: "CANCELLED", label: "Cancelled" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`tickets-chip ${status === item.id ? "is-active" : ""}`}
                  onClick={() => {
                    setStatus(item.id);
                    setPage(1);
                  }}
                >
                  <Translate text={item.label} />
                </button>
              ))}
            </div>

            <div
              className="tickets-chip-row"
              role="group"
              aria-label="Tour package filter"
            >
              <button
                type="button"
                className={`tickets-chip ${selectedTripId === "" ? "is-active" : ""}`}
                onClick={() => {
                  setSelectedTripId("");
                  setPage(1);
                }}
              >
                Package: All
              </button>
              {packageOptions.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  className={`tickets-chip ${selectedTripId === pkg.id ? "is-active" : ""}`}
                  onClick={() => {
                    setSelectedTripId((curr) =>
                      curr === pkg.id ? "" : pkg.id,
                    );
                    setPage(1);
                  }}
                >
                  {pkg.name}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="state-message state-error" role="alert">
              {error}
            </div>
          )}

          <div className="tickets-table-card">
            {loading ? (
              <div className="tickets-loading" role="status">
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                <span>Loading bookings…</span>
              </div>
            ) : rows.length === 0 ? (
              <div className="tickets-empty">
                <Ticket size={24} aria-hidden="true" />
                <strong>No bookings found</strong>
                <p>
                  {hasAnyFilter
                    ? "Try clearing one of the active filters or searching a different PNR."
                    : "Create your first booking to see tickets listed here."}
                </p>
                {hasAnyFilter ? (
                  <button
                    type="button"
                    className="tickets-empty-action"
                    onClick={resetAllFilters}
                  >
                    Clear filters
                  </button>
                ) : (
                  canCreateBooking && (
                    <Link
                      href="/dashboard/bookings/new"
                      className="tickets-empty-action"
                    >
                      + New booking
                    </Link>
                  )
                )}
              </div>
            ) : (
              <>
                <div className="tickets-table-scroll">
                  <table className="tickets-table">
                    <thead>
                      <tr>
                        <th scope="col">PNR</th>
                        <th scope="col">Customer</th>
                        <th scope="col">Tour package</th>
                        <th scope="col">Passengers</th>
                        <th scope="col" className="is-right">
                          Amount
                        </th>
                        <th scope="col" className="is-right">
                          Status
                        </th>
                        <th scope="col" className="is-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const customerName = primaryPassengerName(row);
                        const customerId = row.passengers[0]?.customerId;
                        const dueAmount = row.dueAmount ?? 0;
                        const hasCancelRequest =
                          row.cancellationRequest?.status === "PENDING";
                        const isCancelled = isCancelledBooking(row);

                        return (
                          <tr key={row.id}>
                            <td>
                              <Link
                                prefetch={false}
                                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                                className="tickets-pnr-link"
                              >
                                {row.pnr}
                              </Link>
                            </td>
                            <td className="tickets-cell-customer">
                              {customerId ? (
                                <Link
                                  prefetch={false}
                                  href={`/dashboard/customers/${encodeURIComponent(customerId)}`}
                                  className="tickets-customer-link"
                                >
                                  {customerName}
                                </Link>
                              ) : (
                                customerName
                              )}
                            </td>
                            <td className="tickets-cell-package">
                              <Link
                                prefetch={false}
                                href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}
                                className="tickets-package-link"
                              >
                                {packageLabel(row)} ·{" "}
                                {formatShortDate(row.trip.travelDate, locale)}
                              </Link>
                            </td>
                            <td className="tickets-cell-passengers">
                              {passengersSummary(row)}
                            </td>
                            <td className="tickets-cell-amount">
                              ₹{Number(row.totalAmount).toLocaleString(locale)}
                            </td>
                            <td className="tickets-cell-status">
                              {hasCancelRequest ? (
                                <span className="ticket-status is-cancel-req">
                                  Cancel request
                                </span>
                              ) : isCancelled ? (
                                <span className="ticket-status is-cancelled">
                                  Cancelled
                                </span>
                              ) : dueAmount > 0.01 ? (
                                <span className="ticket-status is-due">
                                  Due ₹
                                  {Math.round(dueAmount).toLocaleString(locale)}
                                </span>
                              ) : (
                                <span className="ticket-status is-confirmed">
                                  Confirmed
                                </span>
                              )}
                            </td>
                            <td className="tickets-cell-action">
                              <Link
                                prefetch={false}
                                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                                className="tickets-view-btn"
                                aria-label={`View ticket ${row.pnr}`}
                              >
                                View
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="tickets-mobile-list">
                  {rows.map((row) => {
                    const dueAmount = row.dueAmount ?? 0;
                    const hasCancelRequest =
                      row.cancellationRequest?.status === "PENDING";
                    const isCancelled = isCancelledBooking(row);
                    return (
                      <Link
                        key={row.id}
                        prefetch={false}
                        href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                        className="tickets-mobile-card"
                      >
                        <div className="tickets-mobile-top">
                          <span className="tickets-pnr-link">{row.pnr}</span>
                          {hasCancelRequest ? (
                            <span className="ticket-status is-cancel-req">
                              Cancel request
                            </span>
                          ) : isCancelled ? (
                            <span className="ticket-status is-cancelled">
                              Cancelled
                            </span>
                          ) : dueAmount > 0.01 ? (
                            <span className="ticket-status is-due">
                              Due ₹
                              {Math.round(dueAmount).toLocaleString(locale)}
                            </span>
                          ) : (
                            <span className="ticket-status is-confirmed">
                              Confirmed
                            </span>
                          )}
                        </div>
                        <div className="tickets-mobile-mid">
                          <strong>{primaryPassengerName(row)}</strong>
                          <span>
                            ₹{Number(row.totalAmount).toLocaleString(locale)}
                          </span>
                        </div>
                        <div className="tickets-mobile-foot">
                          <span>
                            {packageLabel(row)} ·{" "}
                            {formatShortDate(row.trip.travelDate, locale)}
                          </span>
                          <span>{passengersSummary(row)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {!loading && total > 0 && (
            <div className="tickets-pagination">
              <span className="tickets-pagination-summary">
                {rangeStart}–{rangeEnd} / {total}
              </span>
              <nav className="tickets-page-buttons" aria-label="Pagination">
                {pages > 5 && (
                  <button
                    type="button"
                    className="tickets-page-btn"
                    disabled={page <= 1}
                    aria-label="Previous page"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                )}
                {paginationItems.map((item, idx) =>
                  item === "dots" ? (
                    <span key={`dots-${idx}`} className="tickets-page-dots">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      className={`tickets-page-btn ${page === item ? "is-active" : ""}`}
                      aria-current={page === item ? "page" : undefined}
                      onClick={() => setPage(item)}
                    >
                      {item}
                    </button>
                  ),
                )}
                {pages > 5 && (
                  <button
                    type="button"
                    className="tickets-page-btn"
                    disabled={page >= pages}
                    aria-label="Next page"
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                )}
              </nav>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="tickets-toolbar">
            <div className="tickets-search-wrap">
              <Search
                size={16}
                className="tickets-search-icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="tickets-search-input"
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
                placeholder={t("Search drafts")}
                aria-label={t("Search drafts")}
              />
              {draftSearch && (
                <button
                  type="button"
                  className="tickets-search-clear"
                  aria-label="Clear draft search"
                  onClick={() => setDraftSearch("")}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              className={`tickets-filter-button ${draftFilterOpen || draftStepFilter ? "is-active" : ""}`}
              aria-expanded={draftFilterOpen}
              onClick={() => setDraftFilterOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
              <span>
                <Translate text="Filter" />
              </span>
              {draftStepFilter && (
                <span className="tickets-filter-dot" aria-hidden="true" />
              )}
            </button>

            <div className="tickets-download-wrap" ref={draftDownloadRef}>
              <button
                type="button"
                className="tickets-download-button"
                aria-expanded={draftDownloadOpen}
                onClick={() => setDraftDownloadOpen((open) => !open)}
              >
                <Download size={15} aria-hidden="true" />
                <span>
                  <Translate text="Download" />
                </span>
              </button>
              {draftDownloadOpen && (
                <div className="tickets-download-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportDrafts("csv")}
                  >
                    CSV (.csv)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportDrafts("xlsx")}
                  >
                    Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportDrafts("pdf")}
                  >
                    PDF (.pdf)
                  </button>
                </div>
              )}
            </div>
          </div>

          {draftFilterOpen && (
            <div className="tickets-filter-drawer">
              <label>
                <span>Saved step</span>
                <select
                  value={draftStepFilter}
                  onChange={(e) => setDraftStepFilter(e.target.value)}
                >
                  <option value="">All steps</option>
                  <option value="0">Step 2: Places</option>
                  <option value="1">Step 3: Travellers</option>
                  <option value="2">Step 4: Fare</option>
                  <option value="3">Step 5: Payment</option>
                </select>
              </label>
              {draftStepFilter && (
                <button
                  type="button"
                  className="tickets-clear-filters"
                  onClick={() => setDraftStepFilter("")}
                >
                  Clear filter
                </button>
              )}
            </div>
          )}

          <div
            className="tickets-chip-row"
            role="group"
            aria-label="Draft date filter"
          >
            {(
              [
                ["", "All"],
                ["today", "Today"],
                ["week", "This week"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                className={`tickets-chip ${draftPeriod === value ? "is-active" : ""}`}
                onClick={() => setDraftPeriod(value)}
              >
                <Translate text={label} />
              </button>
            ))}
          </div>

          <div className="tickets-table-card">
            {draftsLoading ? (
              <div className="tickets-loading" role="status">
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                <span>Loading booking drafts…</span>
              </div>
            ) : filteredDrafts.length === 0 ? (
              <div className="tickets-empty">
                <Ticket size={24} aria-hidden="true" />
                <strong>No booking drafts found</strong>
                <p>
                  {drafts.length === 0
                    ? "Incomplete tour bookings saved in progress will appear here so you can finish them later."
                    : "Try clearing the search or date filter."}
                </p>
                {drafts.length === 0 && canCreateBooking && (
                  <Link
                    href="/dashboard/bookings/new"
                    className="tickets-empty-action"
                  >
                    + New booking
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="tickets-table-scroll">
                  <table className="tickets-table">
                    <thead>
                      <tr>
                        <th scope="col">Draft</th>
                        <th scope="col">Saved at</th>
                        <th scope="col">Last saved</th>
                        <th scope="col" className="is-right">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDrafts.map((draft) => {
                        const resumeHref = draft.isLocal
                          ? `/dashboard/bookings/new?tourId=${encodeURIComponent(draft.tripId)}&draft=${encodeURIComponent(draft.id)}`
                          : `/dashboard/bookings/new?tourId=${encodeURIComponent(draft.tripId)}`;
                        return (
                          <tr key={draft.id}>
                            <td className="tickets-cell-customer">
                              {draft.packageName} · {draft.customerLabel}
                            </td>
                            <td>{draft.stepLabel}</td>
                            <td className="tickets-cell-passengers">
                              {formatDraftRelativeTime(draft.updatedAt, locale)}
                            </td>
                            <td className="tickets-cell-action">
                              <div className="tickets-draft-actions">
                                <Link
                                  prefetch={false}
                                  href={resumeHref}
                                  className="tickets-draft-btn"
                                >
                                  Continue
                                </Link>
                                <button
                                  type="button"
                                  className="tickets-draft-btn"
                                  disabled={removingDraftId === draft.id}
                                  onClick={() => void handleRemoveDraft(draft)}
                                >
                                  {removingDraftId === draft.id
                                    ? "Removing…"
                                    : "Remove"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="tickets-mobile-list">
                  {filteredDrafts.map((draft) => {
                    const resumeHref = draft.isLocal
                      ? `/dashboard/bookings/new?tourId=${encodeURIComponent(draft.tripId)}&draft=${encodeURIComponent(draft.id)}`
                      : `/dashboard/bookings/new?tourId=${encodeURIComponent(draft.tripId)}`;
                    return (
                      <div key={draft.id} className="tickets-mobile-card">
                        <div className="tickets-mobile-top">
                          <strong>
                            {draft.packageName} · {draft.customerLabel}
                          </strong>
                        </div>
                        <div className="tickets-mobile-mid">
                          <span>{draft.stepLabel}</span>
                          <span>
                            {formatDraftRelativeTime(draft.updatedAt, locale)}
                          </span>
                        </div>
                        <div className="tickets-draft-actions">
                          <Link
                            prefetch={false}
                            href={resumeHref}
                            className="tickets-draft-btn"
                          >
                            Continue
                          </Link>
                          <button
                            type="button"
                            className="tickets-draft-btn"
                            disabled={removingDraftId === draft.id}
                            onClick={() => void handleRemoveDraft(draft)}
                          >
                            {removingDraftId === draft.id
                              ? "Removing…"
                              : "Remove"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="tickets-draft-info" role="note">
            <Info size={16} aria-hidden="true" />
            <span>
              Draft details stay saved. The 10-minute seat hold expires when its
              timer runs out.
            </span>
          </div>
        </>
      )}

      {shareBooking && (
        <BookingShareModal
          booking={shareBooking}
          onClose={() => setShareBooking(null)}
        />
      )}
    </section>
  );
}
