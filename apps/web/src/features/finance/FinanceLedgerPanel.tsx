"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useTablePageSize } from "../../ui/useTablePageSize";
import {
  formatInr,
  formatInrCompact,
  formatMonthYear,
  formatShortDate,
  nextSortState,
  todayIso,
  type SortDirection,
} from "./finance-format";
import { FinanceSelectionBar, FinanceSortButton } from "./FinanceTableControls";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";

export type LedgerEntryRow = {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  bookingId?: string | null;
  type?: string;
  party?: string | null;
  partyId?: string | null;
  partyName?: string | null;
  customerName?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  amount?: number | string;
  description?: string | null;
  createdAt: string | Date;
  booking?: {
    pnr?: string;
    branchId?: string | null;
    bookedById?: string | null;
  } | null;
  branch?: { id?: string; name?: string } | null;
  settlement?: {
    id: string;
    party: string;
    partyId: string;
    method: string;
    reference: string | null;
    periodFrom: string | Date | null;
    periodTo: string | Date | null;
  } | null;
};

type NormalizedLedgerRow = LedgerEntryRow & {
  type: string;
  typeLabel: string;
  referenceLabel: string;
  displayName: string;
  credit: number;
  debit: number;
};

type BranchOption = { id: string; name: string };
type PersonOption = { id: string; firstName: string; lastName: string };
type DatePreset = "month" | "today" | "week" | "custom";
type EntryTypeFilter = "" | "PAYMENT" | "REFUND" | "SETTLEMENT" | "COMMISSION";
type FlowFilter = "" | "CREDIT" | "DEBIT";
type LedgerSortKey =
  "date" | "type" | "reference" | "name" | "credit" | "debit" | "branch";

function entryKindLabel(type: string | undefined): {
  label: string;
  isCredit: boolean;
  isDebit: boolean;
} {
  const upper = (type ?? "").toUpperCase();
  if (upper === "PAYMENT" || upper === "COMMISSION_REVERSAL") {
    return {
      label: upper === "PAYMENT" ? "Payment" : "Reversal",
      isCredit: true,
      isDebit: false,
    };
  }
  if (upper === "REFUND") {
    return { label: "Refund", isCredit: false, isDebit: true };
  }
  if (upper === "SETTLEMENT") {
    return { label: "Settlement", isCredit: false, isDebit: true };
  }
  if (upper === "COMMISSION" || upper === "COMMISSION_ADJUSTMENT") {
    return { label: "Commission", isCredit: false, isDebit: true };
  }
  return {
    label: type ? type.replaceAll("_", " ") : "Entry",
    isCredit: true,
    isDebit: false,
  };
}

export function FinanceLedgerPanel({
  ledger,
  branches,
  agents,
  loading,
  from,
  to,
  branchId,
  agentId,
  datePreset,
  onDatePresetChange,
  onFromChange,
  onToChange,
  onBranchChange,
  onAgentChange,
  exportRequest,
}: {
  ledger: LedgerEntryRow[];
  branches: BranchOption[];
  agents: PersonOption[];
  loading: boolean;
  from: string;
  to: string;
  branchId: string;
  agentId: string;
  datePreset: DatePreset;
  onDatePresetChange: (preset: DatePreset) => void;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onBranchChange: (value: string) => void;
  onAgentChange: (value: string) => void;
  exportRequest?: { format: ExportFormat; seq: number } | null;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const pageSize = useTablePageSize();

  const [search, setSearch] = useState("");
  const [entryType, setEntryType] = useState<EntryTypeFilter>("");
  const [flowFilter, setFlowFilter] = useState<FlowFilter>("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [sortKey, setSortKey] = useState<LedgerSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [selectedMap, setSelectedMap] = useState<
    Record<string, NormalizedLedgerRow>
  >({});
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [downloadOpen, setDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadRef = useRef<HTMLDivElement>(null);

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

  const normalized: NormalizedLedgerRow[] = useMemo(() => {
    return ledger.map((entry) => {
      const rawAmt = Number(entry.amount ?? 0);
      const absAmt = Math.round(Math.abs(rawAmt) * 100) / 100;
      const type = String(entry.type ?? "");
      const meta = entryKindLabel(type);
      const isCredit =
        type === "PAYMENT" ||
        type === "COMMISSION_REVERSAL" ||
        (type === "COMMISSION_ADJUSTMENT" && rawAmt < 0) ||
        (![
          "REFUND",
          "SETTLEMENT",
          "COMMISSION",
          "COMMISSION_ADJUSTMENT",
        ].includes(type) &&
          rawAmt >= 0);

      const referenceLabel =
        entry.booking?.pnr ??
        entry.partyName ??
        entry.employeeName ??
        `VCH-${String(entry.id).slice(-4).toUpperCase()}`;

      const displayName =
        type === "SETTLEMENT" && entry.settlement?.periodFrom
          ? formatMonthYear(entry.settlement.periodFrom, locale)
          : (entry.customerName ??
            entry.employeeName ??
            entry.description ??
            meta.label);

      return {
        ...entry,
        type,
        typeLabel: meta.label,
        referenceLabel,
        displayName,
        credit: isCredit ? absAmt : 0,
        debit: isCredit ? 0 : absAmt,
      };
    });
  }, [ledger, locale]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = normalized.filter((entry) => {
      if (entryType === "PAYMENT" && entry.type !== "PAYMENT") return false;
      if (entryType === "REFUND" && entry.type !== "REFUND") return false;
      if (entryType === "SETTLEMENT" && entry.type !== "SETTLEMENT")
        return false;
      if (
        entryType === "COMMISSION" &&
        entry.type !== "COMMISSION" &&
        entry.type !== "COMMISSION_ADJUSTMENT" &&
        entry.type !== "COMMISSION_REVERSAL"
      )
        return false;
      if (flowFilter === "CREDIT" && entry.credit <= 0) return false;
      if (flowFilter === "DEBIT" && entry.debit <= 0) return false;
      if (q) {
        const hay =
          `${entry.referenceLabel} ${entry.displayName} ${entry.description ?? ""} ${entry.branchName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (!sortKey) return matched;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...matched].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "date":
          cmp =
            new Date(String(a.createdAt)).getTime() -
            new Date(String(b.createdAt)).getTime();
          break;
        case "type":
          cmp = a.typeLabel.localeCompare(b.typeLabel);
          break;
        case "reference":
          cmp = a.referenceLabel.localeCompare(b.referenceLabel);
          break;
        case "name":
          cmp = a.displayName.localeCompare(b.displayName);
          break;
        case "credit":
          cmp = a.credit - b.credit;
          break;
        case "debit":
          cmp = a.debit - b.debit;
          break;
        case "branch":
          cmp =
            (a.branchName ?? "").localeCompare(b.branchName ?? "") ||
            (a.employeeName ?? "").localeCompare(b.employeeName ?? "");
          break;
      }
      return cmp * factor;
    });
  }, [normalized, entryType, flowFilter, search, sortKey, sortDir]);

  const totals = useMemo(() => {
    let credits = 0;
    let refunds = 0;
    let settlements = 0;
    for (const row of filtered) {
      if (row.credit > 0) credits += row.credit;
      if (row.type === "REFUND") refunds += row.debit;
      if (row.type === "SETTLEMENT") settlements += row.debit;
    }
    return { credits, refunds, settlements };
  }, [filtered]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const selectedIds = useMemo(() => Object.keys(selectedMap), [selectedMap]);
  const visibleIds = useMemo(() => pagedRows.map((r) => r.id), [pagedRows]);
  const allPageSelected =
    visibleIds.length > 0 && visibleIds.every((id) => Boolean(selectedMap[id]));
  const somePageSelected = visibleIds.some((id) => Boolean(selectedMap[id]));

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = !allPageSelected && somePageSelected;
    }
  }, [allPageSelected, somePageSelected]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5)
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    const items: (number | "dots")[] = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) items.push("dots");
    for (let p = start; p <= end; p++) items.push(p);
    if (end < totalPages - 1) items.push("dots");
    items.push(totalPages);
    return items;
  }, [safePage, totalPages]);

  function toggleRowSelection(row: NormalizedLedgerRow) {
    setSelectedMap((curr) => {
      if (curr[row.id]) {
        const next = { ...curr };
        delete next[row.id];
        return next;
      }
      return { ...curr, [row.id]: row };
    });
  }

  function toggleAllPage() {
    setSelectedMap((curr) => {
      const next = { ...curr };
      if (allPageSelected) {
        for (const id of visibleIds) delete next[id];
      } else {
        for (const row of pagedRows) next[row.id] = row;
      }
      return next;
    });
  }

  async function exportList(
    filename: string,
    list: NormalizedLedgerRow[],
    format: ExportFormat,
  ) {
    await downloadTable(
      filename,
      [
        {
          header: "Date",
          values: list.map((r) => formatShortDate(r.createdAt, locale)),
        },
        { header: "Type", values: list.map((r) => r.typeLabel) },
        { header: "Reference", values: list.map((r) => r.referenceLabel) },
        { header: "Name", values: list.map((r) => r.displayName) },
        {
          header: "Credit",
          values: list.map((r) => (r.credit > 0 ? String(r.credit) : "")),
        },
        {
          header: "Debit",
          values: list.map((r) => (r.debit > 0 ? String(r.debit) : "")),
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
      await exportList("Finance-Ledger", filtered, format);
    } finally {
      setExporting(false);
    }
  }

  async function handleExportSelected(format: ExportFormat) {
    const list = Object.values(selectedMap);
    if (list.length === 0) return;
    setExporting(true);
    try {
      await exportList("Finance-Ledger-Selected", list, format);
    } finally {
      setExporting(false);
    }
  }

  const lastHandledSeq = useRef(0);
  useEffect(() => {
    if (!exportRequest || exportRequest.seq === lastHandledSeq.current) return;
    lastHandledSeq.current = exportRequest.seq;
    const timer = window.setTimeout(
      () => void handleExport(exportRequest.format),
      0,
    );
    return () => window.clearTimeout(timer);
  });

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
        aria-label="Ledger filters"
      >
        <CustomSelect
          className={`finance-dropdown ${datePreset !== "month" ? "is-active" : ""}`}
          aria-label={t("Date range")}
          value={datePreset}
          onChange={(event) => {
            const preset = event.target.value as DatePreset;
            onDatePresetChange(preset);
            if (preset === "custom") setFilterOpen(true);
            setPage(1);
          }}
        >
          <option value="month">{t("This month")}</option>
          <option value="today">{t("Today")}</option>
          <option value="week">{t("This week")}</option>
          <option value="custom">{t("Custom date")}</option>
        </CustomSelect>

        <CustomSelect
          className={`finance-dropdown ${entryType ? "is-active" : ""}`}
          aria-label={t("Entry type")}
          value={entryType}
          onChange={(event) => {
            setEntryType(event.target.value as EntryTypeFilter);
            setPage(1);
          }}
        >
          <option value="">{t("All types")}</option>
          <option value="PAYMENT">{t("Payment")}</option>
          <option value="REFUND">{t("Refund")}</option>
          <option value="SETTLEMENT">{t("Settlement")}</option>
          <option value="COMMISSION">{t("Commission")}</option>
        </CustomSelect>

        {branches.length > 0 && (
          <CustomSelect
            className={`finance-dropdown ${branchId ? "is-active" : ""}`}
            aria-label={t("Branch")}
            value={branchId}
            onChange={(event) => {
              onBranchChange(event.target.value);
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
          className={`icon-action-btn is-lg ${filterOpen || agentId || flowFilter || datePreset === "custom" ? "is-active" : ""}`}
          aria-expanded={filterOpen}
          title="Filter"
          aria-label="Filter"
          style={{ marginLeft: "auto" }}
          onClick={() => setFilterOpen((current) => !current)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {(filterOpen || datePreset === "custom") && (
        <div className="finance-filter-drawer">
          <label>
            <span>
              <Translate text="From date" />
            </span>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                onDatePresetChange("custom");
                onFromChange(event.target.value);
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
                onDatePresetChange("custom");
                onToChange(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>
              <Translate text="Credit / Debit" />
            </span>
            <CustomSelect
              value={flowFilter}
              onChange={(event) => {
                setFlowFilter(event.target.value as FlowFilter);
                setPage(1);
              }}
            >
              <option value="">{t("All amounts")}</option>
              <option value="CREDIT">{t("Credit only")}</option>
              <option value="DEBIT">{t("Debit only")}</option>
            </CustomSelect>
          </label>
          <label>
            <span>
              <Translate text="Added by" />
            </span>
            <CustomSelect
              value={agentId}
              onChange={(event) => {
                onAgentChange(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All staff")}</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {`${a.firstName} ${a.lastName}`.trim()}
                </option>
              ))}
            </CustomSelect>
          </label>
        </div>
      )}

      {/* 3 Summary Cards */}
      <div className="finance-ledger-summary">
        <div className="finance-ledger-sum-card">
          <span>
            <Translate text="Credits" />
          </span>
          <strong>{formatInrCompact(totals.credits, locale)}</strong>
        </div>
        <div className="finance-ledger-sum-card">
          <span>
            <Translate text="Refunds" />
          </span>
          <strong>{formatInr(totals.refunds)}</strong>
        </div>
        <div className="finance-ledger-sum-card">
          <span>
            <Translate text="Settlements" />
          </span>
          <strong>{formatInr(totals.settlements)}</strong>
        </div>
      </div>

      <FinanceSelectionBar
        selectedCount={selectedIds.length}
        exporting={exporting}
        onExportSelected={(fmt) => void handleExportSelected(fmt)}
        onClearSelection={() => setSelectedMap({})}
      />

      <div className="finance-table-card">
        {loading ? (
          <div className="finance-loading-state" role="status">
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
            <span>
              <Translate text="Loading ledger entries…" />
            </span>
          </div>
        ) : pagedRows.length === 0 ? (
          <div className="finance-empty-state">
            <Wallet size={24} aria-hidden="true" />
            <strong>
              <Translate text="No ledger entries found" />
            </strong>
            <span>
              <Translate text="Try selecting a wider date range or clearing filters." />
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
                        aria-label="Select all entries on page"
                        checked={allPageSelected}
                        onChange={toggleAllPage}
                      />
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
                      <FinanceSortButton
                        label="Date"
                        columnKey="date"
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
                        sortKey === "type"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Type"
                        columnKey="type"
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
                        sortKey === "reference"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Reference"
                        columnKey="reference"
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
                        sortKey === "name"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Name"
                        columnKey="name"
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
                        sortKey === "credit"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Credit"
                        columnKey="credit"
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
                        sortKey === "debit"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <FinanceSortButton
                        label="Debit"
                        columnKey="debit"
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
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((entry) => {
                    const isSelected = Boolean(selectedMap[entry.id]);
                    return (
                      <tr
                        key={entry.id}
                        className={isSelected ? "is-selected-row" : undefined}
                      >
                        <td className="finance-checkbox-col">
                          <input
                            type="checkbox"
                            className="finance-checkbox"
                            aria-label={`Select ${entry.referenceLabel}`}
                            checked={isSelected}
                            onChange={() => toggleRowSelection(entry)}
                          />
                        </td>
                        <td>{formatShortDate(entry.createdAt, locale)}</td>
                        <td>
                          <Translate text={entry.typeLabel} />
                        </td>
                        <td>
                          {entry.booking?.pnr ? (
                            <Link
                              prefetch={false}
                              href={`/dashboard/bookings/${encodeURIComponent(entry.booking.pnr)}`}
                              className="finance-pnr-link"
                            >
                              {entry.referenceLabel}
                            </Link>
                          ) : (
                            <strong>{entry.referenceLabel}</strong>
                          )}
                        </td>
                        <td>{entry.displayName}</td>
                        <td>
                          {entry.credit > 0 ? formatInr(entry.credit) : ""}
                        </td>
                        <td>{entry.debit > 0 ? formatInr(entry.debit) : ""}</td>
                        <td>
                          <RecordOwnershipCell
                            branchName={entry.branchName ?? "Main Agency"}
                            addedBy={entry.employeeName}
                          />
                        </td>
                        <td className="is-right">
                          <div className="icon-actions-group">
                            <Link
                              prefetch={false}
                              href={`/dashboard/finance/vouchers/${encodeURIComponent(entry.id)}`}
                              className="icon-action-btn is-view"
                              title={
                                entry.type === "SETTLEMENT" ? "Open" : "Voucher"
                              }
                              aria-label={
                                entry.type === "SETTLEMENT" ? "Open" : "Voucher"
                              }
                            >
                              {entry.type === "SETTLEMENT" ? (
                                <Eye size={15} aria-hidden="true" />
                              ) : (
                                <FileText size={15} aria-hidden="true" />
                              )}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="finance-mobile-list">
              {pagedRows.map((entry) => {
                const isSelected = Boolean(selectedMap[entry.id]);
                return (
                  <div key={entry.id} className="finance-mobile-card">
                    <div className="finance-mobile-card-row">
                      <input
                        type="checkbox"
                        className="finance-checkbox"
                        aria-label={`Select ${entry.referenceLabel}`}
                        checked={isSelected}
                        onChange={() => toggleRowSelection(entry)}
                      />
                      <div className="finance-mobile-card-body">
                        <div className="finance-mobile-top">
                          <strong className="finance-pnr-link">
                            {entry.referenceLabel}
                          </strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Date</span>
                          <strong>
                            {formatShortDate(entry.createdAt, locale)}
                          </strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Type</span>
                          <strong>
                            <Translate text={entry.typeLabel} />
                          </strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Party</span>
                          <strong>{entry.displayName}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Branch</span>
                          <strong>{entry.branchName ?? "Main Agency"}</strong>
                        </div>
                        <div className="finance-mobile-kv">
                          <span>Amount</span>
                          <strong>
                            {entry.credit > 0
                              ? `+${formatInr(entry.credit)}`
                              : `-${formatInr(entry.debit)}`}
                          </strong>
                        </div>
                        <div className="finance-mobile-actions">
                          <Link
                            prefetch={false}
                            href={`/dashboard/finance/vouchers/${encodeURIComponent(entry.id)}`}
                            className="finance-mobile-pill is-voucher"
                          >
                            {entry.type === "SETTLEMENT" ? "Open" : "Voucher"}
                          </Link>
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
    </div>
  );
}
