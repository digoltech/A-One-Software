"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  RefreshCw,
  Search,
  Tag,
  Wallet,
  X,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { TableSkeleton } from "../../ui/Skeleton";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { useModalFocus } from "../../ui/useModalFocus";
import { CustomSelect } from "../../ui/CustomSelect";
import { randomUuid } from "../../ui/random-id";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { PaymentMethodLogo } from "../booking/PaymentMethodLogo";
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
  bookingId?: string;
  pnr?: string;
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

type HistorySortKey =
  "date" | "operator" | "period" | "amount" | "method" | "branch";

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
  const [branchId, setBranchId] = useState("");
  const [agentFilterId, setAgentFilterId] = useState("");
  const visibleAgents = useMemo(
    () =>
      branchId
        ? scopeAgents.filter(
            (person) =>
              person.branchId === branchId ||
              Boolean(person.branchIds?.includes(branchId)),
          )
        : scopeAgents,
    [branchId, scopeAgents],
  );
  const [bookingStatusFilter, setBookingStatusFilter] = useState<
    "" | "CONFIRMED" | "CANCELLED" | "PENDING" | "SETTLED"
  >("");
  const [search, setSearch] = useState("");
  const [customFrom, setCustomFrom] = useState(monthChips[0].from);
  const [customTo, setCustomTo] = useState(monthChips[0].to);
  const [periodPreset, setPeriodPreset] = useState<
    "this" | "last" | "older" | "all"
  >("this");
  const [viewMode, setViewMode] = useState<"summary" | "settled">("summary");
  const [page, setPage] = useState(1);

  const [bookingSortKey, setBookingSortKey] = useState<
    | "date"
    | "pnr"
    | "branch"
    | "employee"
    | "collected"
    | "eligibleBase"
    | "earned"
    | "remaining"
    | "status"
  >("date");
  const [bookingSortDir, setBookingSortDir] = useState<SortDirection>("desc");

  const [sortKey] = useState<CommissionSortKey | null>(null);
  const [sortDir] = useState<SortDirection>("asc");
  const [historySortKey, setHistorySortKey] = useState<HistorySortKey | null>(
    null,
  );
  const [historySortDir, setHistorySortDir] = useState<SortDirection>("asc");
  const [selectedSummaryMap, setSelectedSummaryMap] = useState<
    Record<string, OperatorSummaryRow>
  >({});
  const [selectedBookingMap, setSelectedBookingMap] = useState<
    Record<string, (typeof pagedBookingRows)[number]>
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
  const [modalStep, setModalStep] = useState<1 | 2 | 3>(1);
  const [settlementScope, setSettlementScope] = useState<{
    agentId: string;
    branchId: string;
    bookingId?: string;
    pnr?: string;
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
  const [payoutDate, setPayoutDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [payoutNote, setPayoutNote] = useState("");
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

  const isMainAdmin =
    user?.role === "SUPER_ADMIN" ||
    ((user?.role === "AGENCY_ADMIN" || user?.role === "ADMIN") &&
      user?.roleScope !== "BRANCH");
  const canSettle =
    user?.role === "SUPER_ADMIN" ||
    (isMainAdmin && Boolean(user?.permissions.includes("finance:settlement")));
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
    const selectedId =
      user?.role === "SUPER_ADMIN"
        ? agencyId
        : user?.agencyId || (user?.id ? "default" : "");
    if (!selectedId) return;
    let active = true;
    void Promise.all([
      getBranches(selectedId).catch(() => []),
      getFinancePeople(selectedId).catch(() => []),
    ]).then(([b, a]) => {
      if (active) {
        setScopeBranches(b as Option[]);
        setScopeAgents(a as Person[]);
      }
    });
    return () => {
      active = false;
    };
  }, [selfOnly, user?.role, user?.agencyId, user?.id, agencyId]);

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
        agentId: selfOnly ? userId : agentFilterId || undefined,
        from: periodPreset === "all" ? undefined : customFrom || undefined,
        to: periodPreset === "all" ? undefined : customTo || undefined,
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
    agentFilterId,
    periodPreset,
    customFrom,
    customTo,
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
  }, [search, summaryRows, sortKey, sortDir]);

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
        case "branch": {
          const branchA =
            (a.branchNames ?? []).filter(Boolean).join(" ") ||
            a.branchName ||
            "";
          const branchB =
            (b.branchNames ?? []).filter(Boolean).join(" ") ||
            b.branchName ||
            "";
          cmp =
            branchA.localeCompare(branchB) ||
            (a.recordedBy ?? "").localeCompare(b.recordedBy ?? "");
          break;
        }
      }
      return cmp * factor;
    });
  }, [history?.rows, search, historySortKey, historySortDir]);

  const filteredBookingRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (report?.rows ?? []).filter((row) => {
      if (
        (bookingStatusFilter === "CONFIRMED" ||
          bookingStatusFilter === "CANCELLED") &&
        row.status !== bookingStatusFilter
      )
        return false;
      if (bookingStatusFilter === "PENDING" && row.remaining <= 0.01)
        return false;
      if (bookingStatusFilter === "SETTLED" && row.remaining > 0.01)
        return false;
      if (q) {
        const hay =
          `${row.pnr} ${row.agentName} ${row.branchName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const factor = bookingSortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (bookingSortKey) {
        case "date":
          cmp =
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case "pnr":
          cmp = a.pnr.localeCompare(b.pnr);
          break;
        case "branch":
          cmp =
            a.branchName.localeCompare(b.branchName) ||
            a.agentName.localeCompare(b.agentName);
          break;
        case "employee":
          cmp = a.agentName.localeCompare(b.agentName);
          break;
        case "collected":
          cmp = a.collected - b.collected;
          break;
        case "eligibleBase":
          cmp = a.eligibleBase - b.eligibleBase;
          break;
        case "earned":
          cmp = a.earned - b.earned;
          break;
        case "remaining":
          cmp = a.remaining - b.remaining;
          break;
        case "status": {
          const statusA =
            a.status === "CANCELLED"
              ? "Cancelled"
              : (a.earned > 0.01 || a.paid > 0.01) && a.remaining <= 0.01
                ? "Settled"
                : "Confirmed";
          const statusB =
            b.status === "CANCELLED"
              ? "Cancelled"
              : (b.earned > 0.01 || b.paid > 0.01) && b.remaining <= 0.01
                ? "Settled"
                : "Confirmed";
          cmp = statusA.localeCompare(statusB);
          break;
        }
      }
      return cmp * factor;
    });
  }, [
    report?.rows,
    bookingStatusFilter,
    search,
    bookingSortKey,
    bookingSortDir,
  ]);

  const activeListLength =
    viewMode === "summary" ? filteredBookingRows.length : sortedHistory.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedBookingRows = useMemo(
    () =>
      filteredBookingRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredBookingRows, safePage, pageSize],
  );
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
        ? Object.keys(selectedBookingMap)
        : Object.keys(selectedHistoryMap),
    [viewMode, selectedBookingMap, selectedHistoryMap],
  );
  const visibleIds = useMemo(
    () =>
      viewMode === "summary"
        ? pagedBookingRows.map((r) => r.id)
        : pagedHistory.map((r) => r.id),
    [viewMode, pagedBookingRows, pagedHistory],
  );
  const allPageSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) =>
      viewMode === "summary"
        ? Boolean(selectedBookingMap[id])
        : Boolean(selectedHistoryMap[id]),
    );
  const somePageSelected = visibleIds.some((id) =>
    viewMode === "summary"
      ? Boolean(selectedBookingMap[id])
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

  function toggleBookingSelection(row: (typeof pagedBookingRows)[number]) {
    setSelectedBookingMap((curr) => {
      if (curr[row.id]) {
        const next = { ...curr };
        delete next[row.id];
        return next;
      }
      return { ...curr, [row.id]: row };
    });
  }

  function toggleAllPage() {
    if (viewMode === "summary") {
      setSelectedBookingMap((curr) => {
        const next = { ...curr };
        if (allPageSelected) {
          for (const k of visibleIds) delete next[k];
        } else {
          for (const r of pagedBookingRows) next[r.id] = r;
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
        bookingId: scope.bookingId,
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
      bookingId: row.bookingId,
      pnr: row.pnr,
      from: row.from,
      to: row.to,
    };
    setSettlementScope(scope);
    const initialRevision = ++previewRequestRef.current;
    keyRef.current = randomUuid();
    setModalError("");
    setPreview(null);
    setPeriodReport(null);
    setMode("AMOUNT");
    setValue("");
    setModalStep(1);
    setOpenModal(true);
    try {
      const result = await getCommissionReport({
        agencyId: selectedAgency,
        branchId: scope.branchId || undefined,
        agentId: scope.agentId,
        bookingId: scope.bookingId,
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
      const referenceParts = [
        reference.trim(),
        payoutDate ? `Date: ${payoutDate}` : "",
        payoutNote.trim() ? `Note: ${payoutNote.trim()}` : "",
      ].filter(Boolean);
      const combinedReference = referenceParts.length
        ? referenceParts.join(" · ").slice(0, 200)
        : undefined;
      const settled = await settleCommission({
        agencyId: selectedAgency,
        branchId: settlementScope.branchId || undefined,
        agentId: settlementScope.agentId,
        bookingId: settlementScope.bookingId,
        from: settlementScope.from,
        to: settlementScope.to,
        timezone,
        mode,
        value: Number(value),
        payoutAmount: amount,
        method,
        reference: combinedReference,
        idempotencyKey: keyRef.current,
      });
      const agent = scopeAgents.find((a) => a.id === settlementScope.agentId);
      const agentDisplayName =
        settled.agentName ||
        (agent ? `${agent.firstName} ${agent.lastName}`.trim() : "Partner");
      setOpenModal(false);
      setReference("");
      setPayoutDate(new Date().toISOString().slice(0, 10));
      setPayoutNote("");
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
        const list = Object.values(selectedBookingMap);
        await downloadTable(
          "Finance-Commissions-Selected",
          [
            { header: "PNR", values: list.map((r) => r.pnr) },
            {
              header: "Date",
              values: list.map((r) => formatShortDate(r.createdAt, locale)),
            },
            { header: "Employee", values: list.map((r) => r.agentName) },
            { header: "Branch", values: list.map((r) => r.branchName) },
            {
              header: "Collected",
              values: list.map((r) => String(r.collected)),
            },
            {
              header: "Eligible sales",
              values: list.map((r) => String(r.eligibleBase)),
            },
            { header: "Earned", values: list.map((r) => String(r.earned)) },
            {
              header: "Remaining",
              values: list.map((r) => String(r.remaining)),
            },
          ],
          format,
          todayIso(),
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

  const totals = report?.totals;
  const allocatedSum = useMemo(
    () => (report?.rows ?? []).reduce((sum, r) => sum + r.earned, 0),
    [report?.rows],
  );

  const rangeStart = activeListLength === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, activeListLength);

  return (
    <div className="finance-hub">
      <div className="finance-commission-header">
        <div>
          <h2>
            <Translate text="Commission handling" />
          </h2>
          <p>
            <Translate text="Review booking earnings, settle an employee, and trace every payout." />
          </p>
        </div>
        <div className="finance-commission-header-actions">
          <button
            type="button"
            className="finance-secondary-pill"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw
              size={15}
              className={loading ? "spin" : undefined}
              aria-hidden="true"
            />
            <span>
              <Translate text="Refresh" />
            </span>
          </button>
          <div className="finance-download-wrap" ref={downloadRef}>
            <button
              type="button"
              className="finance-secondary-pill"
              disabled={exporting}
              aria-expanded={downloadOpen}
              onClick={() => setDownloadOpen((current) => !current)}
            >
              <Download size={15} aria-hidden="true" />
              <span>{exporting ? t("Downloading…") : t("Download")}</span>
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
      </div>

      <div className="finance-commission-kpi-grid">
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Bookings" />
          </span>
          <strong>{(totals?.bookings ?? 0).toLocaleString(locale)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Cancellations" />
          </span>
          <strong>{(totals?.cancellations ?? 0).toLocaleString(locale)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Gross bookings" />
          </span>
          <strong>{formatInr(totals?.gross ?? 0)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Collected" />
          </span>
          <strong>{formatInr(totals?.collected ?? 0)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Refunds" />
          </span>
          <strong>{formatInr(totals?.refunds ?? 0)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Eligible sales" />
          </span>
          <strong>{formatInr(totals?.eligibleBase ?? 0)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Earned" />
          </span>
          <strong>{formatInr(totals?.earned ?? 0)}</strong>
        </div>
        <div className="finance-commission-kpi-card">
          <span>
            <Translate text="Received in period" />
          </span>
          <strong>{formatInr(totals?.received ?? 0)}</strong>
        </div>
      </div>

      {(selfOnly || agentFilterId) && (
        <div className="finance-commission-balance">
          <Translate text="Employee ledger balance" />:{" "}
          <strong>{formatInr(report?.overallBalance ?? 0)}</strong> ·{" "}
          {formatInr(allocatedSum)}{" "}
          <Translate text="allocated to these bookings" />
        </div>
      )}

      <div className="finance-commission-viewbar">
        <div className="finance-chip-row" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "summary"}
            className={`finance-chip ${viewMode === "summary" ? "is-active" : ""}`}
            onClick={() => {
              setViewMode("summary");
              setSelectedHistoryMap({});
              setPage(1);
            }}
          >
            <Translate text="Booking report" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "settled"}
            className={`finance-chip ${viewMode === "settled" ? "is-active" : ""}`}
            onClick={() => {
              setViewMode("settled");
              setSelectedSummaryMap({});
              setPage(1);
            }}
          >
            <Translate text="Settled" />
          </button>
        </div>
        {canSettle &&
          (filteredSummary.length > 0 ||
            Boolean(agentFilterId || visibleAgents[0]?.id)) && (
            <button
              type="button"
              className="finance-primary-pill"
              onClick={() => {
                const firstTarget =
                  filteredSummary.find((r) => r.statusKey === "PENDING") ??
                  filteredSummary[0];
                if (firstTarget) {
                  void beginSettlement(firstTarget);
                } else if (agentFilterId || visibleAgents[0]?.id) {
                  void beginSettlement({
                    key: "manual",
                    agentId: agentFilterId || visibleAgents[0]!.id,
                    agentName:
                      visibleAgents.find((a) => a.id === agentFilterId)
                        ?.firstName ?? "Employee",
                    branchId: branchId || scopeBranches[0]?.id || "",
                    branchName:
                      scopeBranches.find((b) => b.id === branchId)?.name ??
                      "Branch",
                    monthKey: monthChips[0].id,
                    monthLabel: monthChips[0].label,
                    from: customFrom || monthChips[0].from,
                    to: customTo || monthChips[0].to,
                    earned: totals?.earned ?? 0,
                    paid: totals?.paid ?? 0,
                    remaining: Math.max(
                      0,
                      (totals?.earned ?? 0) - (totals?.paid ?? 0),
                    ),
                    statusKey: "PENDING",
                    bookingCount: totals?.bookings ?? 0,
                  });
                }
              }}
            >
              <Wallet size={15} aria-hidden="true" />
              <span>
                <Translate text="Settle commission" />
              </span>
            </button>
          )}
        {canSettle &&
          filteredBookingRows.length > 0 &&
          filteredBookingRows.every(
            (row) =>
              (row.earned > 0.01 || row.paid > 0.01) && row.remaining <= 0.01,
          ) && (
            <span className="finance-status-pill is-done">
              <Translate text="All settled" />
            </span>
          )}
      </div>

      <div className="finance-commission-filters">
        {user?.role === "SUPER_ADMIN" && (
          <label className="finance-commission-field">
            <span>
              <Translate text="Agency" />
            </span>
            <CustomSelect
              value={agencyId}
              onChange={(event) => {
                setAgencyId(event.target.value);
                setBranchId("");
                setAgentFilterId("");
                setSelectedSummaryMap({});
                setSelectedHistoryMap({});
                setPage(1);
              }}
            >
              <option value="">{t("Select agency")}</option>
              {agencies.map((agency) => (
                <option key={agency.id} value={agency.id}>
                  {agency.name}
                </option>
              ))}
            </CustomSelect>
          </label>
        )}
        <label className="finance-commission-field">
          <span>
            <Translate text="Date from" />
          </span>
          <input
            type="date"
            value={customFrom}
            onChange={(event) => {
              setCustomFrom(event.target.value);
              setPeriodPreset("this");
              setPage(1);
            }}
          />
        </label>
        <label className="finance-commission-field">
          <span>
            <Translate text="Date to" />
          </span>
          <input
            type="date"
            value={customTo}
            onChange={(event) => {
              setCustomTo(event.target.value);
              setPeriodPreset("this");
              setPage(1);
            }}
          />
        </label>
        {!selfOnly && scopeBranches.length > 0 && (
          <label className="finance-commission-field">
            <span>
              <Translate text="Branch" />
            </span>
            <CustomSelect
              value={branchId}
              onChange={(event) => {
                const nextBranchId = event.target.value;
                setBranchId(nextBranchId);
                if (
                  nextBranchId &&
                  agentFilterId &&
                  !scopeAgents.some(
                    (person) =>
                      person.id === agentFilterId &&
                      (person.branchId === nextBranchId ||
                        Boolean(person.branchIds?.includes(nextBranchId))),
                  )
                ) {
                  setAgentFilterId("");
                }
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
          </label>
        )}
        {!selfOnly && visibleAgents.length > 0 && (
          <label className="finance-commission-field">
            <span>
              <Translate text="Employee" />
            </span>
            <CustomSelect
              value={agentFilterId}
              onChange={(event) => {
                setAgentFilterId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All employees")}</option>
              {visibleAgents.map((person) => (
                <option key={person.id} value={person.id}>
                  {`${person.firstName} ${person.lastName}`.trim()}
                </option>
              ))}
            </CustomSelect>
          </label>
        )}
        <div
          className="finance-chip-row"
          role="group"
          aria-label="Period presets"
        >
          <button
            type="button"
            className={`finance-chip ${periodPreset === "this" ? "is-active" : ""}`}
            onClick={() => {
              setPeriodPreset("this");
              setCustomFrom(monthChips[0].from);
              setCustomTo(monthChips[0].to);
              setPage(1);
            }}
          >
            <Translate text="This month" />
          </button>
          <button
            type="button"
            className={`finance-chip ${periodPreset === "last" ? "is-active" : ""}`}
            onClick={() => {
              setPeriodPreset("last");
              setCustomFrom(monthChips[1].from);
              setCustomTo(monthChips[1].to);
              setPage(1);
            }}
          >
            <Translate text="Last month" />
          </button>
          <button
            type="button"
            className={`finance-chip ${periodPreset === "older" ? "is-active" : ""}`}
            onClick={() => {
              setPeriodPreset("older");
              setCustomFrom(monthChips[2].from);
              setCustomTo(monthChips[2].to);
              setPage(1);
            }}
          >
            {monthChips[2].label}
          </button>
          <button
            type="button"
            className={`finance-chip ${periodPreset === "all" ? "is-active" : ""}`}
            onClick={() => {
              setPeriodPreset("all");
              setCustomFrom("");
              setCustomTo("");
              setPage(1);
            }}
          >
            <Translate text="All time" />
          </button>
        </div>
      </div>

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
            placeholder={t("Search PNR")}
            aria-label={t("Search PNR")}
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

        <CustomSelect
          className={`finance-dropdown ${bookingStatusFilter ? "is-active" : ""}`}
          aria-label={t("Status")}
          value={bookingStatusFilter}
          onChange={(event) => {
            setBookingStatusFilter(
              event.target.value as
                "" | "CONFIRMED" | "CANCELLED" | "PENDING" | "SETTLED",
            );
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="CONFIRMED">{t("Confirmed")}</option>
          <option value="CANCELLED">{t("Cancelled")}</option>
          <option value="PENDING">{t("Pending")}</option>
          <option value="SETTLED">{t("Settled")}</option>
        </CustomSelect>

        <CustomSelect
          className="finance-dropdown"
          aria-label={t("Sort")}
          value={bookingSortKey}
          onChange={(event) =>
            setBookingSortKey(
              event.target.value as
                "date" | "pnr" | "branch" | "employee" | "earned" | "remaining",
            )
          }
        >
          <option value="date">{t("Date")}</option>
          <option value="pnr">PNR</option>
          <option value="branch">{t("Branch")}</option>
          <option value="employee">{t("Employee")}</option>
          <option value="earned">{t("Earned")}</option>
          <option value="remaining">{t("Remaining")}</option>
        </CustomSelect>
        <button
          type="button"
          className="finance-secondary-pill"
          onClick={() =>
            setBookingSortDir((d) => (d === "asc" ? "desc" : "asc"))
          }
        >
          {bookingSortDir === "asc" ? t("Ascending") : t("Descending")}
        </button>
      </div>
      <FinanceSelectionBar
        selectedCount={selectedIds.length}
        exporting={exporting}
        onExportSelected={(fmt) => void handleExportSelected(fmt)}
        onClearSelection={() => {
          setSelectedSummaryMap({});
          setSelectedBookingMap({});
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
          <TableSkeleton columns={6} rows={6} />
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
                          aria-label="Select all bookings on page"
                          checked={allPageSelected}
                          onChange={toggleAllPage}
                        />
                      </th>
                      {(
                        [
                          ["pnr", "PNR"],
                          ["date", "Date"],
                          ["employee", "Employee"],
                          ["branch", "Branch · Added by"],
                          ["collected", "Collected"],
                          ["eligibleBase", "Eligible sales"],
                          ["earned", "Earned"],
                          ["remaining", "Remaining"],
                          ["status", "Status"],
                        ] as const
                      ).map(([key, label]) => (
                        <th
                          key={key}
                          scope="col"
                          aria-sort={
                            bookingSortKey === key
                              ? bookingSortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <FinanceSortButton
                            label={label}
                            columnKey={key}
                            sortKey={bookingSortKey}
                            sortDir={bookingSortDir}
                            onToggle={(nextKey) => {
                              const next = nextSortState(
                                bookingSortKey,
                                bookingSortDir,
                                nextKey,
                              );
                              setBookingSortKey(next.key ?? "date");
                              setBookingSortDir(next.dir);
                            }}
                          />
                        </th>
                      ))}
                      {canSettle && (
                        <th scope="col" className="is-right">
                          <span className="sr-only">Action</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {pagedBookingRows.map((row) => {
                      const isSettled =
                        (row.earned > 0.01 || row.paid > 0.01) &&
                        row.remaining <= 0.01;
                      return (
                        <tr
                          key={row.id}
                          className={
                            selectedBookingMap[row.id]
                              ? "is-selected-row"
                              : undefined
                          }
                        >
                          <td className="finance-checkbox-col">
                            <input
                              type="checkbox"
                              className="finance-checkbox"
                              aria-label={`Select ${row.pnr}`}
                              checked={Boolean(selectedBookingMap[row.id])}
                              onChange={() => toggleBookingSelection(row)}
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
                          <td>{formatShortDate(row.createdAt, locale)}</td>
                          <td>
                            <strong>{row.agentName}</strong>
                          </td>
                          <td>
                            <RecordOwnershipCell
                              branchName={row.branchName}
                              addedBy={row.agentName}
                              actorLabel="Agent"
                            />
                          </td>
                          <td>{formatInr(row.collected)}</td>
                          <td>{formatInr(row.eligibleBase)}</td>
                          <td>{formatInr(row.earned)}</td>
                          <td>{formatInr(row.remaining)}</td>
                          <td>
                            <span
                              className={`finance-status-pill ${row.status === "CANCELLED" ? "is-muted" : isSettled ? "is-done" : "is-pending"}`}
                            >
                              <Translate
                                text={
                                  row.status === "CANCELLED"
                                    ? "Cancelled"
                                    : isSettled
                                      ? "Settled"
                                      : "Confirmed"
                                }
                              />
                            </span>
                          </td>
                          {canSettle && (
                            <td className="is-right">
                              <button
                                type="button"
                                className="commission-action"
                                title={isSettled ? "Adjust" : "Settle"}
                                aria-label={`${isSettled ? "Adjust" : "Settle"} commission for ${row.pnr}`}
                                onClick={() => {
                                  const bookingDate = row.createdAt.slice(
                                    0,
                                    10,
                                  );
                                  void beginSettlement({
                                    key: row.id,
                                    agentId: row.agentId,
                                    agentName: row.agentName,
                                    branchId: row.branchId,
                                    branchName: row.branchName,
                                    bookingId: row.id,
                                    pnr: row.pnr,
                                    monthKey: row.createdAt.slice(0, 7),
                                    monthLabel: formatMonthYear(
                                      row.createdAt,
                                      locale,
                                    ),
                                    from: bookingDate,
                                    to: bookingDate,
                                    earned: row.earned,
                                    paid: row.paid,
                                    remaining: row.remaining,
                                    statusKey:
                                      row.remaining > 0.01
                                        ? "PENDING"
                                        : "SETTLED",
                                    bookingCount: 1,
                                  });
                                }}
                              >
                                <Wallet size={14} aria-hidden="true" />
                                <span>
                                  <Translate
                                    text={isSettled ? "Adjust" : "Settle"}
                                  />
                                </span>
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
                          </div>
                          <div className="finance-mobile-kv">
                            <span>Period</span>
                            <strong>{row.monthLabel}</strong>
                          </div>
                          <div className="finance-mobile-kv">
                            <span>Branch</span>
                            <strong>{row.branchName}</strong>
                          </div>
                          <div className="finance-mobile-kv">
                            <span>Bookings</span>
                            <strong>{row.bookingCount}</strong>
                          </div>
                          <div className="finance-mobile-kv">
                            <span>
                              {row.statusKey === "PENDING"
                                ? "Remaining"
                                : "Earned"}
                            </span>
                            <strong>
                              {formatInr(
                                row.statusKey === "PENDING"
                                  ? row.remaining
                                  : row.earned,
                              )}
                            </strong>
                          </div>
                          <div className="finance-mobile-kv">
                            <span>Status</span>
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
                          {canSettle && (
                            <div className="finance-mobile-actions">
                              <button
                                type="button"
                                className={`finance-mobile-pill ${row.statusKey === "PENDING" ? "is-collect" : "is-voucher"}`}
                                onClick={() => void beginSettlement(row)}
                              >
                                {row.statusKey === "PENDING"
                                  ? "Settle"
                                  : "Adjust"}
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
                  <th
                    scope="col"
                    aria-sort={
                      historySortKey === "branch"
                        ? historySortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <FinanceSortButton
                      label="Branch · Added by"
                      columnKey="branch"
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
                      <td>
                        <RecordOwnershipCell
                          branchNames={r.branchNames}
                          branchName={r.branchName ?? t("All branches")}
                          addedBy={r.recordedBy}
                          actorLabel="Settled by"
                        />
                      </td>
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
            Showing {rangeStart}–{rangeEnd} of{" "}
            {activeListLength.toLocaleString(locale)}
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

      {recordedSuccess && (
        <div
          className="commission-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRecordedSuccess(null);
          }}
        >
          <section
            className="commission-modal"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: 460, position: "relative" }}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setRecordedSuccess(null)}
              style={{
                position: "absolute",
                top: 14,
                right: 14,
                width: 34,
                height: 34,
                borderRadius: 10,
                border: "1px solid var(--line, #e6dad7)",
                background: "var(--surface, #ffffff)",
                color: "var(--ink, #181414)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
            <div
              className="finance-success-screen"
              role="status"
              style={{ margin: 0, padding: "24px 16px" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span
                  key={`${recordedSuccess.agentName}-${recordedSuccess.amount}`}
                  className="commission-success-badge"
                  aria-hidden="true"
                >
                  <svg
                    className="commission-success-svg"
                    viewBox="0 0 52 52"
                    width="48"
                    height="48"
                  >
                    <circle
                      className="commission-success-circle"
                      cx="26"
                      cy="26"
                      r="24"
                      fill="none"
                    />
                    <path
                      className="commission-success-tick"
                      fill="none"
                      d="M14.1 27.2l7.1 7.2 16.7-16.8"
                    />
                  </svg>
                </span>
                <h2 style={{ margin: 0 }}>
                  <Translate text="Settlement recorded" />
                </h2>
              </div>
              <p>
                {recordedSuccess.agentName} ·{" "}
                {formatInr(recordedSuccess.amount)} ·{" "}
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
          </section>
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
                    {settlementScope?.pnr
                      ? `PNR ${settlementScope.pnr}`
                      : `${periodReport?.totals.bookings ?? "…"} bookings`}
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
            <div
              className="commission-steps"
              role="tablist"
              aria-label="Settlement steps"
            >
              <button
                type="button"
                role="tab"
                aria-selected={modalStep === 1}
                className={`commission-step-btn ${modalStep === 1 ? "is-active" : "is-done"}`}
                onClick={() => setModalStep(1)}
              >
                <span className="commission-step-num">1</span>
                <span>Booking summary</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalStep === 2}
                className={`commission-step-btn ${modalStep === 2 ? "is-active" : modalStep > 2 ? "is-done" : ""}`}
                onClick={() => setModalStep(2)}
              >
                <span className="commission-step-num">2</span>
                <span>Set commission</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalStep === 3}
                disabled={!preview}
                className={`commission-step-btn ${modalStep === 3 ? "is-active" : ""}`}
                onClick={() => {
                  if (preview) setModalStep(3);
                }}
              >
                <span className="commission-step-num">3</span>
                <span>Payout details</span>
              </button>
            </div>
            <div className="commission-modal-body">
              {modalStep === 1 && (
                <section
                  className="commission-modal-section"
                  aria-label="Booking summary"
                >
                  <h3>Booking summary</h3>
                  <div className="commission-modal-stats">
                    <div>
                      <span>Gross bookings</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.gross)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>GST</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.tax)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Collected</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.collected)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Eligible sales</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.eligibleBase)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Cancellation fees</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.cancellationFees)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Refunds</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.refunds)
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Settlement amount</span>
                      <strong>
                        {periodReport
                          ? formatInr(
                              Math.max(
                                0,
                                periodReport.totals.earned -
                                  periodReport.totals.paid,
                              ),
                            )
                          : "—"}
                      </strong>
                    </div>
                    <div
                      style={{
                        background: "#ecfdf5",
                        borderColor: "#bbf7d0",
                      }}
                    >
                      <span style={{ color: "#166534" }}>Total commission</span>
                      <strong style={{ color: "#15803d" }}>
                        {periodReport
                          ? formatInr(periodReport.totals.earned)
                          : "—"}
                      </strong>
                    </div>
                  </div>
                </section>
              )}
              {modalStep === 2 && (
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
                      style={{
                        height: 44,
                        padding: "0 18px",
                        borderRadius: 12,
                        border: "1px solid #dc2626",
                        background: "#fef2f2",
                        color: "#b91c1c",
                        fontWeight: 600,
                        fontSize: 13,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        cursor: "pointer",
                        alignSelf: "end",
                        whiteSpace: "nowrap",
                      }}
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
                      <span>Based on 5% commission</span>
                      <strong>
                        {periodReport
                          ? formatInr(periodReport.totals.earned)
                          : "—"}
                      </strong>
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
              )}
              {modalStep === 3 && (
                <section
                  className="commission-modal-section"
                  aria-label="Payout details"
                >
                  <h3>Payout details</h3>
                  <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: "var(--muted, #6b615f)",
                      }}
                    >
                      Payment method
                    </span>
                    <div
                      className="payment-method-grid"
                      role="group"
                      aria-label="Payment method"
                      style={{
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(120px, 1fr))",
                      }}
                    >
                      {(
                        [
                          { id: "BANK_TRANSFER", label: "Bank transfer" },
                          { id: "UPI", label: "UPI" },
                          { id: "CASH", label: "Cash" },
                          { id: "CARD", label: "Card" },
                          { id: "OTHER", label: "Other" },
                        ] as const
                      ).map(({ id: methodId, label }) => {
                        const selectedMethod = method === methodId;
                        return (
                          <button
                            key={methodId}
                            type="button"
                            aria-pressed={selectedMethod}
                            className={`payment-method-tile${selectedMethod ? " is-selected" : ""}`}
                            onClick={() => setMethod(methodId)}
                          >
                            <PaymentMethodLogo method={methodId} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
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
                      Payment date
                      <input
                        type="date"
                        value={payoutDate}
                        onChange={(e) => setPayoutDate(e.target.value)}
                      />
                    </label>
                    <label>
                      Payment reference (optional)
                      <input
                        value={reference}
                        maxLength={200}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="Transfer ID or voucher"
                      />
                    </label>
                    <label>
                      Note (optional)
                      <input
                        value={payoutNote}
                        maxLength={140}
                        onChange={(e) => setPayoutNote(e.target.value)}
                        placeholder="Add payout note"
                      />
                    </label>
                  </div>
                </section>
              )}
              <div
                className="commission-pay-highlight"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  padding: "14px 18px",
                  borderRadius: 14,
                  background:
                    "linear-gradient(90deg, #ecfdf5 0%, #f0fdf4 100%)",
                  border: "1px solid #bbf7d0",
                  marginTop: 12,
                }}
              >
                <span
                  style={{ fontSize: 13, fontWeight: 600, color: "#166534" }}
                >
                  Total earned
                </span>
                <strong
                  style={{ fontSize: 18, fontWeight: 700, color: "#15803d" }}
                >
                  {formatInr(
                    preview
                      ? preview.target
                      : (periodReport?.totals.earned ?? 0),
                  )}
                </strong>
              </div>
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
                onClick={() => {
                  if (modalStep === 1) closeSettlement();
                  else setModalStep((s) => (s === 3 ? 2 : 1));
                }}
                disabled={saving}
              >
                {modalStep === 1 ? "Cancel" : "Back"}
              </button>
              {modalStep === 1 && (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setModalStep(2)}
                >
                  Next: Set commission
                </button>
              )}
              {modalStep === 2 && (
                <button
                  type="button"
                  className="button button-primary"
                  disabled={!preview || previewLoading}
                  onClick={() => setModalStep(3)}
                >
                  Next: Payout details
                </button>
              )}
              {modalStep === 3 && (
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
              )}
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
