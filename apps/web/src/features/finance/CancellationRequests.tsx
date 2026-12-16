"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LoaderCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getCancellationActivity,
  getCancellationQuote,
  getCancellationRequests,
  recordBookingRefund,
  reviewCancellationRequest,
  type CancellationQuote,
  type FinanceFilters,
  type FinanceMethod,
} from "../auth/services/api-client";
import {
  CancellationChargePicker,
  type CancellationCharge,
} from "./CancellationChargePicker";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import {
  CancellationDetailModal,
  type CancellationDetail,
} from "./CancellationDetailModal";
import {
  formatInr,
  formatShortDate,
  nextSortState,
  todayIso,
  type SortDirection,
} from "./finance-format";
import { FinanceSelectionBar, FinanceSortButton } from "./FinanceTableControls";

type CancellationRequestRow = Awaited<
  ReturnType<typeof getCancellationRequests>
>[number];
type CancellationActivityRow = Awaited<
  ReturnType<typeof getCancellationActivity>
>[number];

type UnifiedRefundRow = {
  key: string;
  bookingId: string;
  requestId: string | null;
  pnr: string;
  customerName: string;
  packageName: string;
  branchName: string;
  addedBy?: string | null;
  refundAmount: number | null;
  statusKey: "PENDING" | "APPROVED" | "REJECTED";
  statusLabel: string;
  statusTone: "is-pending" | "is-done" | "is-muted";
  date: string;
  request?: CancellationRequestRow;
  activity?: CancellationActivityRow;
  refundableRemaining: number;
};

type StatusChip = "ALL" | "PENDING" | "APPROVED" | "REJECTED";
type DateChip = "" | "week" | "month";
type CancellationSortKey =
  "pnr" | "customer" | "package" | "refund" | "branch" | "status";

export function CancellationRequests({
  filters = {},
  branches = [],
  onUpdated,
}: {
  filters?: FinanceFilters;
  branches?: { id: string; name: string }[];
  onUpdated?: () => void;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const pageSize = useTablePageSize();

  const [requests, setRequests] = useState<CancellationRequestRow[]>([]);
  const [activity, setActivity] = useState<CancellationActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [statusChip, setStatusChip] = useState<StatusChip>("ALL");
  const [dateChip, setDateChip] = useState<DateChip>("");
  const [branchFilter, setBranchFilter] = useState("");
  const [packageFilter, setPackageFilter] = useState("");
  const [refundFilter, setRefundFilter] = useState<
    "" | "with_refund" | "no_refund"
  >("");
  const [addedByFilter, setAddedByFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [sortKey, setSortKey] = useState<CancellationSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [selectedMap, setSelectedMap] = useState<
    Record<string, UnifiedRefundRow>
  >({});
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [downloadOpen, setDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadRef = useRef<HTMLDivElement>(null);

  const [detail, setDetail] = useState<CancellationDetail | null>(null);
  const [reviewRow, setReviewRow] = useState<UnifiedRefundRow | null>(null);
  const [quote, setQuote] = useState<CancellationQuote | null>(null);
  const [charge, setCharge] = useState<CancellationCharge>({ mode: "NONE" });
  const [reviewNote, setReviewNote] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");

  const [refundRow, setRefundRow] = useState<UnifiedRefundRow | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState<FinanceMethod>("UPI");
  const [refundReference, setRefundReference] = useState("");
  const [savingRefund, setSavingRefund] = useState(false);
  const [refundError, setRefundError] = useState("");

  const canReview =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("finance:cancel"));
  const canRefund =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("finance:refund"));
  const canCharge = ["BRANCH_ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(
    user?.role ?? "",
  );

  const filterKey = JSON.stringify(filters);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reqRows, actRows] = await Promise.all([
        getCancellationRequests("ALL"),
        getCancellationActivity(filters),
      ]);
      setRequests(reqRows);
      setActivity(actRows);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load cancellations and refunds",
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!downloadOpen) return;
    const onDown = (event: MouseEvent) => {
      if (
        downloadRef.current &&
        !downloadRef.current.contains(event.target as Node)
      ) {
        setDownloadOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDownloadOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [downloadOpen]);

  useEffect(() => {
    if (!reviewRow?.request) return;
    let active = true;
    void getCancellationQuote(reviewRow.bookingId, charge)
      .then((res) => {
        if (active) {
          setQuote(res);
          setReviewError("");
        }
      })
      .catch((cause) => {
        if (active) {
          setQuote(null);
          setReviewError(
            cause instanceof Error
              ? cause.message
              : "Unable to load cancellation quote",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [reviewRow, charge]);

  const rows: UnifiedRefundRow[] = useMemo(() => {
    const refundedByBooking = new Map<string, number>();
    for (const act of activity) {
      if (act.type === "REFUND") {
        refundedByBooking.set(
          act.bookingId,
          (refundedByBooking.get(act.bookingId) ?? 0) + Number(act.amount ?? 0),
        );
      }
    }

    const seenBookingIds = new Set<string>();
    const list: UnifiedRefundRow[] = [];

    for (const reqRow of requests) {
      seenBookingIds.add(reqRow.booking.id);
      const firstPax = reqRow.booking.passengers[0];
      const customerName = firstPax
        ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
        : reqRow.booking.pnr;
      const packageName =
        reqRow.booking.trip.route.name?.trim() ||
        `${reqRow.booking.trip.route.source} → ${reqRow.booking.trip.route.destination}`;
      const refundedTotal =
        reqRow.refundedAmount ?? refundedByBooking.get(reqRow.booking.id) ?? 0;
      const eligible = Number(
        reqRow.booking.cancellation?.eligibleRefund ?? reqRow.paidAmount ?? 0,
      );
      const remaining = Math.max(
        0,
        Math.round((eligible - refundedTotal) * 100) / 100,
      );

      let statusKey: "PENDING" | "APPROVED" | "REJECTED" = "PENDING";
      let statusLabel = "Pending";
      let statusTone: "is-pending" | "is-done" | "is-muted" = "is-pending";
      let refundAmount: number | null = eligible;

      if (reqRow.status === "REJECTED") {
        statusKey = "REJECTED";
        statusLabel = "Rejected";
        statusTone = "is-muted";
        refundAmount = null;
      } else if (
        reqRow.status === "APPROVED" ||
        reqRow.booking.status === "CANCELLED"
      ) {
        statusKey = "APPROVED";
        if (refundedTotal > 0.01 && remaining <= 0.01) {
          statusLabel = "Refunded";
          statusTone = "is-done";
          refundAmount = refundedTotal;
        } else if (eligible > 0.01) {
          statusLabel = "Approved";
          statusTone = "is-pending";
          refundAmount = remaining;
        } else {
          statusLabel = "Approved";
          statusTone = "is-done";
          refundAmount = 0;
        }
      }

      list.push({
        key: `req-${reqRow.id}`,
        bookingId: reqRow.booking.id,
        requestId: reqRow.id,
        pnr: reqRow.booking.pnr,
        customerName,
        packageName,
        branchName: reqRow.branchName,
        addedBy: reqRow.requestedByName ?? reqRow.bookedByName,
        refundAmount,
        statusKey,
        statusLabel,
        statusTone,
        date: reqRow.createdAt,
        request: reqRow,
        refundableRemaining: statusKey === "APPROVED" ? remaining : 0,
      });
    }

    for (const act of activity) {
      if (seenBookingIds.has(act.bookingId)) continue;
      seenBookingIds.add(act.bookingId);
      const firstPax = act.passengers[0];
      const customerName = firstPax
        ? `${firstPax.firstName} ${firstPax.lastName}`.trim()
        : act.pnr;
      const packageName =
        act.trip.route.name?.trim() ||
        `${act.trip.route.source} → ${act.trip.route.destination}`;
      const refundedTotal = refundedByBooking.get(act.bookingId) ?? 0;
      const eligible = Number(
        act.cancellation?.eligibleRefund ?? act.eligibleRefund ?? refundedTotal,
      );
      const remaining = Math.max(
        0,
        Math.round((eligible - refundedTotal) * 100) / 100,
      );
      list.push({
        key: `act-${act.id}`,
        bookingId: act.bookingId,
        requestId: null,
        pnr: act.pnr,
        customerName,
        packageName,
        branchName: act.branchName,
        addedBy: act.recordedByName ?? act.requestedByName ?? act.bookedByName,
        refundAmount: refundedTotal > 0 ? refundedTotal : eligible,
        statusKey: "APPROVED",
        statusLabel:
          refundedTotal > 0.01 && remaining <= 0.01 ? "Refunded" : "Approved",
        statusTone:
          refundedTotal > 0.01 && remaining <= 0.01 ? "is-done" : "is-pending",
        date: act.date,
        activity: act,
        refundableRemaining: remaining,
      });
    }

    return list.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [activity, requests]);

  const packageOptions = useMemo(
    () =>
      Array.from(
        new Set(rows.map((r) => r.packageName).filter(Boolean)),
      ).sort(),
    [rows],
  );
  const addedByOptions = useMemo(
    () =>
      Array.from(
        new Set(
          rows.map((r) => r.addedBy).filter((v): v is string => Boolean(v)),
        ),
      ).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoffIso =
      dateChip === "week"
        ? todayIso(-7)
        : dateChip === "month"
          ? todayIso(-30)
          : "";

    const matched = rows.filter((row) => {
      if (statusChip !== "ALL" && row.statusKey !== statusChip) return false;
      if (branchFilter && row.branchName !== branchFilter) return false;
      if (packageFilter && row.packageName !== packageFilter) return false;
      if (addedByFilter && row.addedBy !== addedByFilter) return false;
      if (refundFilter === "with_refund" && (row.refundAmount ?? 0) <= 0)
        return false;
      if (refundFilter === "no_refund" && (row.refundAmount ?? 0) > 0)
        return false;
      if (cutoffIso && row.date.slice(0, 10) < cutoffIso) return false;
      if (q) {
        const hay =
          `${row.pnr} ${row.customerName} ${row.packageName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!sortKey) return matched;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...matched].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "pnr":
          cmp = a.pnr.localeCompare(b.pnr);
          break;
        case "customer":
          cmp = a.customerName.localeCompare(b.customerName);
          break;
        case "package":
          cmp = a.packageName.localeCompare(b.packageName);
          break;
        case "refund":
          cmp = (a.refundAmount ?? -1) - (b.refundAmount ?? -1);
          break;
        case "branch":
          cmp =
            (a.branchName ?? "").localeCompare(b.branchName ?? "") ||
            (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
          break;
        case "status":
          cmp = a.statusLabel.localeCompare(b.statusLabel);
          break;
      }
      return cmp * factor;
    });
  }, [
    rows,
    search,
    statusChip,
    branchFilter,
    packageFilter,
    refundFilter,
    addedByFilter,
    dateChip,
    sortKey,
    sortDir,
  ]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const selectedIds = useMemo(() => Object.keys(selectedMap), [selectedMap]);
  const visibleKeys = useMemo(() => pagedRows.map((r) => r.key), [pagedRows]);
  const allPageSelected =
    visibleKeys.length > 0 &&
    visibleKeys.every((key) => Boolean(selectedMap[key]));
  const somePageSelected = visibleKeys.some((key) => Boolean(selectedMap[key]));

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = !allPageSelected && somePageSelected;
    }
  }, [allPageSelected, somePageSelected]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5)
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    const items: (number | "dots")[] = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) items.push("dots");
    for (let p = start; p <= end; p++) items.push(p);
    if (end < totalPages - 1) items.push("dots");
    items.push(totalPages);
    return items;
  }, [safePage, totalPages]);

  const branchOptions = useMemo(() => {
    const names = new Set<string>(branches.map((b) => b.name));
    for (const r of rows) if (r.branchName) names.add(r.branchName);
    return Array.from(names).sort();
  }, [branches, rows]);

  function toggleRowSelection(row: UnifiedRefundRow) {
    setSelectedMap((curr) => {
      if (curr[row.key]) {
        const next = { ...curr };
        delete next[row.key];
        return next;
      }
      return { ...curr, [row.key]: row };
    });
  }

  function toggleAllPage() {
    setSelectedMap((curr) => {
      const next = { ...curr };
      if (allPageSelected) {
        for (const k of visibleKeys) delete next[k];
      } else {
        for (const row of pagedRows) next[row.key] = row;
      }
      return next;
    });
  }

  async function exportList(
    filename: string,
    list: UnifiedRefundRow[],
    format: ExportFormat,
  ) {
    await downloadTable(
      filename,
      [
        { header: "PNR", values: list.map((r) => r.pnr) },
        { header: "Customer", values: list.map((r) => r.customerName) },
        { header: "Tour package", values: list.map((r) => r.packageName) },
        {
          header: "Refund",
          values: list.map((r) =>
            r.refundAmount == null ? "—" : String(r.refundAmount),
          ),
        },
        { header: "Status", values: list.map((r) => r.statusLabel) },
        {
          header: "Date",
          values: list.map((r) => formatShortDate(r.date, locale)),
        },
      ],
      format,
      todayIso(),
    );
  }

  async function handleExport(format: ExportFormat) {
    setDownloadOpen(false);
    setExporting(true);
    try {
      await exportList("Cancellations-Refunds", filtered, format);
    } finally {
      setExporting(false);
    }
  }

  async function handleExportSelected(format: ExportFormat) {
    const list = Object.values(selectedMap);
    if (list.length === 0) return;
    setExporting(true);
    try {
      await exportList("Cancellations-Refunds-Selected", list, format);
    } finally {
      setExporting(false);
    }
  }

  function openReviewModal(row: UnifiedRefundRow) {
    setReviewRow(row);
    setCharge({ mode: "NONE" });
    setReviewNote("");
    setQuote(null);
    setReviewError("");
  }

  async function submitReview(approve: boolean) {
    if (!reviewRow?.requestId || savingReview) return;
    setSavingReview(true);
    setReviewError("");
    try {
      await reviewCancellationRequest(
        reviewRow.requestId,
        approve,
        reviewNote.trim(),
        charge,
      );
      setNotice(
        approve
          ? `Approved cancellation for ${reviewRow.pnr}.`
          : `Rejected cancellation request for ${reviewRow.pnr}.`,
      );
      setReviewRow(null);
      await refresh();
      onUpdated?.();
    } catch (cause) {
      setReviewError(
        cause instanceof Error ? cause.message : "Unable to review request",
      );
    } finally {
      setSavingReview(false);
    }
  }

  function openRefundModal(row: UnifiedRefundRow) {
    setRefundRow(row);
    setRefundAmount(
      row.refundableRemaining > 0 ? String(row.refundableRemaining) : "",
    );
    setRefundMethod("UPI");
    setRefundReference("");
    setRefundError("");
  }

  async function submitRefund(event: React.FormEvent) {
    event.preventDefault();
    if (!refundRow || savingRefund) return;
    const numericAmount = Number(refundAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setRefundError("Enter a refund amount greater than 0.");
      return;
    }
    if (numericAmount > refundRow.refundableRemaining + 0.01) {
      setRefundError(
        `Amount cannot exceed ${formatInr(refundRow.refundableRemaining)}.`,
      );
      return;
    }
    setSavingRefund(true);
    setRefundError("");
    try {
      await recordBookingRefund(refundRow.bookingId, {
        amount: numericAmount,
        method: refundMethod,
        reference: refundReference.trim() || undefined,
      });
      setNotice(
        `Recorded ${formatInr(numericAmount)} refund for ${refundRow.pnr}.`,
      );
      setRefundRow(null);
      await refresh();
      onUpdated?.();
    } catch (cause) {
      setRefundError(
        cause instanceof Error ? cause.message : "Unable to record refund",
      );
    } finally {
      setSavingRefund(false);
    }
  }

  const rangeStart = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, total);

  return (
    <div className="finance-hub">
      <div className="finance-sub-toolbar">
        <div className="finance-search-wrap">
          <Search
            size={16}
            className="finance-search-icon"
            aria-hidden="true"
          />
          <input
            type="search"
            className="finance-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search PNR or name")}
            aria-label={t("Search PNR or name")}
          />
          {search && (
            <button
              type="button"
              className="finance-search-clear"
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

        <div className="finance-download-wrap" ref={downloadRef}>
          <button
            type="button"
            className="icon-action-btn is-lg is-soft-brand"
            disabled={exporting}
            aria-expanded={downloadOpen}
            title={exporting ? "Downloading…" : "Download"}
            aria-label={exporting ? "Downloading…" : "Download"}
            onClick={() => setDownloadOpen((current) => !current)}
          >
            <Download size={17} aria-hidden="true" />
          </button>
          {downloadOpen && (
            <div className="finance-download-menu" role="menu">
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

      <div
        className="finance-dropdown-row"
        role="group"
        aria-label="Cancellation filters"
      >
        <CustomSelect
          className={`finance-dropdown ${statusChip !== "ALL" ? "is-active" : ""}`}
          aria-label={t("Status filter")}
          value={statusChip}
          onChange={(event) => {
            setStatusChip(event.target.value as StatusChip);
            setPage(1);
          }}
        >
          <option value="ALL">{t("All statuses")}</option>
          <option value="PENDING">{t("Pending")}</option>
          <option value="APPROVED">{t("Approved")}</option>
          <option value="REJECTED">{t("Rejected")}</option>
        </CustomSelect>

        <CustomSelect
          className={`finance-dropdown ${dateChip ? "is-active" : ""}`}
          aria-label={t("Date filter")}
          value={dateChip}
          onChange={(event) => {
            setDateChip(event.target.value as DateChip);
            setPage(1);
          }}
        >
          <option value="">{t("All dates")}</option>
          <option value="week">{t("This week")}</option>
          <option value="month">{t("This month")}</option>
        </CustomSelect>

        <CustomSelect
          className={`finance-dropdown ${branchFilter ? "is-active" : ""}`}
          aria-label={t("Branch")}
          value={branchFilter}
          onChange={(event) => {
            setBranchFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All branches")}</option>
          {branchOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </CustomSelect>

        <button
          type="button"
          className={`icon-action-btn is-lg ${filterOpen || packageFilter || refundFilter || addedByFilter ? "is-active" : ""}`}
          aria-expanded={filterOpen}
          title="Filter"
          aria-label="Filter"
          style={{ marginLeft: "auto" }}
          onClick={() => setFilterOpen((current) => !current)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {filterOpen && (
        <div className="finance-filter-drawer">
          <label>
            <span>
              <Translate text="Tour package" />
            </span>
            <CustomSelect
              value={packageFilter}
              onChange={(event) => {
                setPackageFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All packages")}</option>
              {packageOptions.map((pkg) => (
                <option key={pkg} value={pkg}>
                  {pkg}
                </option>
              ))}
            </CustomSelect>
          </label>
          <label>
            <span>
              <Translate text="Refund" />
            </span>
            <CustomSelect
              value={refundFilter}
              onChange={(event) => {
                setRefundFilter(
                  event.target.value as "" | "with_refund" | "no_refund",
                );
                setPage(1);
              }}
            >
              <option value="">{t("All amounts")}</option>
              <option value="with_refund">{t("With refund")}</option>
              <option value="no_refund">{t("No refund")}</option>
            </CustomSelect>
          </label>
          <label>
            <span>
              <Translate text="Added by" />
            </span>
            <CustomSelect
              value={addedByFilter}
              onChange={(event) => {
                setAddedByFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All staff")}</option>
              {addedByOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </CustomSelect>
          </label>
          {(search.trim() ||
            statusChip !== "ALL" ||
            dateChip ||
            branchFilter ||
            packageFilter ||
            refundFilter ||
            addedByFilter) && (
            <button
              type="button"
              className="finance-secondary-pill"
              onClick={() => {
                setSearch("");
                setStatusChip("ALL");
                setDateChip("");
                setBranchFilter("");
                setPackageFilter("");
                setRefundFilter("");
                setAddedByFilter("");
                setPage(1);
              }}
            >
              <Translate text="Clear filters" />
            </button>
          )}
        </div>
      )}

      <FinanceSelectionBar
        selectedCount={selectedIds.length}
        exporting={exporting}
        onExportSelected={(fmt) => void handleExportSelected(fmt)}
        onClearSelection={() => setSelectedMap({})}
      />

      {notice && (
        <div className="state-message" role="status">
          <strong>{notice}</strong>
        </div>
      )}
      {error && (
        <div className="state-message state-error" role="alert">
          <strong>{error}</strong>
        </div>
      )}

      <div className="finance-table-card">
        {loading ? (
          <div className="finance-loading-state" role="status">
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
            <span>
              <Translate text="Loading cancellation requests…" />
            </span>
          </div>
        ) : pagedRows.length === 0 ? (
          <div className="finance-empty-state">
            <RotateCcw size={24} aria-hidden="true" />
            <strong>
              <Translate text="No cancellation requests found" />
            </strong>
            <span>
              <Translate text="Try switching status or clearing the search filter." />
            </span>
          </div>
        ) : (
          <>
            <div className="finance-table-scroll">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th scope="col" className="finance-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="finance-checkbox"
                        aria-label="Select all requests on page"
                        checked={allPageSelected}
                        onChange={toggleAllPage}
                      />
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "pnr"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="PNR"
                        columnKey="pnr"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "customer"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Customer"
                        columnKey="customer"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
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
                      <FinanceSortButton
                        label="Tour package"
                        columnKey="package"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "refund"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Refund"
                        columnKey="refund"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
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
                      <FinanceSortButton
                        label="Branch · Added by"
                        columnKey="branch"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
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
                      <FinanceSortButton
                        label="Status"
                        columnKey="status"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onToggle={(key) => {
                          const next = nextSortState(sortKey, sortDir, key);
                          setSortKey(next.key);
                          setSortDir(next.dir);
                        }}
                      />
                    </th>
                    <th scope="col" className="is-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((row) => {
                    const isSelected = Boolean(selectedMap[row.key]);
                    return (
                      <tr
                        key={row.key}
                        className={isSelected ? "is-selected-row" : undefined}
                      >
                        <td className="finance-checkbox-col">
                          <input
                            type="checkbox"
                            className="finance-checkbox"
                            aria-label={`Select ${row.pnr}`}
                            checked={isSelected}
                            onChange={() => toggleRowSelection(row)}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="finance-pnr-btn"
                            onClick={() => {
                              if (
                                row.statusKey === "PENDING" &&
                                canReview &&
                                row.requestId
                              ) {
                                openReviewModal(row);
                              } else if (row.request) {
                                setDetail({
                                  kind: "request",
                                  row: row.request,
                                });
                              } else if (row.activity) {
                                setDetail({
                                  kind: "activity",
                                  row: row.activity,
                                });
                              }
                            }}
                          >
                            {row.pnr}
                          </button>
                        </td>
                        <td>{row.customerName}</td>
                        <td>{row.packageName}</td>
                        <td>
                          {row.refundAmount == null
                            ? "—"
                            : formatInr(row.refundAmount)}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchName={row.branchName}
                            addedBy={row.addedBy}
                          />
                        </td>
                        <td>
                          <span
                            className={`finance-status-pill ${row.statusTone}`}
                          >
                            <Translate text={row.statusLabel} />
                          </span>
                        </td>
                        <td className="is-right">
                          <div className="icon-actions-group">
                            {row.statusKey === "PENDING" &&
                              canReview &&
                              row.requestId && (
                                <button
                                  type="button"
                                  className="icon-action-btn is-restore"
                                  title="Review"
                                  aria-label="Review"
                                  onClick={() => openReviewModal(row)}
                                >
                                  <Check size={15} aria-hidden="true" />
                                </button>
                              )}
                            {row.statusKey === "APPROVED" &&
                              row.refundableRemaining > 0.01 &&
                              canRefund && (
                                <button
                                  type="button"
                                  className="icon-action-btn is-soft-brand"
                                  title="Issue refund"
                                  aria-label="Issue refund"
                                  onClick={() => openRefundModal(row)}
                                >
                                  <RotateCcw size={15} aria-hidden="true" />
                                </button>
                              )}
                            {(row.request || row.activity) && (
                              <button
                                type="button"
                                className="icon-action-btn is-view"
                                title="Details"
                                aria-label="Details"
                                onClick={() => {
                                  if (row.request) {
                                    setDetail({
                                      kind: "request",
                                      row: row.request,
                                    });
                                  } else if (row.activity) {
                                    setDetail({
                                      kind: "activity",
                                      row: row.activity,
                                    });
                                  }
                                }}
                              >
                                <Eye size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="finance-mobile-list">
              {pagedRows.map((row) => {
                const isSelected = Boolean(selectedMap[row.key]);
                return (
                  <div key={row.key} className="finance-mobile-card">
                    <div className="finance-mobile-card-row">
                      <input
                        type="checkbox"
                        className="finance-checkbox"
                        aria-label={`Select ${row.pnr}`}
                        checked={isSelected}
                        onChange={() => toggleRowSelection(row)}
                      />
                      <div className="finance-mobile-card-body">
                        <div className="finance-mobile-top">
                          <button
                            type="button"
                            className="finance-pnr-btn"
                            onClick={() => {
                              if (
                                row.statusKey === "PENDING" &&
                                canReview &&
                                row.requestId
                              ) {
                                openReviewModal(row);
                              } else if (row.request) {
                                setDetail({
                                  kind: "request",
                                  row: row.request,
                                });
                              } else if (row.activity) {
                                setDetail({
                                  kind: "activity",
                                  row: row.activity,
                                });
                              }
                            }}
                          >
                            {row.pnr}
                          </button>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Customer</span>
                          <strong>{row.customerName}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Tour package</span>
                          <strong>{row.packageName}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Refund</span>
                          <strong>
                            {row.refundAmount == null
                              ? "—"
                              : formatInr(row.refundAmount)}
                          </strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Status</span>
                          <span
                            className={`finance-status-pill ${row.statusTone}`}
                          >
                            <Translate text={row.statusLabel} />
                          </span>
                        </div>
                        <div className="finance-mobile-actions">
                          {row.statusKey === "PENDING" &&
                            canReview &&
                            row.requestId && (
                              <button
                                type="button"
                                className="finance-mobile-pill is-collect"
                                onClick={() => openReviewModal(row)}
                              >
                                <Translate text="Review" />
                              </button>
                            )}
                          {row.statusKey === "APPROVED" &&
                            row.refundableRemaining > 0.01 &&
                            canRefund && (
                              <button
                                type="button"
                                className="finance-mobile-pill is-collect"
                                onClick={() => openRefundModal(row)}
                              >
                                <Translate text="Issue refund" />
                              </button>
                            )}
                        </div>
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
        <div className="finance-pagination">
          <span className="finance-pagination-summary">
            Showing {rangeStart}–{rangeEnd} of {total.toLocaleString(locale)}
          </span>
          <nav className="finance-page-buttons" aria-label="Pagination">
            {totalPages > 1 && (
              <button
                type="button"
                className="finance-page-btn"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
              </button>
            )}
            {pageNumbers.map((item, idx) =>
              item === "dots" ? (
                <span key={`dots-${idx}`}>…</span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`finance-page-btn ${safePage === item ? "is-active" : ""}`}
                  aria-current={safePage === item ? "page" : undefined}
                  onClick={() => setPage(item)}
                >
                  {item}
                </button>
              ),
            )}
            {totalPages > 1 && (
              <button
                type="button"
                className="finance-page-btn"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight size={14} />
              </button>
            )}
          </nav>
        </div>
      )}

      {reviewRow && (
        <div
          className="finance-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingReview) {
              setReviewRow(null);
            }
          }}
        >
          <div
            className="finance-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-cancellation-title"
          >
            <div className="finance-modal-head">
              <div>
                <h2 id="review-cancellation-title">
                  <Translate text="Review cancellation" />
                </h2>
                <p>
                  {reviewRow.pnr} · {reviewRow.customerName}
                </p>
              </div>
              <button
                type="button"
                className="finance-back-circle"
                aria-label="Close"
                disabled={savingReview}
                onClick={() => setReviewRow(null)}
              >
                <X size={16} />
              </button>
            </div>

            {quote ? (
              <dl className="finance-voucher-grid">
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Paid" />
                  </dt>
                  <dd>{formatInr(quote.paidAmount)}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Cancellation fee" />
                  </dt>
                  <dd>{formatInr(quote.feeAmount)}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Refund eligible" />
                  </dt>
                  <dd>{formatInr(quote.refundableNow)}</dd>
                </div>
              </dl>
            ) : (
              <p className="finance-hub-subtitle">
                <Translate text="Calculating cancellation quote…" />
              </p>
            )}

            {canCharge && (
              <CancellationChargePicker
                value={charge}
                onChange={(next) => {
                  setQuote(null);
                  setCharge(next);
                }}
                disabled={savingReview}
              />
            )}

            <label className="finance-modal-field">
              <span>
                <Translate text="Review note" />
              </span>
              <textarea
                rows={2}
                value={reviewNote}
                disabled={savingReview}
                onChange={(event) => setReviewNote(event.target.value)}
                placeholder={t("Optional note for the team")}
              />
            </label>

            {reviewError && (
              <div className="state-message state-error" role="alert">
                {reviewError}
              </div>
            )}

            <div className="finance-modal-actions">
              <button
                type="button"
                className="finance-secondary-pill"
                disabled={savingReview}
                onClick={() => void submitReview(false)}
              >
                <X size={15} />
                <span>
                  <Translate text="Reject" />
                </span>
              </button>
              <button
                type="button"
                className="finance-primary-pill"
                disabled={savingReview || !quote}
                onClick={() => void submitReview(true)}
              >
                <Check size={15} />
                <span>
                  <Translate text={savingReview ? "Saving…" : "Approve"} />
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {refundRow && (
        <div
          className="finance-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingRefund) {
              setRefundRow(null);
            }
          }}
        >
          <form
            className="finance-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="issue-refund-title"
            onSubmit={submitRefund}
          >
            <div className="finance-modal-head">
              <div>
                <h2 id="issue-refund-title">
                  <Translate text="Issue refund" />
                </h2>
                <p>
                  {refundRow.pnr} · {refundRow.customerName}
                </p>
              </div>
              <button
                type="button"
                className="finance-back-circle"
                aria-label="Close"
                disabled={savingRefund}
                onClick={() => setRefundRow(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="finance-modal-field">
              <span>
                <Translate text="Refund amount (₹)" /> ({t("Max")}:{" "}
                {formatInr(refundRow.refundableRemaining)})
              </span>
              <input
                type="number"
                min="0.01"
                max={refundRow.refundableRemaining}
                step="0.01"
                required
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
              />
            </div>

            <div className="finance-modal-field">
              <span>
                <Translate text="Method" />
              </span>
              <CustomSelect
                value={refundMethod}
                onChange={(event) =>
                  setRefundMethod(event.target.value as FinanceMethod)
                }
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CARD">Card</option>
              </CustomSelect>
            </div>

            <div className="finance-modal-field">
              <span>
                <Translate text="Reference (optional)" />
              </span>
              <input
                type="text"
                maxLength={180}
                value={refundReference}
                onChange={(event) => setRefundReference(event.target.value)}
                placeholder={t("UTR or refund reference")}
              />
            </div>

            {refundError && (
              <div className="state-message state-error" role="alert">
                {refundError}
              </div>
            )}

            <div className="finance-modal-actions">
              <button
                type="button"
                className="finance-secondary-pill"
                disabled={savingRefund}
                onClick={() => setRefundRow(null)}
              >
                <Translate text="Cancel" />
              </button>
              <button
                type="submit"
                className="finance-primary-pill"
                disabled={savingRefund}
              >
                <Translate text={savingRefund ? "Saving…" : "Record refund"} />
              </button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <CancellationDetailModal
          detail={detail}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
