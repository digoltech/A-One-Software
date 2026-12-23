"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { TableSkeleton } from "../../ui/Skeleton";
import { useTranslations } from "../../i18n/LocaleProvider";
import { PaymentInfoSlider } from "../booking/PaymentInfoSlider";
import { PaymentMethodLogo } from "../booking/PaymentMethodLogo";
import { useFormattingLocale } from "../../i18n/format-client";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import {
  getFinancePayments,
  recordBookingPayment,
  type FinanceMethod,
  type FinancePaymentRow,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import {
  formatInr,
  formatShortDate,
  nextSortState,
  todayIso,
  type SortDirection,
} from "./finance-format";
import { FinanceSelectionBar, FinanceSortButton } from "./FinanceTableControls";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";

type BranchOption = { id: string; name: string };
type PeriodFilter = "" | "today" | "week" | "month";
type DueFilter = "" | "due" | "paid";
type MethodFilter = "" | "CASH" | "UPI" | "CARD";
type PaymentSortKey =
  "pnr" | "customer" | "package" | "total" | "paid" | "balance" | "branch";

const TAKE_PAYMENT_METHODS: { id: FinanceMethod; label: string }[] = [
  { id: "CASH", label: "Cash" },
  { id: "UPI", label: "UPI" },
  { id: "CARD", label: "Card" },
  { id: "BANK_TRANSFER", label: "Bank transfer" },
];

export function FinancePaymentsPanel({
  branches,
  initialPeriod = "",
  initialDue = "",
  onPaymentRecorded,
}: {
  branches: BranchOption[];
  initialPeriod?: PeriodFilter;
  initialDue?: DueFilter;
  onPaymentRecorded?: () => void;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const pageSize = useTablePageSize();

  const [rows, setRows] = useState<FinancePaymentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>(initialPeriod);
  const [dueStatus, setDueStatus] = useState<DueFilter>(initialDue);
  const [method, setMethod] = useState<MethodFilter>("");
  const [branchId, setBranchId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [sortKey, setSortKey] = useState<PaymentSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [selectedMap, setSelectedMap] = useState<
    Record<string, FinancePaymentRow>
  >({});
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [downloadOpen, setDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadRef = useRef<HTMLDivElement>(null);

  const [activeRow, setActiveRow] = useState<FinancePaymentRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<FinanceMethod>("UPI");
  const [payReference, setPayReference] = useState("");
  const [payError, setPayError] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  const canCollect =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("finance:payment"));
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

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

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getFinancePayments({
        page,
        limit: pageSize,
        search: debouncedSearch || undefined,
        period: period || undefined,
        dueStatus: dueStatus || undefined,
        method: method || undefined,
        branchId: branchId || undefined,
        from: from || undefined,
        to: to || undefined,
        timezone,
      });
      setRows(result.data);
      setTotal(result.meta.total);
      setPages(result.meta.totalPages);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load payments",
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    pageSize,
    debouncedSearch,
    period,
    dueStatus,
    method,
    branchId,
    from,
    to,
    timezone,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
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
        case "total":
          cmp = a.totalAmount - b.totalAmount;
          break;
        case "paid":
          cmp = a.paidAmount - b.paidAmount;
          break;
        case "balance":
          cmp = a.balance - b.balance;
          break;
        case "branch":
          cmp =
            (a.branchName ?? "").localeCompare(b.branchName ?? "") ||
            (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
          break;
      }
      return cmp * factor;
    });
  }, [rows, sortKey, sortDir]);

  const selectedIds = useMemo(() => Object.keys(selectedMap), [selectedMap]);
  const visibleIds = useMemo(
    () => sortedRows.map((r) => r.bookingId),
    [sortedRows],
  );
  const allPageSelected =
    visibleIds.length > 0 && visibleIds.every((id) => Boolean(selectedMap[id]));
  const somePageSelected = visibleIds.some((id) => Boolean(selectedMap[id]));

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = !allPageSelected && somePageSelected;
    }
  }, [allPageSelected, somePageSelected]);

  const hasAdvancedFilter = Boolean(from || to);

  const pageNumbers = useMemo(() => {
    if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
    const items: (number | "dots")[] = [1];
    const start = Math.max(2, page - 1);
    const end = Math.min(pages - 1, page + 1);
    if (start > 2) items.push("dots");
    for (let p = start; p <= end; p++) items.push(p);
    if (end < pages - 1) items.push("dots");
    items.push(pages);
    return items;
  }, [page, pages]);

  function toggleRowSelection(row: FinancePaymentRow) {
    setSelectedMap((curr) => {
      if (curr[row.bookingId]) {
        const next = { ...curr };
        delete next[row.bookingId];
        return next;
      }
      return { ...curr, [row.bookingId]: row };
    });
  }

  function toggleAllPage() {
    setSelectedMap((curr) => {
      const next = { ...curr };
      if (allPageSelected) {
        for (const id of visibleIds) delete next[id];
      } else {
        for (const row of sortedRows) next[row.bookingId] = row;
      }
      return next;
    });
  }

  async function exportRows(
    filename: string,
    list: FinancePaymentRow[],
    format: ExportFormat,
  ) {
    await downloadTable(
      filename,
      [
        { header: "PNR", values: list.map((r) => r.pnr) },
        { header: "Customer", values: list.map((r) => r.customerName) },
        { header: "Tour package", values: list.map((r) => r.packageName) },
        { header: "Total", values: list.map((r) => String(r.totalAmount)) },
        { header: "Paid", values: list.map((r) => String(r.paidAmount)) },
        { header: "Balance", values: list.map((r) => String(r.balance)) },
        {
          header: "Date",
          values: list.map((r) => formatShortDate(r.createdAt, locale)),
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
      const all = await fetchAllPages((nextPage) =>
        getFinancePayments({
          page: nextPage,
          limit: 100,
          search: debouncedSearch || undefined,
          period: period || undefined,
          dueStatus: dueStatus || undefined,
          method: method || undefined,
          branchId: branchId || undefined,
          from: from || undefined,
          to: to || undefined,
          timezone,
        }),
      );
      await exportRows("Finance-Payments", all, format);
    } finally {
      setExporting(false);
    }
  }

  async function handleExportSelected(format: ExportFormat) {
    const list = Object.values(selectedMap);
    if (list.length === 0) return;
    setExporting(true);
    try {
      await exportRows("Finance-Payments-Selected", list, format);
    } finally {
      setExporting(false);
    }
  }

  function openPaymentModal(row: FinancePaymentRow) {
    setActiveRow(row);
    setPayAmount(row.balance > 0 ? String(row.balance) : "");
    setPayMethod("UPI");
    setPayReference("");
    setPayError("");
  }

  async function submitPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!activeRow || savingPayment) return;
    const numericAmount = Number(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPayError("Enter an amount greater than 0.");
      return;
    }
    if (numericAmount > activeRow.balance + 0.01) {
      setPayError(
        `Amount cannot exceed remaining balance (${formatInr(activeRow.balance)}).`,
      );
      return;
    }
    setSavingPayment(true);
    setPayError("");
    try {
      await recordBookingPayment(activeRow.bookingId, {
        amount: numericAmount,
        method: payMethod,
        reference: payReference.trim() || undefined,
      });
      setNotice(
        `Recorded ${formatInr(numericAmount)} payment for ${activeRow.pnr}.`,
      );
      setActiveRow(null);
      await load();
      onPaymentRecorded?.();
    } catch (cause) {
      setPayError(
        cause instanceof Error ? cause.message : "Unable to record payment",
      );
    } finally {
      setSavingPayment(false);
    }
  }

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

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
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Search PNR, name or phone")}
            aria-label={t("Search PNR, name or phone")}
          />
          {search && (
            <button
              type="button"
              className="finance-search-clear"
              aria-label="Clear search"
              onClick={() => setSearch("")}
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
        aria-label="Payment filters"
      >
        <CustomSelect
          className={`finance-dropdown ${period && !from && !to ? "is-active" : ""}`}
          aria-label={t("Date filter")}
          value={period}
          onChange={(event) => {
            setFrom("");
            setTo("");
            setPeriod(event.target.value as PeriodFilter);
            setPage(1);
          }}
        >
          <option value="">{t("All dates")}</option>
          <option value="today">{t("Today")}</option>
          <option value="week">{t("This week")}</option>
          <option value="month">{t("This month")}</option>
        </CustomSelect>

        <CustomSelect
          className={`finance-dropdown ${dueStatus ? "is-active" : ""}`}
          aria-label={t("Balance status")}
          value={dueStatus}
          onChange={(event) => {
            setDueStatus(event.target.value as DueFilter);
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="due">{t("Due")}</option>
          <option value="paid">{t("Fully paid")}</option>
        </CustomSelect>

        <CustomSelect
          className={`finance-dropdown ${method ? "is-active" : ""}`}
          aria-label={t("Payment method")}
          value={method}
          onChange={(event) => {
            setMethod(event.target.value as MethodFilter);
            setPage(1);
          }}
        >
          <option value="">{t("Method: All")}</option>
          <option value="CASH">{t("Cash")}</option>
          <option value="UPI">UPI</option>
          <option value="CARD">{t("Card")}</option>
        </CustomSelect>

        {branches.length > 0 && (
          <CustomSelect
            className={`finance-dropdown ${branchId ? "is-active" : ""}`}
            aria-label={t("Branch")}
            value={branchId}
            onChange={(event) => {
              setBranchId(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("All branches")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </CustomSelect>
        )}

        <button
          type="button"
          className={`icon-action-btn is-lg ${filterOpen || hasAdvancedFilter ? "is-active" : ""}`}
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
              <Translate text="From date" />
            </span>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPeriod("");
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>
              <Translate text="To date" />
            </span>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPeriod("");
                setPage(1);
              }}
            />
          </label>
          {(hasAdvancedFilter ||
            period ||
            dueStatus ||
            method ||
            branchId ||
            search) && (
            <button
              type="button"
              className="finance-secondary-pill"
              onClick={() => {
                setSearch("");
                setPeriod("");
                setDueStatus("");
                setMethod("");
                setBranchId("");
                setFrom("");
                setTo("");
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
          <TableSkeleton columns={6} rows={6} />
        ) : sortedRows.length === 0 ? (
          <div className="finance-empty-state">
            <Wallet size={24} aria-hidden="true" />
            <strong>
              <Translate text="No bookings match these filters" />
            </strong>
            <span>
              <Translate text="Try changing the date range, status, or search term." />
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
                        aria-label="Select all bookings on page"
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
                        sortKey === "total"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Total"
                        columnKey="total"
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
                        sortKey === "paid"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Paid"
                        columnKey="paid"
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
                        sortKey === "balance"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Balance"
                        columnKey="balance"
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
                    <th scope="col" className="is-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => {
                    const isSelected = Boolean(selectedMap[row.bookingId]);
                    return (
                      <tr
                        key={row.bookingId}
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
                          <Link
                            prefetch={false}
                            href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                            className="finance-pnr-link"
                          >
                            {row.pnr}
                          </Link>
                        </td>
                        <td>{row.customerName}</td>
                        <td>{row.packageName}</td>
                        <td>{formatInr(row.totalAmount)}</td>
                        <td>{formatInr(row.paidAmount)}</td>
                        <td>{formatInr(row.balance)}</td>
                        <td>
                          <RecordOwnershipCell
                            branchName={row.branchName}
                            addedBy={row.addedBy}
                          />
                        </td>
                        <td className="is-right">
                          <div className="icon-actions-group">
                            {row.balance > 0.01 && canCollect && (
                              <button
                                type="button"
                                className="icon-action-btn is-restore"
                                title="Take payment"
                                aria-label="Take payment"
                                onClick={() => openPaymentModal(row)}
                              >
                                <Wallet size={15} aria-hidden="true" />
                              </button>
                            )}
                            {row.latestPayment && (
                              <Link
                                prefetch={false}
                                href={`/dashboard/finance/vouchers/${encodeURIComponent(row.latestPayment.id)}`}
                                className="icon-action-btn is-view"
                                title="Voucher"
                                aria-label="Voucher"
                              >
                                <FileText size={15} aria-hidden="true" />
                              </Link>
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
              {sortedRows.map((row) => {
                const isSelected = Boolean(selectedMap[row.bookingId]);
                return (
                  <div key={row.bookingId} className="finance-mobile-card">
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
                          <Link
                            prefetch={false}
                            href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                            className="finance-pnr-link"
                          >
                            {row.pnr}
                          </Link>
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
                          <span>Total</span>
                          <strong>{formatInr(row.totalAmount)}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Paid</span>
                          <strong>{formatInr(row.paidAmount)}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Due</span>
                          <strong>{formatInr(row.balance)}</strong>
                        </div>
                        <div className="finance-mobile-actions">
                          {row.balance > 0.01 && canCollect && (
                            <button
                              type="button"
                              className="finance-mobile-pill is-collect"
                              onClick={() => openPaymentModal(row)}
                            >
                              Take payment
                            </button>
                          )}
                          {row.latestPayment && (
                            <Link
                              prefetch={false}
                              href={`/dashboard/finance/vouchers/${encodeURIComponent(row.latestPayment.id)}`}
                              className="finance-mobile-pill is-voucher"
                            >
                              Voucher
                            </Link>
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
            {pages > 1 && (
              <button
                type="button"
                className="finance-page-btn"
                aria-label="Previous page"
                disabled={page <= 1}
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
                  className={`finance-page-btn ${page === item ? "is-active" : ""}`}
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
                className="finance-page-btn"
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

      {activeRow && (
        <div
          className="finance-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingPayment) {
              setActiveRow(null);
            }
          }}
        >
          <form
            className="finance-modal-card is-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="take-payment-title"
            onSubmit={submitPayment}
          >
            <div className="finance-modal-head">
              <div>
                <h2 id="take-payment-title">
                  <Translate text="Record payment" />
                </h2>
                <p>
                  {activeRow.pnr} · {activeRow.customerName}
                </p>
              </div>
              <button
                type="button"
                className="finance-back-circle"
                aria-label="Close"
                disabled={savingPayment}
                onClick={() => setActiveRow(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="finance-modal-split">
              <div className="finance-modal-left">
                <div className="finance-modal-field">
                  <span>
                    <Translate text="Payment method" />
                  </span>
                  <div className="finance-method-grid">
                    {TAKE_PAYMENT_METHODS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`finance-method-tile ${payMethod === item.id ? "is-active" : ""}`}
                        onClick={() => setPayMethod(item.id)}
                      >
                        <PaymentMethodLogo method={item.id} />
                        <span>
                          <Translate text={item.label} />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="finance-modal-field">
                  <span>
                    <Translate text="Amount (₹)" /> ({t("Due")}:{" "}
                    {formatInr(activeRow.balance)})
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    max={activeRow.balance}
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(event) => setPayAmount(event.target.value)}
                  />
                  {(() => {
                    const entered = Number(payAmount);
                    const remaining =
                      Number.isFinite(entered) && entered >= 0
                        ? Math.max(
                            0,
                            Math.round((activeRow.balance - entered) * 100) /
                              100,
                          )
                        : activeRow.balance;
                    const settled = remaining === 0;
                    return (
                      <small
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: settled ? "#15803d" : "#b45309",
                        }}
                      >
                        <Translate text="Remains" />: {formatInr(remaining)}
                      </small>
                    );
                  })()}
                </div>

                <div className="finance-modal-field">
                  <span>
                    <Translate text="Reference / UTR (optional)" />
                  </span>
                  <input
                    type="text"
                    maxLength={180}
                    value={payReference}
                    onChange={(event) => setPayReference(event.target.value)}
                    placeholder={t("UTR / receipt / ref no.")}
                  />
                </div>

                {payError && (
                  <div className="state-message state-error" role="alert">
                    {payError}
                  </div>
                )}

                <div className="finance-modal-actions">
                  <button
                    type="button"
                    className="finance-secondary-pill"
                    disabled={savingPayment}
                    onClick={() => setActiveRow(null)}
                  >
                    <Translate text="Cancel" />
                  </button>
                  <button
                    type="submit"
                    className="finance-primary-pill"
                    disabled={savingPayment}
                  >
                    {savingPayment ? (
                      <Translate text="Saving…" />
                    ) : (
                      <Translate text="Save payment" />
                    )}
                  </button>
                </div>
              </div>

              <div className="finance-modal-right">
                <PaymentInfoSlider method={payMethod} compact />
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
