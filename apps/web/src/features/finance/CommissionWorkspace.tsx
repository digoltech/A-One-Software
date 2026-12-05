"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LoaderCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  Wallet,
  X,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { useModalFocus } from "../../ui/useModalFocus";
import { CustomSelect } from "../../ui/CustomSelect";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getBranches,
  getCommissionHistory,
  getCommissionReport,
  getFinancePeople,
  previewCommission,
  settleCommission,
  type CommissionFilters,
  type CommissionPreview,
  type CommissionReport,
  type CommissionSettlement,
} from "../auth/services/api-client";
import {
  formatInr,
  formatMonthYear,
  formatShortDate,
  monthBounds,
  nextSortState,
  todayIso,
  type SortDirection,
} from "./finance-format";
import { FinanceSelectionBar, FinanceSortButton } from "./FinanceTableControls";
import "../../styles/commission.css";

type Option = { id: string; name: string };
type Person = {
  id: string;
  firstName: string;
  lastName: string;
  branchId?: string | null;
  branchIds?: string[];
};

type OperatorSummaryRow = {
  key: string;
  agentId: string;
  agentName: string;
  branchId: string;
  branchName: string;
  monthKey: string;
  monthLabel: string;
  from: string;
  to: string;
  earned: number;
  paid: number;
  remaining: number;
  statusKey: "PENDING" | "SETTLED";
  bookingCount: number;
};

type RecordedSettlementBanner = {
  agentName: string;
  amount: number;
};

type CommissionSortKey =
  "operator" | "month" | "branch" | "commission" | "status";

type HistorySortKey = "date" | "operator" | "period" | "amount" | "method";

export function CommissionWorkspace({
  agencies,
  branches,
  agents,
  onViewLedger,
  onSettled,
}: {
  agencies: Option[];
  branches: Option[];
  agents: Person[];
  onViewLedger?: () => void;
  onSettled?: () => void;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const pageSize = useTablePageSize();

  const monthChips = useMemo(
    () => [monthBounds(0), monthBounds(1), monthBounds(2)],
    [],
  );

  const [agencyId, setAgencyId] = useState("");
  const [scopeBranches, setScopeBranches] = useState<Option[]>(branches);
  const [scopeAgents, setScopeAgents] = useState<Person[]>(agents);
  const [selectedMonth, setSelectedMonth] = useState<string>(monthChips[0].id);
  const [branchId, setBranchId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "PENDING" | "SETTLED">(
    "",
  );
  const [search, setSearch] = useState("");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"summary" | "settled">("summary");
  const [page, setPage] = useState(1);

  const [sortKey, setSortKey] = useState<CommissionSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [historySortKey, setHistorySortKey] = useState<HistorySortKey | null>(
    null,
  );
  const [historySortDir, setHistorySortDir] = useState<SortDirection>("asc");
  const [selectedSummaryMap, setSelectedSummaryMap] = useState<
    Record<string, OperatorSummaryRow>
  >({});
  const [selectedHistoryMap, setSelectedHistoryMap] = useState<
    Record<string, CommissionSettlement>
  >({});
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [report, setReport] = useState<CommissionReport | null>(null);
  const [history, setHistory] = useState<{
    rows: CommissionSettlement[];
    meta: CommissionReport["meta"];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [downloadOpen, setDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const downloadRef = useRef<HTMLDivElement>(null);

  const [recordedSuccess, setRecordedSuccess] =
    useState<RecordedSettlementBanner | null>(null);

  // Settlement modal state
  const [selectedSettlement, setSelectedSettlement] =
    useState<CommissionSettlement | null>(null);
  const [openModal, setOpenModal] = useState(false);
  const [settlementScope, setSettlementScope] = useState<{
    agentId: string;
    branchId: string;
    from: string;
    to: string;
  } | null>(null);
  const [mode, setMode] = useState<"PERCENTAGE" | "AMOUNT">("PERCENTAGE");
  const [value, setValue] = useState("");
  const [payout, setPayout] = useState("");
  const [method, setMethod] = useState<
    "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER"
  >("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [preview, setPreview] = useState<CommissionPreview | null>(null);
  const [periodReport, setPeriodReport] = useState<CommissionReport | null>(
    null,
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const modalRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const keyRef = useRef("");
  const requestRef = useRef(0);
  const previewRequestRef = useRef(0);

  const canSettle =
    (["AGENCY_ADMIN", "BRANCH_ADMIN"].includes(user?.role ?? "") &&
      Boolean(user?.permissions.includes("finance:settlement"))) ||
    user?.role === "SUPER_ADMIN";
  const selfOnly =
    user?.role === "AGENT" ||
    (user?.roleScope === "BRANCH" &&
      user?.role !== "BRANCH_ADMIN" &&
      !user?.permissions.includes("agent:read"));
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  const userRole = user?.role;
  const userId = user?.id;
  const selectedAgency = userRole === "SUPER_ADMIN" ? agencyId : undefined;

  const activeRange = useMemo(() => {
    if (customFrom || customTo) {
      return { from: customFrom || undefined, to: customTo || undefined };
    }
    const found = monthChips.find((m) => m.id === selectedMonth);
    return found
      ? { from: found.from, to: found.to }
      : { from: undefined, to: undefined };
  }, [customFrom, customTo, monthChips, selectedMonth]);

  const closeSettlement = useCallback(() => {
    if (!saving) {
      previewRequestRef.current++;
      setOpenModal(false);
    }
  }, [saving]);
  const closeDetail = useCallback(() => setSelectedSettlement(null), []);
  useModalFocus(openModal, modalRef, closeSettlement);
  useModalFocus(Boolean(selectedSettlement), detailRef, closeDetail);

  useEffect(() => {
    if (selfOnly) return;
    const selectedId = user?.role === "SUPER_ADMIN" ? agencyId : user?.agencyId;
    if (!selectedId) return;
    let active = true;
    void Promise.all([getBranches(selectedId), getFinancePeople(selectedId)])
      .then(([b, a]) => {
        if (active) {
          setScopeBranches(b as Option[]);
          setScopeAgents(a as Person[]);
        }
      })
      .catch(() => {
        if (active) {
          setScopeBranches([]);
          setScopeAgents([]);
        }
      });
    return () => {
      active = false;
    };
  }, [selfOnly, user?.role, user?.agencyId, agencyId]);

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

  const refresh = useCallback(async () => {
    if (userRole === "SUPER_ADMIN" && !agencyId) {
      setReport(null);
      setHistory(null);
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const common: CommissionFilters = {
        agencyId: selectedAgency,
        branchId: selfOnly ? undefined : branchId || undefined,
        agentId: selfOnly ? userId : undefined,
        from: activeRange.from,
        to: activeRange.to,
        page: 1,
        limit: 100,
        timezone,
      };
      const [rep, hist] = await Promise.all([
        getCommissionReport({ ...common, sort: "date", direction: "desc" }),
        getCommissionHistory(common),
      ]);
      if (requestId === requestRef.current) {
        setReport(rep);
        setHistory(hist);
      }
    } catch (cause) {
      if (requestId === requestRef.current) {
        setError(
          cause instanceof Error ? cause.message : "Unable to load commissions",
        );
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [
    userRole,
    userId,
    agencyId,
    selectedAgency,
    selfOnly,
    branchId,
    activeRange.from,
    activeRange.to,
    timezone,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 180);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const summaryRows: OperatorSummaryRow[] = useMemo(() => {
    const map = new Map<string, OperatorSummaryRow>();
    for (const row of report?.rows ?? []) {
      const dt = new Date(row.createdAt);
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const mm = String(m + 1).padStart(2, "0");
      const monthKey = `${y}-${mm}`;
      const lastDay = String(new Date(y, m + 1, 0).getDate()).padStart(2, "0");
      const key = `${row.agentId}::${row.branchId}::${monthKey}`;
      const existing = map.get(key);
      if (existing) {
        existing.earned += row.earned;
        existing.paid += row.paid;
        existing.remaining += row.remaining;
        existing.bookingCount += 1;
        existing.statusKey = existing.remaining > 0.01 ? "PENDING" : "SETTLED";
      } else {
        const remaining = row.remaining;
        map.set(key, {
          key,
          agentId: row.agentId,
          agentName: row.agentName,
          branchId: row.branchId,
          branchName: row.branchName,
          monthKey,
          monthLabel: formatMonthYear(row.createdAt, locale),
          from: `${monthKey}-01`,
          to: `${monthKey}-${lastDay}`,
          earned: row.earned,
          paid: row.paid,
          remaining,
          statusKey: remaining > 0.01 ? "PENDING" : "SETTLED",
          bookingCount: 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        b.monthKey.localeCompare(a.monthKey) ||
        a.agentName.localeCompare(b.agentName),
    );
  }, [locale, report?.rows]);

  const filteredSummary = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = summaryRows.filter((row) => {
      if (statusFilter && row.statusKey !== statusFilter) return false;
      if (q) {
        const hay =
          `${row.agentName} ${row.branchName} ${row.monthLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (!sortKey) return list;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "operator":
          cmp = a.agentName.localeCompare(b.agentName);
          break;
        case "month":
          cmp = a.monthKey.localeCompare(b.monthKey);
          break;
        case "branch":
          cmp = a.branchName.localeCompare(b.branchName);
          break;
        case "commission": {
          const valA = a.statusKey === "PENDING" ? a.remaining : a.earned;
          const valB = b.statusKey === "PENDING" ? b.remaining : b.earned;
          cmp = valA - valB;
          break;
        }
        case "status":
          cmp = a.statusKey.localeCompare(b.statusKey);
          break;
      }
      return cmp * factor;
    });
  }, [search, statusFilter, summaryRows, sortKey, sortDir]);

  const sortedHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (history?.rows ?? []).filter((r) => {
      if (!q) return true;
      return `${r.agentName} ${r.method} ${r.reference ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    if (!historySortKey) return list;
    const factor = historySortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (historySortKey) {
        case "date":
          cmp =
            new Date(a.settledAt).getTime() - new Date(b.settledAt).getTime();
          break;
        case "operator":
          cmp = a.agentName.localeCompare(b.agentName);
          break;
        case "period":
          cmp = (a.periodFrom ?? "").localeCompare(b.periodFrom ?? "");
          break;
        case "amount":
          cmp = a.amount - b.amount;
          break;
        case "method":
          cmp = a.method.localeCompare(b.method);
          break;
      }
      return cmp * factor;
    });
  }, [history?.rows, search, historySortKey, historySortDir]);

  const activeListLength =
    viewMode === "summary" ? filteredSummary.length : sortedHistory.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedSummary = useMemo(
    () => filteredSummary.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredSummary, safePage, pageSize],
  );
  const pagedHistory = useMemo(
    () => sortedHistory.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedHistory, safePage, pageSize],
  );

  const selectedIds = useMemo(
    () =>
      viewMode === "summary"
        ? Object.keys(selectedSummaryMap)
        : Object.keys(selectedHistoryMap),
    [viewMode, selectedSummaryMap, selectedHistoryMap],
  );
  const visibleIds = useMemo(
    () =>
      viewMode === "summary"
        ? pagedSummary.map((r) => r.key)
        : pagedHistory.map((r) => r.id),
    [viewMode, pagedSummary, pagedHistory],
  );
  const allPageSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) =>
      viewMode === "summary"
        ? Boolean(selectedSummaryMap[id])
        : Boolean(selectedHistoryMap[id]),
    );
  const somePageSelected = visibleIds.some((id) =>
    viewMode === "summary"
      ? Boolean(selectedSummaryMap[id])
      : Boolean(selectedHistoryMap[id]),
  );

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

  function toggleRowSelection(
    key: string,
    row: OperatorSummaryRow | CommissionSettlement,
  ) {
    if (viewMode === "summary") {
      setSelectedSummaryMap((curr) => {
        if (curr[key]) {
          const next = { ...curr };
          delete next[key];
          return next;
        }
        return { ...curr, [key]: row as OperatorSummaryRow };
      });
    } else {
      setSelectedHistoryMap((curr) => {
        if (curr[key]) {
          const next = { ...curr };
          delete next[key];
          return next;
        }
        return { ...curr, [key]: row as CommissionSettlement };
      });
    }
  }

  function toggleAllPage() {
    if (viewMode === "summary") {
      setSelectedSummaryMap((curr) => {
        const next = { ...curr };
        if (allPageSelected) {
          for (const k of visibleIds) delete next[k];
        } else {
          for (const r of pagedSummary) next[r.key] = r;
        }
        return next;
      });
    } else {
      setSelectedHistoryMap((curr) => {
        const next = { ...curr };
        if (allPageSelected) {
          for (const k of visibleIds) delete next[k];
        } else {
          for (const r of pagedHistory) next[r.id] = r;
        }
        return next;
      });
    }
  }

  function markCalculationDirty() {
    previewRequestRef.current++;
    setPreview(null);
    setPayout("");
    setPreviewLoading(false);
    setModalError("");
  }

  async function recalculate(
    scope = settlementScope,
    nextMode = mode,
    nextValue = value,
  ) {
    if (!scope) return;
    const numericValue = Number(nextValue);
    if (
      nextValue.trim() === "" ||
      !Number.isFinite(numericValue) ||
      numericValue < 0 ||
      (nextMode === "PERCENTAGE" && numericValue > 100)
    ) {
      setModalError(
        nextMode === "PERCENTAGE"
          ? "Enter a percentage from 0 to 100."
          : "Enter a valid commission amount.",
      );
      return;
    }
    const requestId = ++previewRequestRef.current;
    setPreviewLoading(true);
    setModalError("");
    try {
      const quote = await previewCommission({
        agencyId: selectedAgency,
        branchId: scope.branchId || undefined,
        agentId: scope.agentId,
        from: scope.from,
        to: scope.to,
        timezone,
        mode: nextMode,
        value: numericValue,
      });
      if (requestId === previewRequestRef.current) {
        setPreview(quote);
        setPayout(quote.available.toFixed(2));
      }
    } catch (cause) {
      if (requestId === previewRequestRef.current) {
        setPreview(null);
        setModalError(
          cause instanceof Error
            ? cause.message
            : "Unable to preview commission",
        );
      }
    } finally {
      if (requestId === previewRequestRef.current) setPreviewLoading(false);
    }
  }

  async function beginSettlement(row: OperatorSummaryRow) {
    const scope = {
      agentId: row.agentId,
      branchId: row.branchId,
      from: row.from,
      to: row.to,
    };
    setSettlementScope(scope);
    const initialRevision = ++previewRequestRef.current;
    keyRef.current = crypto.randomUUID();
    setModalError("");
    setPreview(null);
    setPeriodReport(null);
    setMode("AMOUNT");
    setValue("");
    setOpenModal(true);
    try {
      const result = await getCommissionReport({
        agencyId: selectedAgency,
        branchId: scope.branchId || undefined,
        agentId: scope.agentId,
        from: scope.from,
        to: scope.to,
        page: 1,
        limit: 1,
        timezone,
      });
      setPeriodReport(result);
      if (initialRevision === previewRequestRef.current) {
        const initialValue = result.totals.earned.toFixed(2);
        setValue(initialValue);
        void recalculate(scope, "AMOUNT", initialValue);
      }
    } catch (cause) {
      setModalError(
        cause instanceof Error ? cause.message : "Unable to load period totals",
      );
    }
  }

  async function submitSettlement() {
    if (!preview || !settlementScope) return;
    const amount = Number(payout);
    if (
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > preview.available ||
      Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6 ||
      (amount === 0 && preview.adjustment === 0)
    ) {
      setModalError(
        "Enter a payout up to the available balance, or record a commission adjustment.",
      );
      return;
    }
    setSaving(true);
    setModalError("");
    try {
      const settled = await settleCommission({
        agencyId: selectedAgency,
        branchId: settlementScope.branchId || undefined,
        agentId: settlementScope.agentId,
        from: settlementScope.from,
        to: settlementScope.to,
        timezone,
        mode,
        value: Number(value),
        payoutAmount: amount,
        method,
        reference: reference.trim() || undefined,
        idempotencyKey: keyRef.current,
      });
      const agent = scopeAgents.find((a) => a.id === settlementScope.agentId);
      const agentDisplayName =
        settled.agentName ||
        (agent ? `${agent.firstName} ${agent.lastName}`.trim() : "Partner");
      setOpenModal(false);
      setReference("");
      setRecordedSuccess({
        agentName: agentDisplayName,
        amount,
      });
      await refresh();
      onSettled?.();
    } catch (cause) {
      setModalError(
        cause instanceof Error ? cause.message : "Unable to record settlement",
      );
    } finally {
      setSaving(false);
    }
  }

  async function exportSummary(
    filename: string,
    list: OperatorSummaryRow[],
    format: ExportFormat,
  ) {
    await downloadTable(
      filename,
      [
        { header: "Operator", values: list.map((r) => r.agentName) },
        { header: "Month", values: list.map((r) => r.monthLabel) },
        { header: "Branch", values: list.map((r) => r.branchName) },
        {
          header: "Commission",
          values: list.map((r) =>
            String(r.statusKey === "PENDING" ? r.remaining : r.earned),
          ),
        },
        {
          header: "Status",
          values: list.map((r) =>
            r.statusKey === "PENDING" ? "Pending" : "Settled",
          ),
        },
      ],
      format,
      todayIso(),
    );
  }

  async function exportHistory(
    filename: string,
    list: CommissionSettlement[],
    format: ExportFormat,
  ) {
    await downloadTable(
      filename,
      [
        {
          header: "Date",
          values: list.map((r) => formatShortDate(r.settledAt, locale)),
        },
        { header: "Operator", values: list.map((r) => r.agentName) },
        {
          header: "Period",
          values: list.map((r) =>
            r.legacy
              ? "Legacy payout"
              : `${formatShortDate(r.periodFrom, locale)} – ${formatShortDate(r.periodTo, locale)}`,
          ),
        },
        { header: "Amount", values: list.map((r) => String(r.amount)) },
        { header: "Method", values: list.map((r) => r.method) },
      ],
      format,
      todayIso(),
    );
  }

  async function handleExport(format: ExportFormat) {
    setDownloadOpen(false);
    setExporting(true);
    try {
      if (viewMode === "summary") {
        await exportSummary("Finance-Commissions", filteredSummary, format);
      } else {
        await exportHistory("Finance-Settlements", sortedHistory, format);
      }
    } finally {
      setExporting(false);
    }
  }

  async function handleExportSelected(format: ExportFormat) {
    if (selectedIds.length === 0) return;
    setExporting(true);
    try {
      if (viewMode === "summary") {
        await exportSummary(
          "Finance-Commissions-Selected",
          Object.values(selectedSummaryMap),
          format,
        );
      } else {
        await exportHistory(
          "Finance-Settlements-Selected",
          Object.values(selectedHistoryMap),
          format,
        );
      }
    } finally {
      setExporting(false);
    }
  }

  const settlementAgent = scopeAgents.find(
    (a) => a.id === settlementScope?.agentId,
  );

  // Screenshot 7: Settlement recorded success view
  if (recordedSuccess) {
    return (
      <div className="finance-success-screen" role="status">
        <span className="finance-success-check" aria-hidden="true">
          <Check size={28} />
        </span>
        <h2>
          <Translate text="Settlement recorded" />
        </h2>
        <p>
          {recordedSuccess.agentName} · {formatInr(recordedSuccess.amount)} ·{" "}
          <Translate text="Ledger entry created" />
        </p>
        <div className="finance-success-actions">
          <button
            type="button"
            className="finance-primary-pill"
            onClick={() => {
              setRecordedSuccess(null);
              onViewLedger?.();
            }}
          >
            <Translate text="View in ledger" />
          </button>
          <button
            type="button"
            className="finance-secondary-pill"
            onClick={() => setRecordedSuccess(null)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>
              <Translate text="Commission list" />
            </span>
          </button>
        </div>
      </div>
    );
  }

  const rangeStart = activeListLength === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, activeListLength);
  const hasAdvancedFilter = Boolean(
    customFrom || customTo || viewMode === "settled" || agencyId,
  );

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
            placeholder={t("Search operator or employee")}
            aria-label={t("Search operator or employee")}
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
        aria-label="Commission filters"
      >
        <CustomSelect
          className={`finance-dropdown ${selectedMonth && !customFrom && !customTo ? "is-active" : ""}`}
          aria-label={t("Month")}
          value={selectedMonth}
          onChange={(event) => {
            setCustomFrom("");
            setCustomTo("");
            setSelectedMonth(event.target.value);
            setPage(1);
          }}
        >
          {monthChips.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
          <option value="">{t("All months")}</option>
        </CustomSelect>

        {!selfOnly && scopeBranches.length > 0 && (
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
            {scopeBranches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </CustomSelect>
        )}

        <CustomSelect
          className={`finance-dropdown ${statusFilter ? "is-active" : ""}`}
          aria-label={t("Status")}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as "" | "PENDING" | "SETTLED");
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="PENDING">{t("Pending")}</option>
          <option value="SETTLED">{t("Settled")}</option>
        </CustomSelect>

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
          {user?.role === "SUPER_ADMIN" && (
            <label>
              <span>
                <Translate text="Agency" />
              </span>
              <CustomSelect
                value={agencyId}
                onChange={(event) => {
                  setAgencyId(event.target.value);
                  setBranchId("");
                }}
              >
                <option value="">{t("Select agency")}</option>
                {agencies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </CustomSelect>
            </label>
          )}
          <label>
            <span>
              <Translate text="From date" />
            </span>
            <input
              type="date"
              value={customFrom}
              onChange={(event) => {
                setCustomFrom(event.target.value);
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
              value={customTo}
              onChange={(event) => {
                setCustomTo(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>
              <Translate text="View" />
            </span>
            <CustomSelect
              value={viewMode}
              onChange={(event) => {
                setViewMode(event.target.value as "summary" | "settled");
                setSelectedSummaryMap({});
                setSelectedHistoryMap({});
                setPage(1);
              }}
            >
              <option value="summary">{t("Commission summary")}</option>
              <option value="settled">{t("Settlement history")}</option>
            </CustomSelect>
          </label>
        </div>
      )}

      <FinanceSelectionBar
        selectedCount={selectedIds.length}
        exporting={exporting}
        onExportSelected={(fmt) => void handleExportSelected(fmt)}
        onClearSelection={() => {
          setSelectedSummaryMap({});
          setSelectedHistoryMap({});
        }}
      />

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
              <Translate text="Loading commissions…" />
            </span>
          </div>
        ) : viewMode === "summary" ? (
          pagedSummary.length === 0 ? (
            <div className="finance-empty-state">
              <Tag size={24} aria-hidden="true" />
              <strong>
                <Translate text="No commissions found" />
              </strong>
              <span>
                <Translate text="Try switching months or clearing active filters." />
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
                          aria-label="Select all operators on page"
                          checked={allPageSelected}
                          onChange={toggleAllPage}
                        />
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "operator"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <FinanceSortButton
                          label="Operator"
                          columnKey="operator"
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
                          sortKey === "month"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <FinanceSortButton
                          label="Month"
                          columnKey="month"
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
                          label="Branch"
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
                          sortKey === "commission"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <FinanceSortButton
                          label="Commission"
                          columnKey="commission"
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
                      {canSettle && (
                        <th scope="col" className="is-right">
                          <span className="sr-only">Action</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {pagedSummary.map((row) => {
                      const isSelected = Boolean(selectedSummaryMap[row.key]);
                      return (
                        <tr
                          key={row.key}
                          className={isSelected ? "is-selected-row" : undefined}
                        >
                          <td className="finance-checkbox-col">
                            <input
                              type="checkbox"
                              className="finance-checkbox"
                              aria-label={`Select ${row.agentName}`}
                              checked={isSelected}
                              onChange={() => toggleRowSelection(row.key, row)}
                            />
                          </td>
                          <td>
                            {canSettle ? (
                              <button
                                type="button"
                                className="finance-pnr-btn"
                                onClick={() => void beginSettlement(row)}
                              >
                                {row.agentName}
                              </button>
                            ) : (
                              <strong>{row.agentName}</strong>
                            )}
                          </td>
                          <td>{row.monthLabel}</td>
                          <td>{row.branchName}</td>
                          <td>
                            {formatInr(
                              row.statusKey === "PENDING"
                                ? row.remaining
                                : row.earned,
                            )}
                          </td>
                          <td>
                            <span
                              className={`finance-status-pill ${row.statusKey === "PENDING" ? "is-pending" : "is-done"}`}
                            >
                              <Translate
                                text={
                                  row.statusKey === "PENDING"
                                    ? "Pending"
                                    : "Settled"
                                }
                              />
                            </span>
                          </td>
                          {canSettle && (
                            <td className="is-right">
                              <button
                                type="button"
                                className={`icon-action-btn ${row.statusKey === "PENDING" ? "is-restore" : "is-edit"}`}
                                title={
                                  row.statusKey === "PENDING"
                                    ? "Settle"
                                    : "Adjust"
                                }
                                aria-label={
                                  row.statusKey === "PENDING"
                                    ? "Settle"
                                    : "Adjust"
                                }
                                onClick={() => void beginSettlement(row)}
                              >
                                <Wallet size={15} aria-hidden="true" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="finance-mobile-list">
                {pagedSummary.map((row) => {
                  const isSelected = Boolean(selectedSummaryMap[row.key]);
                  return (
                    <div key={row.key} className="finance-mobile-card">
                      <div className="finance-mobile-card-row">
                        <input
                          type="checkbox"
                          className="finance-checkbox"
                          aria-label={`Select ${row.agentName}`}
                          checked={isSelected}
                          onChange={() => toggleRowSelection(row.key, row)}
                        />
                        <div className="finance-mobile-card-body">
                          <div className="finance-mobile-top">
                            <strong>{row.agentName}</strong>
                            <span
                              className={`finance-status-pill ${row.statusKey === "PENDING" ? "is-pending" : "is-done"}`}
                            >
                              <Translate
                                text={
                                  row.statusKey === "PENDING"
                                    ? "Pending"
                                    : "Settled"
                                }
                              />
                            </span>
                          </div>
                          <div className="finance-mobile-mid">
                            <span>
                              {row.monthLabel} · {row.branchName}
                            </span>
                            <strong>
                              {formatInr(
                                row.statusKey === "PENDING"
                                  ? row.remaining
                                  : row.earned,
                              )}
                            </strong>
                          </div>
                          {canSettle && (
                            <div className="finance-mobile-foot">
                              <span>{row.bookingCount} bookings</span>
                              <button
                                type="button"
                                className={`icon-action-btn ${row.statusKey === "PENDING" ? "is-restore" : "is-edit"}`}
                                title={
                                  row.statusKey === "PENDING"
                                    ? "Settle"
                                    : "Adjust"
                                }
                                aria-label={
                                  row.statusKey === "PENDING"
                                    ? "Settle"
                                    : "Adjust"
                                }
                                onClick={() => void beginSettlement(row)}
                              >
                                <Wallet size={15} aria-hidden="true" />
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
          )
        ) : (
          <div className="finance-table-scroll">
            <table className="finance-table">
              <thead>
                <tr>
                  <th scope="col" className="finance-checkbox-col">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      className="finance-checkbox"
                      aria-label="Select all settlements on page"
                      checked={allPageSelected}
                      onChange={toggleAllPage}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "date"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Date"
                      columnKey="date"
                      sortKey={historySortKey}
                      sortDir={historySortDir}
                      onToggle={(key) => {
                        const next = nextSortState(
                          historySortKey,
                          historySortDir,
                          key,
                        );
                        setHistorySortKey(next.key);
                        setHistorySortDir(next.dir);
                      }}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "operator"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Operator"
                      columnKey="operator"
                      sortKey={historySortKey}
                      sortDir={historySortDir}
                      onToggle={(key) => {
                        const next = nextSortState(
                          historySortKey,
                          historySortDir,
                          key,
                        );
                        setHistorySortKey(next.key);
                        setHistorySortDir(next.dir);
                      }}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "period"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Period"
                      columnKey="period"
                      sortKey={historySortKey}
                      sortDir={historySortDir}
                      onToggle={(key) => {
                        const next = nextSortState(
                          historySortKey,
                          historySortDir,
                          key,
                        );
                        setHistorySortKey(next.key);
                        setHistorySortDir(next.dir);
                      }}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "amount"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Amount"
                      columnKey="amount"
                      sortKey={historySortKey}
                      sortDir={historySortDir}
                      onToggle={(key) => {
                        const next = nextSortState(
                          historySortKey,
                          historySortDir,
                          key,
                        );
                        setHistorySortKey(next.key);
                        setHistorySortDir(next.dir);
                      }}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "method"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Method"
                      columnKey="method"
                      sortKey={historySortKey}
                      sortDir={historySortDir}
                      onToggle={(key) => {
                        const next = nextSortState(
                          historySortKey,
                          historySortDir,
                          key,
                        );
                        setHistorySortKey(next.key);
                        setHistorySortDir(next.dir);
                      }}
                    />
                  </th>
                  <th scope="col" className="is-right">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedHistory.map((r) => {
                  const isSelected = Boolean(selectedHistoryMap[r.id]);
                  return (
                    <tr
                      key={r.id}
                      className={isSelected ? "is-selected-row" : undefined}
                    >
                      <td className="finance-checkbox-col">
                        <input
                          type="checkbox"
                          className="finance-checkbox"
                          aria-label={`Select settlement ${r.agentName}`}
                          checked={isSelected}
                          onChange={() => toggleRowSelection(r.id, r)}
                        />
                      </td>
                      <td>{formatShortDate(r.settledAt, locale)}</td>
                      <td>
                        <strong>{r.agentName}</strong>
                      </td>
                      <td>
                        {r.legacy
                          ? t("Legacy payout")
                          : `${formatShortDate(r.periodFrom, locale)} – ${formatShortDate(r.periodTo, locale)}`}
                      </td>
                      <td>{formatInr(r.amount)}</td>
                      <td>{r.method.replaceAll("_", " ")}</td>
                      <td className="is-right">
                        <button
                          type="button"
                          className="icon-action-btn is-view"
                          title="Details"
                          aria-label="Details"
                          onClick={() => setSelectedSettlement(r)}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeListLength > 0 && (
        <div className="finance-pagination">
          <span className="finance-pagination-summary">
            {rangeStart}–{rangeEnd} / {activeListLength.toLocaleString(locale)}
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

      {openModal && (
        <div
          className="commission-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSettlement();
          }}
        >
          <section
            className="commission-modal commission-settlement-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="commission-modal-title"
            ref={modalRef}
            tabIndex={-1}
          >
            <header>
              <div className="commission-modal-heading">
                <div className="commission-modal-kicker">
                  <span className="commission-eyebrow">REVIEW & SETTLE</span>
                  <span className="commission-header-chip">
                    {formatShortDate(settlementScope?.from, locale)} –{" "}
                    {formatShortDate(settlementScope?.to, locale)}
                  </span>
                  <span className="commission-header-chip">
                    {periodReport?.totals.bookings ?? "…"} bookings
                  </span>
                </div>
                <h2 id="commission-modal-title">
                  Commission for{" "}
                  {settlementAgent
                    ? `${settlementAgent.firstName} ${settlementAgent.lastName}`.trim()
                    : "employee"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={closeSettlement}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </header>
            <div className="commission-modal-body">
              <section
                className="commission-modal-section"
                aria-label="Commission calculation"
              >
                <div className="commission-section-heading">
                  <h3>Set commission</h3>
                  <span>Choose a rule, then recalculate the payout.</span>
                </div>
                <div className="commission-rule-row">
                  <label>
                    Commission type
                    <CustomSelect
                      value={mode}
                      onChange={(e) => {
                        setMode(e.target.value as typeof mode);
                        markCalculationDirty();
                      }}
                    >
                      <option value="PERCENTAGE">
                        Percentage of eligible sales
                      </option>
                      <option value="AMOUNT">Manual total amount</option>
                    </CustomSelect>
                  </label>
                  <label>
                    {mode === "PERCENTAGE"
                      ? "Percentage (%)"
                      : "Commission amount (₹)"}
                    <input
                      type="number"
                      min="0"
                      max={mode === "PERCENTAGE" ? "100" : undefined}
                      step="0.01"
                      value={value}
                      onChange={(e) => {
                        setValue(e.target.value);
                        markCalculationDirty();
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="commission-recalculate"
                    disabled={previewLoading || !value.trim()}
                    onClick={() => void recalculate()}
                  >
                    <RefreshCw
                      size={15}
                      className={previewLoading ? "commission-spinning" : ""}
                    />{" "}
                    {previewLoading ? "Calculating…" : "Recalculate"}
                  </button>
                </div>
                <div className="commission-calculation">
                  <div>
                    <span>New earned commission</span>
                    <strong>{preview ? formatInr(preview.target) : "—"}</strong>
                  </div>
                  <div>
                    <span>Already paid on these bookings</span>
                    <strong>
                      {preview ? formatInr(preview.alreadyPaid) : "—"}
                    </strong>
                  </div>
                  <div className="total">
                    <span>Available to pay now</span>
                    <strong>
                      {preview ? formatInr(preview.available) : "—"}
                    </strong>
                  </div>
                </div>
              </section>
              <section
                className="commission-modal-section"
                aria-label="Payout details"
              >
                <h3>Payout details</h3>
                <div className="commission-modal-fields">
                  <label>
                    Payout now (₹)
                    <input
                      type="number"
                      min="0"
                      max={preview?.available}
                      step="0.01"
                      value={payout}
                      disabled={!preview}
                      onChange={(e) => setPayout(e.target.value)}
                    />
                  </label>
                  <label>
                    Payment method
                    <CustomSelect
                      value={method}
                      onChange={(e) =>
                        setMethod(e.target.value as typeof method)
                      }
                    >
                      <option value="BANK_TRANSFER">Bank transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD">Card</option>
                      <option value="OTHER">Other</option>
                    </CustomSelect>
                  </label>
                  <label className="wide">
                    Payment reference (optional)
                    <input
                      value={reference}
                      maxLength={200}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Transfer ID, voucher, or note"
                    />
                  </label>
                </div>
              </section>
              {modalError && (
                <p role="alert" className="commission-error">
                  {modalError}
                </p>
              )}
            </div>
            <footer>
              <button
                type="button"
                className="button button-secondary"
                onClick={closeSettlement}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={
                  saving ||
                  previewLoading ||
                  !preview ||
                  (preview.available <= 0 && preview.adjustment === 0)
                }
                onClick={() => void submitSettlement()}
              >
                {saving
                  ? "Recording…"
                  : Number(payout) === 0
                    ? "Record adjustment"
                    : `Record payout ${formatInr(payout)}`}
              </button>
            </footer>
          </section>
        </div>
      )}

      {selectedSettlement && (
        <div
          className="commission-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedSettlement(null);
          }}
        >
          <section
            className="commission-modal commission-detail"
            role="dialog"
            aria-modal="true"
            aria-labelledby="commission-detail-title"
            ref={detailRef}
            tabIndex={-1}
          >
            <header>
              <div>
                <span className="commission-eyebrow">SETTLEMENT RECORD</span>
                <h2 id="commission-detail-title">
                  {selectedSettlement.amount === 0
                    ? "Commission adjustment"
                    : `${formatInr(selectedSettlement.amount)} paid to ${selectedSettlement.agentName}`}
                </h2>
                <p>
                  {formatShortDate(selectedSettlement.settledAt, locale)} ·
                  Recorded by {selectedSettlement.recordedBy}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedSettlement(null)}
              >
                <X size={20} />
              </button>
            </header>
            <div className="commission-modal-body">
              <div className="commission-booking-details">
                <h3>Ledger log</h3>
                {selectedSettlement.ledgerEntries.length ? (
                  selectedSettlement.ledgerEntries.map((entry) => (
                    <div key={entry.id}>
                      <Link
                        href={`/dashboard/finance/vouchers/${encodeURIComponent(entry.id)}`}
                      >
                        {entry.type.replaceAll("_", " ")}
                      </Link>
                      <span>{formatInr(Math.abs(entry.amount))}</span>
                    </div>
                  ))
                ) : (
                  <p>
                    No payout voucher; this record only adjusted commission.
                  </p>
                )}
              </div>
            </div>
            <footer>
              <button
                type="button"
                className="button button-primary"
                onClick={() => setSelectedSettlement(null)}
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
