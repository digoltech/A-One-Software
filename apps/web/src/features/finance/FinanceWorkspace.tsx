"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CreditCard,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  Trash2,
} from "lucide-react";
import { Translate } from "../../i18n/Translate";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, useFormattingLocale } from "../../i18n/format-client";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";
import { Button } from "../../ui/Button";
import { CustomSelect } from "../../ui/CustomSelect";
import { Card } from "../../ui/Card";
import { Skeleton } from "../../ui/Skeleton";
import type { ExportFormat } from "../../ui/table-export";
import { cn } from "../../lib/utils";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getAgencies,
  getBookingDiscountCap,
  getBranches,
  getFinanceOverview,
  getFinancePeople,
  getFinanceReports,
  getFinanceSettings,
  saveBookingDiscountCap,
  saveFinanceSettings,
  type FinanceOverviewSummary,
} from "../auth/services/api-client";
import { FinancePaymentsPanel } from "./FinancePaymentsPanel";
import { FinanceLedgerPanel, type LedgerEntryRow } from "./FinanceLedgerPanel";
import {
  formatInr,
  formatInrCompact,
  monthBounds,
  todayIso,
} from "./finance-format";
import "../../styles/finance.css";
import "../../styles/finance-hub.css";

const CancellationRequests = dynamic(
  () =>
    import("./CancellationRequests").then((mod) => mod.CancellationRequests),
  { loading: () => <Skeleton className="h-64 w-full" />, ssr: false },
);

const CommissionWorkspace = dynamic(
  () => import("./CommissionWorkspace").then((mod) => mod.CommissionWorkspace),
  { loading: () => <Skeleton className="h-64 w-full" />, ssr: false },
);

type AgencyOption = { id: string; name: string };
type BranchOption = { id: string; name: string };
type AgentOption = {
  branchId?: string | null;
  branchIds?: string[];
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
};

type FinanceSettings = {
  gstRate: string;
  gstAfterDiscount: boolean;
  commissionType: "FIXED" | "PERCENTAGE";
  commissionValue: string;
  tiers: { hoursBeforeDeparture: string; feePercent: string }[];
};

const defaultSettings: FinanceSettings = {
  gstRate: "0",
  gstAfterDiscount: true,
  commissionType: "PERCENTAGE",
  commissionValue: "0",
  tiers: [],
};

type FinanceTab =
  | "overview"
  | "payments"
  | "cancellations"
  | "commission"
  | "ledger"
  | "policy";

const VALID_TABS: FinanceTab[] = [
  "overview",
  "payments",
  "cancellations",
  "commission",
  "ledger",
  "policy",
];

function normalizeTab(value?: string | null): FinanceTab {
  if (value === "reports") return "payments";
  if (value && VALID_TABS.includes(value as FinanceTab)) {
    return value as FinanceTab;
  }
  return "overview";
}

export function FinanceWorkspace({ initialTab }: { initialTab?: string } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const confirm = useConfirmation();

  const tabParam = searchParams.get("tab");
  const dueParam = searchParams.get("due");
  const tab: FinanceTab = normalizeTab(tabParam ?? initialTab);
  const [paymentsPeriodPreset, setPaymentsPeriodPreset] = useState<
    "" | "today" | "week" | "month"
  >("");
  const [paymentsDuePreset, setPaymentsDuePreset] = useState<
    "" | "due" | "paid"
  >(dueParam === "due" || dueParam === "paid" ? dueParam : "");
  const [prevDueParam, setPrevDueParam] = useState(dueParam);
  if (dueParam !== prevDueParam) {
    setPrevDueParam(dueParam);
    if (dueParam === "due" || dueParam === "paid") {
      setPaymentsDuePreset(dueParam);
    }
  }

  const [overview, setOverview] = useState<FinanceOverviewSummary | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [agencies, setAgencies] = useState<AgencyOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [agencyId, setAgencyId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [agentId, setAgentId] = useState("");

  // Ledger state (defaults to "month" matching Screenshot 5)
  const thisMonth = useMemo(() => monthBounds(0), []);
  const [datePreset, setDatePreset] = useState<
    "month" | "today" | "week" | "custom"
  >("month");
  const [from, setFrom] = useState(thisMonth.from);
  const [to, setTo] = useState(todayIso());
  const [ledger, setLedger] = useState<LedgerEntryRow[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [ledgerExportRequest, setLedgerExportRequest] = useState<{
    format: ExportFormat;
    seq: number;
  } | null>(null);

  // Policy state
  const [settings, setSettings] = useState<FinanceSettings>(defaultSettings);
  const [loadedSettingsAgency, setLoadedSettingsAgency] = useState<
    string | null
  >(null);
  const [settingsLoadError, setSettingsLoadError] = useState<{
    agencyId: string;
    message: string;
  } | null>(null);
  const [settingsRetry, setSettingsRetry] = useState(0);
  const [discountCapType, setDiscountCapType] = useState<
    "FIXED" | "PERCENTAGE"
  >("FIXED");
  const [discountCapValue, setDiscountCapValue] = useState("0");
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountCapReady, setDiscountCapReady] = useState(false);
  const [discountCapLoadError, setDiscountCapLoadError] = useState("");
  const [activePolicySection, setActivePolicySection] = useState<
    "tax" | "commission" | "cancellation" | "discount"
  >("tax");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const canSettings =
    user?.role === "SUPER_ADMIN" ||
    (user?.roleScope === "AGENCY" &&
      user?.permissions.includes("finance:settings"));
  const canCancellations = Boolean(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:cancel"),
  );
  const canViewCommission = Boolean(user && user.role !== "AGENT");
  const selectedPolicyAgencyId = user?.agencyId ?? agencyId;
  const policyReady = Boolean(
    selectedPolicyAgencyId && loadedSettingsAgency === selectedPolicyAgencyId,
  );
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

  function handleTabChange(nextTab: FinanceTab) {
    setError("");
    setMessage("");
    router.push(
      nextTab === "overview"
        ? "/dashboard/finance"
        : `/dashboard/finance?tab=${nextTab}`,
      { scroll: false },
    );
  }

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    void getAgencies()
      .then((rows) => setAgencies(rows as AgencyOption[]))
      .catch(() => setAgencies([]));
  }, [user?.role]);

  const optionAgencyId = user?.agencyId ?? agencyId;
  useEffect(() => {
    if (!optionAgencyId) {
      const timer = window.setTimeout(() => {
        setBranches([]);
        setAgents([]);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    let active = true;
    void Promise.all([
      getBranches(optionAgencyId),
      getFinancePeople(optionAgencyId),
    ])
      .then(([b, a]) => {
        if (active) {
          setBranches(b as BranchOption[]);
          setAgents(a as AgentOption[]);
        }
      })
      .catch(() => {
        if (active) {
          setBranches([]);
          setAgents([]);
        }
      });
    return () => {
      active = false;
    };
  }, [optionAgencyId]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await getFinanceOverview({
        ...(branchId ? { branchId } : {}),
        timezone,
      });
      setOverview(data);
    } catch {
      // keep existing cards gracefully
    } finally {
      setOverviewLoading(false);
    }
  }, [branchId, timezone]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadOverview(), 0);
    return () => window.clearTimeout(timer);
  }, [loadOverview]);

  const userRole = user?.role;
  const loadLedger = useCallback(async () => {
    if (tab !== "ledger") return;
    setLedgerLoading(true);
    setError("");
    try {
      const report = await getFinanceReports(
        from || undefined,
        to || undefined,
        {
          ...(userRole === "SUPER_ADMIN" && agencyId ? { agencyId } : {}),
          ...(branchId ? { branchId } : {}),
          ...(agentId ? { agentId } : {}),
        },
        { page: 1, limit: 20, timezone },
      );
      setLedger((report.ledger as unknown as LedgerEntryRow[]) ?? []);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load ledger entries"),
      );
    } finally {
      setLedgerLoading(false);
    }
  }, [tab, from, to, userRole, agencyId, branchId, agentId, timezone]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadLedger(), 0);
    return () => window.clearTimeout(timer);
  }, [loadLedger]);

  // Policy loading
  useEffect(() => {
    if (tab !== "policy" || !selectedPolicyAgencyId) return;
    let active = true;
    void getFinanceSettings(selectedPolicyAgencyId)
      .then((res) => {
        if (!active) return;
        const raw = res as {
          settings?: {
            gstRate?: number | string;
            gstAfterDiscount?: boolean;
            commissionType?: "FIXED" | "PERCENTAGE";
            commissionValue?: number | string;
          } | null;
          tiers?: {
            hoursBeforeDeparture: number | string;
            feePercent: number | string;
          }[];
        };
        setSettings({
          gstRate: String(raw.settings?.gstRate ?? "0"),
          gstAfterDiscount: raw.settings?.gstAfterDiscount ?? true,
          commissionType: raw.settings?.commissionType ?? "PERCENTAGE",
          commissionValue: String(raw.settings?.commissionValue ?? "0"),
          tiers: (raw.tiers ?? []).map((tier) => ({
            hoursBeforeDeparture: String(tier.hoursBeforeDeparture),
            feePercent: String(tier.feePercent),
          })),
        });
        setLoadedSettingsAgency(selectedPolicyAgencyId);
        setSettingsLoadError(null);
      })
      .catch((cause) => {
        if (!active) return;
        setSettingsLoadError({
          agencyId: selectedPolicyAgencyId,
          message:
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load finance policy"),
        });
      });
    return () => {
      active = false;
    };
  }, [tab, selectedPolicyAgencyId, settingsRetry]);

  useEffect(() => {
    if (tab !== "policy" || user?.role !== "AGENCY_ADMIN") return;
    let active = true;
    void getBookingDiscountCap()
      .then((cap) => {
        if (!active) return;
        setDiscountCapType(cap.type);
        setDiscountCapValue(String(cap.value));
        setDiscountEnabled(cap.enabled);
        setDiscountCapReady(true);
        setDiscountCapLoadError("");
      })
      .catch((cause) => {
        if (!active) return;
        setDiscountCapLoadError(
          cause instanceof Error
            ? cause.message
            : "Unable to load discount limit",
        );
      });
    return () => {
      active = false;
    };
  }, [tab, user?.role]);

  function handleDatePresetChange(
    preset: "month" | "today" | "week" | "custom",
  ) {
    setDatePreset(preset);
    if (preset === "today") {
      const today = todayIso();
      setFrom(today);
      setTo(today);
    } else if (preset === "week") {
      setFrom(todayIso(-6));
      setTo(todayIso());
    } else if (preset === "month") {
      setFrom(thisMonth.from);
      setTo(todayIso());
    }
  }

  async function act(
    operation: () => Promise<unknown>,
    success: string,
    confirmation?: ConfirmationOptions,
  ) {
    if (busy) return;
    if (
      !(await confirm(
        confirmation ?? {
          title: "Confirm action?",
          description: "Confirm to save these finance changes.",
          confirmLabel: "Confirm",
          destructive: false,
        },
      ))
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await operation();
      setMessage(success);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Finance action failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings() {
    if (!policyReady) return;
    const gst = Number(settings.gstRate);
    const commission = Number(settings.commissionValue);
    const tiers = settings.tiers.filter(
      (tier) => tier.hoursBeforeDeparture !== "" || tier.feePercent !== "",
    );
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      setError(localizeText("GST must be between 0% and 100%."));
      return;
    }
    if (
      !Number.isFinite(commission) ||
      commission < 0 ||
      (settings.commissionType === "PERCENTAGE" && commission > 100)
    ) {
      setError(
        localizeText(
          "Commission must be zero or greater, and a percentage cannot exceed 100%.",
        ),
      );
      return;
    }
    await act(
      () =>
        saveFinanceSettings({
          ...(user?.role === "SUPER_ADMIN" ? { agencyId } : {}),
          gstRate: gst,
          gstAfterDiscount: settings.gstAfterDiscount,
          commissionType: settings.commissionType,
          commissionValue: commission,
          tiers: tiers.map((tier) => ({
            hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
            feePercent: Number(tier.feePercent),
          })),
        }),
      "Finance policy saved",
    );
  }

  async function saveDiscountLimit() {
    const value = Number(discountCapValue);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (discountEnabled && value <= 0) ||
      (discountCapType === "PERCENTAGE" ? value > 100 : value > 100000)
    ) {
      setError(
        discountCapType === "PERCENTAGE"
          ? "Enter a discount limit above 0% and no more than 100%."
          : "Enter a discount limit above ₹0 and no more than ₹100,000.",
      );
      return;
    }
    await act(
      () =>
        saveBookingDiscountCap({
          type: discountCapType,
          value,
          enabled: discountEnabled,
        }),
      "Discount limit saved",
      {
        title: discountEnabled
          ? "Enable booking discounts?"
          : "Disable booking discounts?",
        description: discountEnabled
          ? `New bookings will allow discounts up to ${discountCapType === "PERCENTAGE" ? `${formatDecimal(value)}%` : formatInr(value)}.`
          : "Discounts will be unavailable for new bookings.",
        confirmLabel: "Save limit",
        destructive: false,
      },
    );
  }

  function addCancellationTier() {
    setSettings((prev) => ({
      ...prev,
      tiers: [...prev.tiers, { hoursBeforeDeparture: "24", feePercent: "25" }],
    }));
  }

  function updateCancellationTier(
    index: number,
    field: "hoursBeforeDeparture" | "feePercent",
    val: string,
  ) {
    setSettings((prev) => {
      const copy = [...prev.tiers];
      copy[index] = { ...copy[index], [field]: val };
      return { ...prev, tiers: copy };
    });
  }

  function removeCancellationTier(index: number) {
    setSettings((prev) => ({
      ...prev,
      tiers: prev.tiers.filter((_, i) => i !== index),
    }));
  }

  const subHeadingLabel =
    tab === "payments"
      ? "Payments"
      : tab === "cancellations"
        ? "Cancellations / Refunds"
        : tab === "commission"
          ? "Commission"
          : null;

  const segTabs: { id: FinanceTab; label: string }[] = [
    { id: "payments", label: "Payments" },
    ...(canCancellations
      ? [{ id: "cancellations" as const, label: "Cancellations / Refunds" }]
      : []),
    ...(canViewCommission
      ? [{ id: "commission" as const, label: "Commission" }]
      : []),
    { id: "ledger", label: "Ledger & reports" },
  ];

  return (
    <section className="finance-hub" aria-labelledby="finance-page-title">
      {/* Header matching Overview vs Sub-pages vs Ledger vs Policy */}
      {tab === "ledger" ? (
        <header className="finance-hub-header">
          <div className="finance-hub-header-left">
            <button
              type="button"
              className="finance-back-circle"
              aria-label="Back to finance overview"
              onClick={() => handleTabChange("overview")}
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 id="finance-page-title" className="finance-hub-title">
                <Translate text="Ledger & reports" />
              </h1>
              <p className="finance-hub-subtitle">
                <Translate text="Apply dates and filters" />
              </p>
            </div>
          </div>

          <div className="finance-download-wrap" ref={exportMenuRef}>
            <button
              type="button"
              className="icon-action-btn is-lg is-soft-brand"
              aria-expanded={exportMenuOpen}
              title="Export (Excel/PDF)"
              aria-label="Export (Excel/PDF)"
              onClick={() => setExportMenuOpen((c) => !c)}
            >
              <Download size={17} aria-hidden="true" />
            </button>
            {exportMenuOpen && (
              <div className="finance-download-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    setLedgerExportRequest((curr) => ({
                      format: "xlsx",
                      seq: (curr?.seq ?? 0) + 1,
                    }));
                  }}
                >
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    setLedgerExportRequest((curr) => ({
                      format: "pdf",
                      seq: (curr?.seq ?? 0) + 1,
                    }));
                  }}
                >
                  PDF (.pdf)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    setLedgerExportRequest((curr) => ({
                      format: "csv",
                      seq: (curr?.seq ?? 0) + 1,
                    }));
                  }}
                >
                  CSV (.csv)
                </button>
              </div>
            )}
          </div>
        </header>
      ) : tab === "policy" ? (
        <header className="finance-hub-header">
          <div className="finance-hub-header-left">
            <button
              type="button"
              className="finance-back-circle"
              aria-label="Back to finance overview"
              onClick={() => handleTabChange("overview")}
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 id="finance-page-title" className="finance-hub-title">
                <Translate text="Agency finance policy" />
              </h1>
              <p className="finance-hub-subtitle">
                <Translate text="Tax, commission, cancellation rules and booking discount limit" />
              </p>
            </div>
          </div>
        </header>
      ) : (
        <header className="finance-hub-header">
          <div>
            <h1 id="finance-page-title" className="finance-hub-title">
              <Translate text="Finance" />
            </h1>
            <p className="finance-hub-subtitle">
              {subHeadingLabel ? (
                <Translate text={subHeadingLabel} />
              ) : (
                <Translate text="Payments, refunds and commission from one place" />
              )}
            </p>
          </div>
          {canSettings && tab === "overview" && (
            <div className="finance-header-actions">
              <button
                type="button"
                className="finance-policy-link-btn"
                onClick={() => handleTabChange("policy")}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>
                  <Translate text="Policy & tax" />
                </span>
              </button>
            </div>
          )}
        </header>
      )}

      {/* Segmented pill nav shown on sub-pages (Screenshots 2-5) */}
      {tab !== "overview" && tab !== "policy" && (
        <nav
          className="finance-segmented-nav"
          role="tablist"
          aria-label="Finance sections"
        >
          {segTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`finance-seg-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => {
                if (item.id === "payments") {
                  setPaymentsPeriodPreset("");
                  setPaymentsDuePreset("");
                }
                handleTabChange(item.id);
              }}
            >
              <Translate text={item.label} />
            </button>
          ))}
        </nav>
      )}

      {message && (
        <div className="state-message" role="status">
          <strong>{message}</strong>
        </div>
      )}
      {error && (
        <div className="state-message state-error" role="alert">
          <strong>{error}</strong>
        </div>
      )}

      {/* SCREENSHOT 1: OVERVIEW */}
      {tab === "overview" && (
        <>
          <div className="finance-kpi-grid">
            <button
              type="button"
              className="finance-kpi-card is-dark"
              onClick={() => {
                setPaymentsPeriodPreset("today");
                setPaymentsDuePreset("");
                handleTabChange("payments");
              }}
            >
              <span className="finance-kpi-label">
                <Translate text="Today's payments" />
              </span>
              <strong className="finance-kpi-value">
                {overviewLoading
                  ? "…"
                  : formatInrCompact(
                      overview?.todayPaymentsAmount ?? 0,
                      locale,
                    )}
              </strong>
              <span className="finance-kpi-meta">
                {overview?.todayPaymentsCount ?? 0}{" "}
                <Translate text="bookings" />
              </span>
            </button>

            <button
              type="button"
              className="finance-kpi-card"
              onClick={() => {
                setPaymentsPeriodPreset("");
                setPaymentsDuePreset("due");
                handleTabChange("payments");
              }}
            >
              <span className="finance-kpi-label">
                <Translate text="Pending collections" />
                <span className="finance-kpi-period">
                  <Translate text="All time" />
                </span>
              </span>
              <strong className="finance-kpi-value">
                {overviewLoading
                  ? "…"
                  : formatInr(overview?.pendingCollectionsAmount ?? 0)}
              </strong>
              <span className="finance-kpi-meta">
                {overview?.pendingCollectionsCount ?? 0}{" "}
                <Translate text="bookings" />
              </span>
            </button>

            <button
              type="button"
              className="finance-kpi-card"
              onClick={() =>
                handleTabChange(canCancellations ? "cancellations" : "ledger")
              }
            >
              <span className="finance-kpi-label">
                <Translate text="Pending refunds" />
              </span>
              <strong className="finance-kpi-value">
                {overviewLoading
                  ? "…"
                  : formatInr(overview?.pendingRefundsAmount ?? 0)}
              </strong>
              <span className="finance-kpi-meta">
                {overview?.pendingRefundsCount ?? 0}{" "}
                <Translate text="requests" />
              </span>
            </button>
          </div>

          <div className="finance-nav-grid">
            <button
              type="button"
              className="finance-nav-card"
              onClick={() => {
                setPaymentsPeriodPreset("");
                setPaymentsDuePreset("");
                handleTabChange("payments");
              }}
            >
              <div className="finance-nav-card-top">
                <span className="finance-nav-icon is-green" aria-hidden="true">
                  <CreditCard size={20} />
                </span>
                <span
                  className="icon-action-btn is-lg is-soft-brand finance-nav-arrow"
                  aria-hidden="true"
                >
                  <ArrowRight size={17} />
                </span>
              </div>
              <div>
                <strong>
                  <Translate text="Payments" />
                </strong>
                <span>
                  <Translate text="Record booking payments and view dues" />
                </span>
              </div>
            </button>

            <button
              type="button"
              className="finance-nav-card"
              onClick={() =>
                handleTabChange(canCancellations ? "cancellations" : "payments")
              }
            >
              <div className="finance-nav-card-top">
                <span className="finance-nav-icon is-amber" aria-hidden="true">
                  <RotateCcw size={20} />
                </span>
                <span
                  className="icon-action-btn is-lg is-soft-brand finance-nav-arrow"
                  aria-hidden="true"
                >
                  <ArrowRight size={17} />
                </span>
              </div>
              <div>
                <strong>
                  <Translate text="Cancellations / Refunds" />
                </strong>
                <span>
                  <Translate text="View cancellation requests, approve or reject" />
                </span>
              </div>
            </button>

            {canViewCommission && (
              <button
                type="button"
                className="finance-nav-card"
                onClick={() => handleTabChange("commission")}
              >
                <div className="finance-nav-card-top">
                  <span className="finance-nav-icon is-blue" aria-hidden="true">
                    <Tag size={20} />
                  </span>
                  <span
                    className="icon-action-btn is-lg is-soft-brand finance-nav-arrow"
                    aria-hidden="true"
                  >
                    <ArrowRight size={17} />
                  </span>
                </div>
                <div>
                  <strong>
                    <Translate text="Commission" />
                  </strong>
                  <span>
                    <Translate text="View commission and settle payouts" />
                  </span>
                </div>
              </button>
            )}

            <button
              type="button"
              className="finance-nav-card"
              onClick={() => handleTabChange("ledger")}
            >
              <div className="finance-nav-card-top">
                <span className="finance-nav-icon is-red" aria-hidden="true">
                  <BarChart3 size={20} />
                </span>
                <span
                  className="icon-action-btn is-lg is-soft-brand finance-nav-arrow"
                  aria-hidden="true"
                >
                  <ArrowRight size={17} />
                </span>
              </div>
              <div>
                <strong>
                  <Translate text="Ledger & reports" />
                </strong>
                <span>
                  <Translate text="Filter by date and download reports" />
                </span>
              </div>
            </button>
          </div>
        </>
      )}

      {/* SCREENSHOT 2: PAYMENTS */}
      {tab === "payments" && (
        <FinancePaymentsPanel
          key={`${paymentsPeriodPreset}-${paymentsDuePreset}`}
          branches={branches}
          initialPeriod={paymentsPeriodPreset}
          initialDue={paymentsDuePreset}
          onPaymentRecorded={() => {
            void loadOverview();
          }}
        />
      )}

      {/* SCREENSHOT 3: CANCELLATIONS / REFUNDS */}
      {tab === "cancellations" && canCancellations && (
        <CancellationRequests
          branches={branches}
          onUpdated={() => {
            void loadOverview();
          }}
        />
      )}

      {/* SCREENSHOTS 4 & 7: COMMISSION */}
      {tab === "commission" &&
        (canViewCommission ? (
          <CommissionWorkspace
            agencies={agencies}
            branches={branches}
            agents={agents}
            onViewLedger={() => handleTabChange("ledger")}
            onSettled={() => {
              void loadOverview();
            }}
          />
        ) : (
          <div className="state-message state-error" role="alert">
            <Translate text="You do not have access to view commissions." />
          </div>
        ))}

      {/* SCREENSHOT 5: LEDGER & REPORTS */}
      {tab === "ledger" && (
        <FinanceLedgerPanel
          ledger={ledger}
          branches={branches}
          agents={agents}
          loading={ledgerLoading}
          from={from}
          to={to}
          branchId={branchId}
          agentId={agentId}
          datePreset={datePreset}
          onDatePresetChange={handleDatePresetChange}
          onFromChange={setFrom}
          onToChange={setTo}
          onBranchChange={setBranchId}
          onAgentChange={setAgentId}
          exportRequest={ledgerExportRequest}
        />
      )}

      {/* POLICY CONFIGURATION (preserved for admins) */}
      {tab === "policy" && canSettings && (
        <div className="finance-policy-workspace">
          <div className="finance-policy-top-bar">
            <div className="finance-policy-top-copy">
              <h2>
                <Translate text="Agency policy" />
              </h2>
              <p>
                <Translate text="Choose a section to review and update its rules." />
              </p>
            </div>
            <div className="finance-policy-top-actions">
              <Button
                onClick={() =>
                  void (activePolicySection === "discount"
                    ? saveDiscountLimit()
                    : saveSettings())
                }
                disabled={
                  busy ||
                  (activePolicySection === "discount"
                    ? !discountCapReady
                    : !policyReady)
                }
              >
                <Translate
                  text={
                    activePolicySection === "discount"
                      ? "Save discount limit"
                      : "Save policy changes"
                  }
                />
              </Button>
            </div>
          </div>

          {user?.role === "SUPER_ADMIN" && (
            <div className="finance-agency-picker-card">
              <label>
                <span>
                  <Translate text="Agency" />
                </span>
                <CustomSelect
                  value={agencyId}
                  onChange={(event) => setAgencyId(event.target.value)}
                >
                  <option value="">Select an agency</option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </CustomSelect>
              </label>
            </div>
          )}

          {selectedPolicyAgencyId &&
            !policyReady &&
            (settingsLoadError?.agencyId === selectedPolicyAgencyId ? (
              <div role="alert" className="state-message state-error">
                {settingsLoadError.message}{" "}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSettingsLoadError(null);
                    setSettingsRetry((value) => value + 1);
                  }}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <div role="status" className="state-message">
                Loading agency finance policies...
              </div>
            ))}

          <div hidden={!policyReady} className="finance-policy-layout">
            <div
              className="workspace-tabs finance-policy-tabs"
              role="tablist"
              aria-label="Policy sections"
            >
              {(
                [
                  { id: "tax", label: "Tax and GST" },
                  { id: "commission", label: "Agent commission" },
                  { id: "cancellation", label: "Cancellation" },
                  ...(user?.role === "AGENCY_ADMIN"
                    ? [
                        {
                          id: "discount" as const,
                          label: "Booking discounts",
                        },
                      ]
                    : []),
                ] as const
              ).map((section) => (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={activePolicySection === section.id}
                  onClick={() =>
                    setActivePolicySection(
                      section.id as
                        "tax" | "commission" | "cancellation" | "discount",
                    )
                  }
                >
                  <Translate text={section.label} />
                </button>
              ))}
            </div>

            <div className="finance-policy-section-content">
              {activePolicySection === "tax" && (
                <Card className="finance-panel finance-policy-card">
                  <div className="finance-policy-grid">
                    <div className="finance-policy-field">
                      <label htmlFor="policy-gst-rate">GST rate (%)</label>
                      <input
                        id="policy-gst-rate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={settings.gstRate}
                        onChange={(event) =>
                          setSettings({
                            ...settings,
                            gstRate: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="finance-policy-field">
                      <label htmlFor="policy-gst-basis">
                        GST calculation basis
                      </label>
                      <CustomSelect
                        id="policy-gst-basis"
                        value={String(settings.gstAfterDiscount)}
                        onChange={(event) =>
                          setSettings({
                            ...settings,
                            gstAfterDiscount: event.target.value === "true",
                          })
                        }
                      >
                        <option value="true">After discount</option>
                        <option value="false">Before discount</option>
                      </CustomSelect>
                    </div>
                  </div>
                </Card>
              )}

              {activePolicySection === "commission" && (
                <Card className="finance-panel finance-policy-card">
                  <div className="finance-policy-grid">
                    <div className="finance-policy-field">
                      <label htmlFor="policy-commission-model">
                        Commission model
                      </label>
                      <CustomSelect
                        id="policy-commission-model"
                        value={settings.commissionType}
                        onChange={(event) =>
                          setSettings({
                            ...settings,
                            commissionType: event.target
                              .value as FinanceSettings["commissionType"],
                          })
                        }
                      >
                        <option value="PERCENTAGE">Percentage of fare</option>
                        <option value="FIXED">Fixed amount per seat</option>
                      </CustomSelect>
                    </div>
                    <div className="finance-policy-field">
                      <label htmlFor="policy-commission-value">
                        {settings.commissionType === "PERCENTAGE"
                          ? "Commission rate (%)"
                          : "Commission amount (₹ per seat)"}
                      </label>
                      <input
                        id="policy-commission-value"
                        type="number"
                        min="0"
                        max={
                          settings.commissionType === "PERCENTAGE" ? 100 : 10000
                        }
                        step="0.01"
                        value={settings.commissionValue}
                        onChange={(event) =>
                          setSettings({
                            ...settings,
                            commissionValue: event.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                </Card>
              )}

              {activePolicySection === "cancellation" && (
                <Card className="finance-panel finance-policy-card">
                  <div className="finance-tiers-container">
                    <div className="finance-tiers-list">
                      {settings.tiers.map((tier, index) => (
                        <div key={index} className="finance-tier-item">
                          <input
                            type="number"
                            min="0"
                            max="720"
                            step="1"
                            value={tier.hoursBeforeDeparture}
                            onChange={(event) =>
                              updateCancellationTier(
                                index,
                                "hoursBeforeDeparture",
                                event.target.value,
                              )
                            }
                          />
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={tier.feePercent}
                            onChange={(event) =>
                              updateCancellationTier(
                                index,
                                "feePercent",
                                event.target.value,
                              )
                            }
                          />
                          <button
                            type="button"
                            className="finance-tier-remove"
                            onClick={() => removeCancellationTier(index)}
                            aria-label="Remove window"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="finance-tiers-toolbar">
                      <Button variant="secondary" onClick={addCancellationTier}>
                        Add window
                      </Button>
                    </div>
                  </div>
                </Card>
              )}

              {activePolicySection === "discount" &&
                user?.role === "AGENCY_ADMIN" && (
                  <Card className="finance-panel finance-policy-card">
                    {discountCapLoadError ? (
                      <p role="alert">{discountCapLoadError}</p>
                    ) : (
                      <div className="finance-policy-grid">
                        <label
                          className={cn(
                            "finance-discount-toggle",
                            discountEnabled && "is-enabled",
                          )}
                        >
                          <span>
                            <strong>Allow booking discounts</strong>
                          </span>
                          <input
                            type="checkbox"
                            checked={discountEnabled}
                            disabled={!discountCapReady}
                            onChange={(event) =>
                              setDiscountEnabled(event.target.checked)
                            }
                          />
                        </label>
                        <div className="finance-policy-field">
                          <label htmlFor="policy-discount-type">
                            Discount limit type
                          </label>
                          <CustomSelect
                            id="policy-discount-type"
                            value={discountCapType}
                            disabled={!discountCapReady}
                            onChange={(event) =>
                              setDiscountCapType(
                                event.target.value as "FIXED" | "PERCENTAGE",
                              )
                            }
                          >
                            <option value="FIXED">
                              Fixed amount per booking
                            </option>
                            <option value="PERCENTAGE">
                              Percentage of fare
                            </option>
                          </CustomSelect>
                        </div>
                        <div className="finance-policy-field">
                          <label htmlFor="policy-discount-value">
                            Maximum discount
                          </label>
                          <input
                            id="policy-discount-value"
                            type="number"
                            min={discountEnabled ? "0.01" : "0"}
                            max={
                              discountCapType === "PERCENTAGE" ? 100 : 100000
                            }
                            step="0.01"
                            value={discountCapValue}
                            disabled={!discountCapReady || !discountEnabled}
                            onChange={(event) =>
                              setDiscountCapValue(event.target.value)
                            }
                          />
                        </div>
                      </div>
                    )}
                  </Card>
                )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
