"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LoaderCircle,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { UnifiedDeleteModal } from "../../ui/UnifiedDeleteModal";
import { WhatsAppIcon } from "../../ui/WhatsAppIcon";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { CustomSelect } from "../../ui/CustomSelect";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { TableSkeleton } from "../../ui/Skeleton";
import { TableExportModal } from "../../ui/TableExportModal";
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
  getBookings,
  restoreBooking,
  type BookingRecord,
} from "../auth/services/api-client";
import {
  cancelBookingFinance,
  deleteBooking,
} from "../auth/services/api-client";
import {
  RecordVisibilitySelect,
  type RecordVisibility,
} from "../../ui/RecordVisibilitySelect";
import { DraftsTable } from "../../ui/DraftsTable";
import {
  deleteLocalBookingDraft,
  loadLocalBookingDrafts,
  type SavedBookingDraft,
} from "./booking-drafts";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { BookingShareModal } from "./BookingShareModal";

type PeriodFilter = "" | "today" | "yesterday" | "week" | "month";
type TicketSortKey =
  | "pnr"
  | "customer"
  | "package"
  | "passengers"
  | "amount"
  | "branch"
  | "status";
type SortDir = "asc" | "desc";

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

const PAYMENT_MODE_LABELS: Record<string, string> = {
  CASH: "Cash",
  UPI: "UPI",
  BANK_TRANSFER: "Bank",
  CARD: "Card",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

function paymentMethodsLabel(payments?: BookingRecord["payments"]): string {
  return Array.from(
    new Set(
      (payments ?? [])
        .map((p) => {
          const code = p.method?.toUpperCase() ?? "";
          return code
            ? (PAYMENT_MODE_LABELS[code] ?? code.replaceAll("_", " "))
            : "";
        })
        .filter(Boolean),
    ),
  ).join(", ");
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
  const [pnr, setPnr] = useState(initialSearch);
  const [tripCode, setTripCode] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>("");
  const [status, setStatus] = useState(initialStatus);
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [bookingDrafts, setBookingDrafts] = useState<SavedBookingDraft[]>([]);
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedDownloadOpen, setSelectedDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [totalAllCount, setTotalAllCount] = useState(0);
  const [packageOptions, setPackageOptions] = useState<
    { id: string; tripCode: string; name: string }[]
  >([]);
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, BookingRecord>>(
    {},
  );
  const [sortKey, setSortKey] = useState<TicketSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bulkCancelling, setBulkCancelling] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [shareBooking, setShareBooking] = useState<BookingRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookingRecord | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [today, setToday] = useState(initialTodayInIndia);

  const pageSize = compact ? 5 : Math.min(preferredPageSize || 10, 10);
  const canCreateBooking =
    user?.role === "ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("booking:create"));

  async function confirmDeleteSingleBooking() {
    if (!deleteTarget || deletingSingle) return;
    setDeletingSingle(true);
    setError("");
    try {
      await deleteBooking(deleteTarget.id);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete booking",
      );
      setDeleteTarget(null);
    } finally {
      setDeletingSingle(false);
    }
  }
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
        "receipt",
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
    setBookingDrafts(loadLocalBookingDrafts());
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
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
        visibility,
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
    visibility,
  ]);

  async function cancelSelected(
    selectedRows: BookingRecord[],
    clearSelection: () => void,
  ) {
    const confirmedRows = selectedRows.filter(
      (row) => row.status === "CONFIRMED",
    );
    if (!confirmedRows.length || bulkCancelling) {
      if (selectedRows.length && !confirmedRows.length) {
        setError("Selected bookings are already cancelled.");
      }
      return;
    }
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

  async function deleteSelected(
    selectedRows: BookingRecord[],
    clearSelection: () => void,
  ) {
    if (!selectedRows.length || bulkDeleting) return;
    const accepted = await confirm({
      title: `Delete ${selectedRows.length} selected booking${selectedRows.length === 1 ? "" : "s"}?`,
      description: `This permanently deletes ${selectedRows.map((row) => row.pnr).join(", ")} and its linked records. This action cannot be undone.`,
      confirmLabel: "Delete permanently",
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      for (const row of selectedRows) {
        await deleteBooking(row.id);
      }
      clearSelection();
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Some selected bookings could not be deleted. Refresh the list and review them.",
      );
      await load();
    } finally {
      setBulkDeleting(false);
    }
  }

  async function exportBookingList(
    title: string,
    exportData: BookingRecord[],
    format: ExportFormat,
  ) {
    await downloadTable(
      title,
      [
        { header: "PNR", values: exportData.map((item) => item.pnr) },
        {
          header: "Customer",
          values: exportData.map((item) => primaryPassengerName(item)),
        },
        {
          header: "Tour package",
          values: exportData.map(
            (item) =>
              `${packageLabel(item)} · ${formatShortDate(item.trip.travelDate, locale)}`,
          ),
        },
        {
          header: "Passengers",
          values: exportData.map((item) => passengersSummary(item)),
        },
        {
          header: "Amount",
          values: exportData.map(
            (item) =>
              `${item.currency} ${formatDecimal(Number(item.totalAmount))}`,
          ),
        },
        {
          header: "Payment mode",
          values: exportData.map(
            (item) => paymentMethodsLabel(item.payments) || "—",
          ),
        },
        {
          header: "Status",
          values: exportData.map((item) => {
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
  }

  async function handleExportSelected(format: ExportFormat) {
    setSelectedDownloadOpen(false);
    const chosen = selectedIds
      .map((id) => selectedMap[id] ?? rows.find((row) => row.id === id))
      .filter((item): item is BookingRecord => Boolean(item));
    if (!chosen.length || exporting) return;
    setExporting(true);
    try {
      await exportBookingList("Bookings-Selected", chosen, format);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to export selected bookings"),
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
    if (!downloadMenuOpen && !selectedDownloadOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        selectedDownloadRef.current &&
        !selectedDownloadRef.current.contains(event.target as Node)
      ) {
        setSelectedDownloadOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDownloadMenuOpen(false);
        setSelectedDownloadOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [downloadMenuOpen, selectedDownloadOpen]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const factor = sortDir === "asc" ? 1 : -1;
    const statusLabel = (row: BookingRecord) => {
      if (row.cancellationRequest?.status === "PENDING")
        return "Cancel request";
      if (row.status === "CANCELLED" || row.trip.status === "CANCELLED")
        return "Cancelled";
      if ((row.dueAmount ?? 0) > 0.01) return "Payment due";
      return "Confirmed";
    };
    return [...rows].sort((left, right) => {
      let cmp = 0;
      if (sortKey === "pnr") {
        cmp = left.pnr.localeCompare(right.pnr, undefined, {
          numeric: true,
          sensitivity: "base",
        });
      } else if (sortKey === "customer") {
        cmp = primaryPassengerName(left).localeCompare(
          primaryPassengerName(right),
          undefined,
          { sensitivity: "base" },
        );
      } else if (sortKey === "package") {
        cmp = packageLabel(left).localeCompare(packageLabel(right), undefined, {
          sensitivity: "base",
        });
      } else if (sortKey === "passengers") {
        cmp = left.passengers.length - right.passengers.length;
      } else if (sortKey === "amount") {
        cmp = Number(left.totalAmount) - Number(right.totalAmount);
      } else if (sortKey === "branch") {
        const branchA =
          (left.branchNames ?? []).filter(Boolean).join(" ") || left.branchId;
        const branchB =
          (right.branchNames ?? []).filter(Boolean).join(" ") || right.branchId;
        cmp =
          branchA.localeCompare(branchB, undefined, { sensitivity: "base" }) ||
          (left.addedBy ?? "").localeCompare(right.addedBy ?? "", undefined, {
            sensitivity: "base",
          });
      } else if (sortKey === "status") {
        cmp = statusLabel(left).localeCompare(statusLabel(right), undefined, {
          sensitivity: "base",
        });
      }
      return cmp * factor;
    });
  }, [rows, sortKey, sortDir]);

  const allPageSelected =
    sortedRows.length > 0 &&
    sortedRows.every((row) => selectedIds.includes(row.id));
  const somePageSelected =
    sortedRows.some((row) => selectedIds.includes(row.id)) && !allPageSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = somePageSelected;
    }
  }, [somePageSelected]);

  function toggleSort(nextKey: TicketSortKey) {
    if (sortKey === nextKey) {
      setSortDir((curr) => (curr === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(nextKey);
      setSortDir("asc");
    }
  }

  function renderSortIcon(key: TicketSortKey) {
    if (sortKey !== key) return <ArrowUpDown size={13} aria-hidden="true" />;
    return sortDir === "asc" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  }

  function toggleRowSelection(row: BookingRecord) {
    setSelectedIds((prev) =>
      prev.includes(row.id)
        ? prev.filter((item) => item !== row.id)
        : [...prev, row.id],
    );
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[row.id]) delete next[row.id];
      else next[row.id] = row;
      return next;
    });
  }

  function toggleAllPage() {
    if (allPageSelected) {
      const pageSet = new Set(sortedRows.map((row) => row.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
      setSelectedMap((prev) => {
        const next = { ...prev };
        sortedRows.forEach((row) => delete next[row.id]);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const merged = new Set(prev);
        sortedRows.forEach((row) => merged.add(row.id));
        return [...merged];
      });
      setSelectedMap((prev) => {
        const next = { ...prev };
        sortedRows.forEach((row) => {
          next[row.id] = row;
        });
        return next;
      });
    }
  }

  function clearSelection() {
    setSelectedIds([]);
    setSelectedMap({});
    setSelectedDownloadOpen(false);
  }

  const selectedRecords = selectedIds
    .map((id) => selectedMap[id] ?? rows.find((row) => row.id === id))
    .filter((item): item is BookingRecord => Boolean(item));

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
              header: "Tour · route · date",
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
                    href={`/dashboard/tours/${encodeURIComponent(row.trip.id)}`}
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
            Today {todayCount.toLocaleString(locale)} · Total{" "}
            {totalAllCount.toLocaleString(locale)}
          </p>
        </div>
      </header>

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

        {canCreateBooking && (
          <Link
            prefetch={false}
            href="/dashboard/bookings/new"
            className="tickets-new-button"
          >
            <Plus size={16} aria-hidden="true" />
            <span>
              <Translate text="Add booking" />
            </span>
          </Link>
        )}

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
          <TableExportModal
            open={downloadMenuOpen}
            title="Booking history"
            fileName={todayInIndia()}
            rows={sortedRows}
            totalRecords={total}
            selectedRows={sortedRows.filter((item) =>
              selectedIds.includes(item.id),
            )}
            fetchAllRows={() =>
              fetchAllPages((nextPage) =>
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
              )
            }
            columns={[
              { id: "pnr", label: "PNR", value: (item) => item.pnr },
              {
                id: "customer",
                label: "Customer",
                value: (item) => primaryPassengerName(item),
              },
              {
                id: "package",
                label: "Tour package",
                value: (item) =>
                  `${packageLabel(item)} · ${formatShortDate(item.trip.travelDate, locale)}`,
              },
              {
                id: "passengers",
                label: "Passengers",
                value: (item) => passengersSummary(item),
              },
              {
                id: "amount",
                label: "Amount",
                value: (item) =>
                  `${item.currency} ${formatDecimal(Number(item.totalAmount))}`,
              },
              {
                id: "paymentMode",
                label: "Payment mode",
                value: (item) => paymentMethodsLabel(item.payments) || "—",
              },
              {
                id: "status",
                label: "Status",
                value: (item) => {
                  if (item.cancellationRequest?.status === "PENDING")
                    return "Cancel request";
                  if (isCancelledBooking(item)) return "Cancelled";
                  if ((item.dueAmount ?? 0) > 0.01)
                    return `Due ${item.currency} ${Math.round(item.dueAmount ?? 0)}`;
                  return "Confirmed";
                },
              },
            ]}
            onClose={() => setDownloadMenuOpen(false)}
          />
        </div>
      </div>

      <div className="tickets-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="tickets-dropdown"
          value={visibility}
          draftCount={bookingDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label="Filter by date"
          className="tickets-dropdown"
          value={period}
          onChange={(event) => {
            setPeriod(event.target.value as PeriodFilter);
            setPage(1);
          }}
        >
          <option value="">All dates</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="week">This week</option>
          <option value="month">This month</option>
        </CustomSelect>

        <CustomSelect
          aria-label="Filter by status"
          className="tickets-dropdown"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PAYMENT_DUE">Payment due</option>
          <option value="CANCELLATION_REQUEST">Cancel request</option>
          <option value="CANCELLED">Cancelled</option>
        </CustomSelect>

        <CustomSelect
          aria-label="Filter by tour package"
          className="tickets-dropdown"
          value={selectedTripId}
          onChange={(event) => {
            setSelectedTripId(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All packages</option>
          {packageOptions.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {pkg.name}
            </option>
          ))}
        </CustomSelect>

        <button
          type="button"
          className={`tickets-more-button ${filterDrawerOpen || hasAdvancedFilter ? "is-active" : ""}`}
          aria-expanded={filterDrawerOpen}
          onClick={() => setFilterDrawerOpen((open) => !open)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>More</span>
          {hasAdvancedFilter && (
            <span className="tickets-filter-dot" aria-hidden="true" />
          )}
        </button>
      </div>

      {filterDrawerOpen && (
        <div className="tickets-advanced-filters">
          <label>
            <span>Branch</span>
            <CustomSelect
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
            </CustomSelect>
          </label>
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
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>Tour code</span>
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

      <div
        className="tickets-selection-bar"
        role="region"
        aria-label="Bulk selection actions"
      >
        <span
          className={`tickets-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} selected
        </span>

        <div className="tickets-bulk-actions">
          <div className="tickets-bulk-wrap" ref={selectedDownloadRef}>
            <button
              type="button"
              className="tickets-bulk-btn"
              disabled={selectedIds.length === 0 || exporting}
              aria-expanded={selectedDownloadOpen}
              onClick={() => setSelectedDownloadOpen((open) => !open)}
            >
              <Download size={14} aria-hidden="true" />
              <span>Download selected</span>
            </button>
            {selectedDownloadOpen && selectedIds.length > 0 && (
              <div className="tickets-download-menu" role="menu">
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

          <button
            type="button"
            className="tickets-bulk-btn is-danger"
            disabled={selectedIds.length === 0 || bulkDeleting}
            onClick={() => void deleteSelected(selectedRecords, clearSelection)}
          >
            {bulkDeleting ? (
              <LoaderCircle size={14} className="spin" aria-hidden="true" />
            ) : (
              <Trash2 size={14} aria-hidden="true" />
            )}
            <span>{bulkDeleting ? "Deleting…" : "Delete"}</span>
          </button>

          <button
            type="button"
            className="tickets-bulk-btn"
            disabled={selectedIds.length === 0}
            onClick={clearSelection}
          >
            Clear selection
          </button>
        </div>
      </div>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      <div className="tickets-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={bookingDrafts.map((draft) => ({
              id: draft.id,
              title: draft.customerLabel,
              subtitle: `${draft.packageName} · ${formatShortDate(draft.travelDate, locale)} (${draft.stepLabel})`,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/bookings/new?draft=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Customer", secondary: "Tour package" }}
            emptyTitle="No booking drafts"
            emptyDescription="Unfinished bookings you leave before confirming will appear here."
            emptyIcon={<Ticket size={24} aria-hidden="true" />}
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteLocalBookingDraft(id);
              setBookingDrafts(loadLocalBookingDrafts());
            }}
          />
        ) : loading ? (
          <TableSkeleton columns={6} rows={6} />
        ) : sortedRows.length === 0 ? (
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
                  + Add booking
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
                    <th scope="col" className="tickets-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="tickets-checkbox"
                        checked={allPageSelected}
                        onChange={toggleAllPage}
                        aria-label="Select all bookings on this page"
                      />
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "pnr" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("pnr")}
                      >
                        <span>PNR</span>
                        {renderSortIcon("pnr")}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "customer" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("customer")}
                      >
                        <span>Customer</span>
                        {renderSortIcon("customer")}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "package" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("package")}
                      >
                        <span>Tour package</span>
                        {renderSortIcon("package")}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "passengers" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("passengers")}
                      >
                        <span>Passengers</span>
                        {renderSortIcon("passengers")}
                      </button>
                    </th>
                    <th scope="col" className="is-right">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "amount" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("amount")}
                      >
                        <span>Amount</span>
                        {renderSortIcon("amount")}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>Branch · Added by</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th scope="col" className="is-right">
                      <button
                        type="button"
                        className={`tickets-sort-btn ${sortKey === "status" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("status")}
                      >
                        <span>Status</span>
                        {renderSortIcon("status")}
                      </button>
                    </th>
                    <th scope="col" style={{ textAlign: "center" }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => {
                    const customerName = primaryPassengerName(row);
                    const customerId = row.passengers[0]?.customerId;
                    const dueAmount = row.dueAmount ?? 0;
                    const hasCancelRequest =
                      row.cancellationRequest?.status === "PENDING";
                    const isCancelled = isCancelledBooking(row);
                    const isChecked = selectedIds.includes(row.id);

                    return (
                      <tr key={row.id}>
                        <td className="tickets-checkbox-col">
                          <input
                            type="checkbox"
                            className="tickets-checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(row)}
                            aria-label={`Select booking ${row.pnr}`}
                          />
                        </td>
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
                            href={`/dashboard/tours/${encodeURIComponent(row.trip.id)}`}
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
                          <div>
                            ₹{Number(row.totalAmount).toLocaleString(locale)}
                          </div>
                          {paymentMethodsLabel(row.payments) && (
                            <div className="tickets-cell-paymode">
                              {paymentMethodsLabel(row.payments)}
                            </div>
                          )}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={row.branchNames}
                            branchName={row.branchId}
                            addedBy={row.addedBy}
                          />
                        </td>
                        <td className="tickets-cell-status">
                          {row.deletedAt ? (
                            <span className="ticket-status is-cancelled">
                              Deleted
                            </span>
                          ) : hasCancelRequest ? (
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
                          {row.deletedAt ? (
                            <div className="tickets-icon-actions">
                              <Link
                                prefetch={false}
                                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                                className="tickets-icon-btn"
                                aria-label={`View ticket ${row.pnr}`}
                                title="View"
                              >
                                <Eye size={15} aria-hidden="true" />
                              </Link>
                              <RestoreRecordButton
                                onRestore={async () => {
                                  await restoreBooking(row.id);
                                  await load();
                                }}
                              />
                            </div>
                          ) : (
                            <div className="tickets-icon-actions">
                              <Link
                                prefetch={false}
                                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                                className="tickets-icon-btn"
                                aria-label={`View ticket ${row.pnr}`}
                                title="View"
                              >
                                <Eye size={15} aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                className="tickets-icon-btn is-whatsapp"
                                aria-label={`Share ticket ${row.pnr}`}
                                title="Share on WhatsApp"
                                onClick={() => setShareBooking(row)}
                              >
                                <WhatsAppIcon size={15} />
                              </button>
                              <button
                                type="button"
                                className="tickets-icon-btn is-danger"
                                aria-label={`Delete ticket ${row.pnr}`}
                                title="Delete"
                                onClick={() => setDeleteTarget(row)}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="tickets-mobile-list">
              {sortedRows.map((row) => {
                const dueAmount = row.dueAmount ?? 0;
                const hasCancelRequest =
                  row.cancellationRequest?.status === "PENDING";
                const isCancelled = isCancelledBooking(row);
                const isChecked = selectedIds.includes(row.id);
                return (
                  <div key={row.id} className="tickets-mobile-card-row">
                    <input
                      type="checkbox"
                      className="tickets-checkbox"
                      checked={isChecked}
                      onChange={() => toggleRowSelection(row)}
                      aria-label={`Select booking ${row.pnr}`}
                    />
                    <Link
                      prefetch={false}
                      href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                      className="tickets-mobile-card-body"
                    >
                      <div className="tickets-mobile-top">
                        <span className="tickets-pnr-link">{row.pnr}</span>
                      </div>
                      <div className="tickets-mobile-kv">
                        <span>Customer</span>
                        <strong>{primaryPassengerName(row)}</strong>
                      </div>
                      <div className="tickets-mobile-kv">
                        <span>Tour package</span>
                        <strong>
                          {packageLabel(row)} ·{" "}
                          {formatShortDate(row.trip.travelDate, locale)}
                        </strong>
                      </div>
                      <div className="tickets-mobile-kv">
                        <span>Passengers</span>
                        <strong>{passengersSummary(row)}</strong>
                      </div>
                      <div className="tickets-mobile-kv">
                        <span>Amount</span>
                        <strong>
                          ₹{Number(row.totalAmount).toLocaleString(locale)}
                          {paymentMethodsLabel(row.payments)
                            ? ` · ${paymentMethodsLabel(row.payments)}`
                            : ""}
                        </strong>
                      </div>
                      <div className="tickets-mobile-kv">
                        <span>Status</span>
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
                            Due ₹{Math.round(dueAmount).toLocaleString(locale)}
                          </span>
                        ) : (
                          <span className="ticket-status is-confirmed">
                            Confirmed
                          </span>
                        )}
                      </div>
                    </Link>
                  </div>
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

      {shareBooking && (
        <BookingShareModal
          booking={shareBooking}
          onClose={() => setShareBooking(null)}
        />
      )}

      <UnifiedDeleteModal
        open={Boolean(deleteTarget)}
        title="Delete booking?"
        name={deleteTarget ? `PNR ${deleteTarget.pnr}` : ""}
        kind="booking"
        message="This booking will be moved to deleted records and can be restored later."
        confirmLabel="Delete"
        busy={deletingSingle}
        onConfirm={() => void confirmDeleteSingleBooking()}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}
