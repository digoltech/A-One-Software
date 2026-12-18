"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BusFront,
  Download,
  Eye,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteTransportRecord,
  getBuses,
  getDeletionPreview,
  getDrivers,
  getOperators,
  restoreTransportRecord,
  type Bus,
  type Operator,
} from "../auth/services/api-client";
import {
  RecordVisibilitySelect,
  type RecordVisibility,
} from "../../ui/RecordVisibilitySelect";
import { DraftsTable } from "../../ui/DraftsTable";
import {
  deleteEntityDraft,
  loadEntityDrafts,
  type EntityDraft,
} from "../../ui/entity-drafts";
import { useAuth } from "../auth/components/AuthProvider";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { busTypeLabel } from "./fleet-formatters";
import "../../styles/fleet-hub.css";

type BusSortId =
  "busNumber" | "busType" | "totalSeats" | "branch" | "status" | "updatedAt";

const PAGE_SIZE = 15;

function SteeringIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.2" />
      <path d="M3.5 10.5h6.5M14 10.5h6.5M12 14.2V21" />
    </svg>
  );
}

export function BusesHubView() {
  const t = useTranslations();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const branchParam = searchParams.get("branchId") ?? "";
  const confirm = useConfirmation();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();

  const [rows, setRows] = useState<Bus[]>([]);
  const [totalBuses, setTotalBuses] = useState(0);
  const [totalDrivers, setTotalDrivers] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [operatorFilter, setOperatorFilter] = useState("");
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [busDrafts, setBusDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState(branchParam);
  const [prevBranchParam, setPrevBranchParam] = useState(branchParam);
  if (prevBranchParam !== branchParam) {
    setPrevBranchParam(branchParam);
    setBranchFilter(branchParam);
    setPage(1);
  }
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: BusSortId;
    direction: "asc" | "desc";
  }>({
    id: "updatedAt",
    direction: "desc",
  });

  const [operators, setOperators] = useState<Operator[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const canCreateBus =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("bus:create"));
  const canDeleteBus =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("bus:delete"));

  useEffect(() => {
    let active = true;
    void Promise.all([
      getOperators({ limit: "100" }).catch(() => ({ data: [] as Operator[] })),
      getDrivers({ limit: "1" }).catch(() => ({ meta: { total: 0 } })),
    ]).then(([opRes, driverRes]) => {
      if (!active) return;
      setOperators(opRes.data);
      setTotalDrivers(driverRes.meta.total);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        downloadMenuOpen &&
        downloadRef.current &&
        !downloadRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        selectedMenuOpen &&
        selectedDownloadRef.current &&
        !selectedDownloadRef.current.contains(event.target as Node)
      ) {
        setSelectedMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [downloadMenuOpen, selectedMenuOpen]);

  const loadBuses = useCallback(async () => {
    setBusDrafts(loadEntityDrafts("buses"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await getBuses({
        page: String(page),
        limit: String(PAGE_SIZE),
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        busType: typeFilter || undefined,
        operatorId: operatorFilter || undefined,
        branchId: branchFilter || undefined,
        visibility,
        sortBy: sort.id,
        sortDirection: sort.direction,
      });
      setRows(result.data);
      setTotalBuses(result.meta.total);
      setPages(result.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load buses");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    search,
    statusFilter,
    typeFilter,
    operatorFilter,
    branchFilter,
    visibility,
    sort,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBuses();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadBuses]);

  const selectedRecords = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return rows.filter((row) => selectedSet.has(row.id));
  }, [rows, selectedIds]);

  const allOnPageSelected =
    rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));
  const someOnPageSelected =
    rows.some((row) => selectedIds.includes(row.id)) && !allOnPageSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someOnPageSelected;
    }
  }, [someOnPageSelected]);

  const hasAdvancedFilter = Boolean(operatorFilter || branchFilter);
  const hasAnyFilter = Boolean(
    search.trim() || statusFilter || typeFilter || hasAdvancedFilter,
  );

  function toggleSort(columnId: Exclude<BusSortId, "updatedAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<BusSortId, "updatedAt">) {
    if (sort.id !== columnId)
      return <ArrowUpDown size={13} aria-hidden="true" />;
    return sort.direction === "asc" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function toggleSelectAllOnPage() {
    const pageIds = rows.map((row) => row.id);
    if (allOnPageSelected) {
      setSelectedIds((current) =>
        current.filter((id) => !pageIds.includes(id)),
      );
      return;
    }
    setSelectedIds((current) => [...new Set([...current, ...pageIds])]);
  }

  function clearAllFilters() {
    setSearch("");
    setStatusFilter("");
    setTypeFilter("");
    setOperatorFilter("");
    setBranchFilter("");
    setPage(1);
  }

  async function buildAndExport(
    records: Bus[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Buses",
      [
        { header: "Bus number", values: records.map((b) => b.busNumber) },
        {
          header: "Type",
          values: records.map(
            (b) => `${busTypeLabel(b)} ${b.totalSeats} seats`,
          ),
        },
        { header: "AC", values: records.map((b) => b.climate) },
        {
          header: "Driver",
          values: records.map((b) => b.assignedDriver?.name ?? "—"),
        },
        {
          header: "Operator",
          values: records.map(
            (b) => b.operator?.name ?? b.operatorName ?? "Self",
          ),
        },
        {
          header: "Status",
          values: records.map((b) =>
            b.status === "ACTIVE" ? "Active" : "In maintenance",
          ),
        },
      ],
      format,
      suffix,
    );
  }

  async function handleExportFiltered(format: ExportFormat) {
    setDownloadMenuOpen(false);
    setExporting(true);
    try {
      const collected: Bus[] = [];
      let nextPage = 1;
      let totalPagesToFetch = 1;
      do {
        const res = await getBuses({
          page: String(nextPage),
          limit: "50",
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          busType: typeFilter || undefined,
          operatorId: operatorFilter || undefined,
          branchId: branchFilter || undefined,
          sortBy: sort.id,
          sortDirection: sort.direction,
        });
        collected.push(...res.data);
        totalPagesToFetch = res.meta.totalPages;
        nextPage += 1;
      } while (nextPage <= totalPagesToFetch && nextPage <= 20);
      await buildAndExport(
        collected,
        format,
        hasAnyFilter ? "filtered" : "all",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to export buses",
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleExportSelected(format: ExportFormat) {
    setSelectedMenuOpen(false);
    if (selectedRecords.length === 0) return;
    setExporting(true);
    try {
      await buildAndExport(selectedRecords, format, "selected");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to export selected buses",
      );
    } finally {
      setExporting(false);
    }
  }

  async function confirmBulkDelete() {
    if (selectedRecords.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    setError("");
    try {
      for (const item of selectedRecords) {
        const preview = await getDeletionPreview("buses", item.id);
        await deleteTransportRecord("buses", item.id, preview.version);
      }
      setSelectedIds([]);
      await loadBuses();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected buses",
      );
      await loadBuses();
    } finally {
      setConfirmBulkOpen(false);
      setBulkDeleting(false);
    }
  }

  async function handleDeleteSingleBus(bus: Bus) {
    if (bulkDeleting) return;
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: bus.busNumber,
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      const preview = await getDeletionPreview("buses", bus.id);
      await deleteTransportRecord("buses", bus.id, preview.version);
      setSelectedIds((prev) => prev.filter((id) => id !== bus.id));
      await loadBuses();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove bus");
    } finally {
      setBulkDeleting(false);
    }
  }

  const startIndex = totalBuses === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(totalBuses, page * PAGE_SIZE);
  const pageNumbers = Array.from({ length: Math.min(pages, 7) }, (_, i) => {
    if (pages <= 7) return i + 1;
    if (page <= 4) return i + 1;
    if (page >= pages - 3) return pages - 6 + i;
    return page - 3 + i;
  });

  return (
    <div className="fleet-shell">
      <div className="fleet-header-row">
        <div className="fleet-title-group">
          <h1>{t("Buses & Drivers")}</h1>
          <p className="fleet-subtitle">
            {totalBuses} {totalBuses === 1 ? t("bus") : t("buses")} ·{" "}
            {totalDrivers} {totalDrivers === 1 ? t("driver") : t("drivers")}
          </p>
        </div>

        <div className="fleet-header-actions">
          <Link href="/dashboard/drivers" className="fleet-outline-pill">
            <SteeringIcon />
            <span>{t("Drivers")}</span>
          </Link>
          {canCreateBus && (
            <Link href="/dashboard/buses/new" className="fleet-primary-pill">
              <Plus size={16} aria-hidden="true" />
              <span>{t("New bus")}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="fleet-toolbar">
        <div className="fleet-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="fleet-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search bus number")}
            aria-label={t("Search bus number")}
          />
          {search && (
            <button
              type="button"
              className="fleet-search-clear"
              aria-label={t("Clear")}
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="fleet-download-wrap" ref={downloadRef}>
          <button
            type="button"
            className="icon-action-btn is-lg is-soft-brand"
            disabled={exporting}
            aria-expanded={downloadMenuOpen}
            aria-label={exporting ? t("Exporting…") : t("Download")}
            title={exporting ? t("Exporting…") : t("Download")}
            onClick={() => setDownloadMenuOpen((open) => !open)}
          >
            {exporting ? (
              <LoaderCircle size={17} className="spin" aria-hidden="true" />
            ) : (
              <Download size={17} aria-hidden="true" />
            )}
          </button>
          {downloadMenuOpen && (
            <div className="fleet-download-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExportFiltered("csv")}
              >
                CSV (.csv)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExportFiltered("xlsx")}
              >
                Excel (.xlsx)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExportFiltered("pdf")}
              >
                PDF (.pdf)
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="fleet-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="fleet-dropdown"
          value={visibility}
          draftCount={busDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Status")}
          className={`fleet-dropdown ${statusFilter ? "is-active" : ""}`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="INACTIVE">{t("In maintenance")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("Type")}
          className={`fleet-dropdown ${typeFilter ? "is-active" : ""}`}
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("Type: All")}</option>
          <option value="SEATER">{t("Seater")}</option>
          <option value="SLEEPER">{t("Sleeper")}</option>
          <option value="SEATER_SLEEPER">{t("Seater / Sleeper")}</option>
        </CustomSelect>

        <button
          type="button"
          className={`icon-action-btn is-lg ${moreOpen || hasAdvancedFilter ? "is-active" : ""}`}
          aria-expanded={moreOpen}
          aria-label={t("Filter")}
          title={t("Filter")}
          style={{ marginLeft: "auto" }}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {moreOpen && (
        <div className="fleet-advanced-filters">
          <label>
            <span>{t("Operator")}</span>
            <CustomSelect
              value={operatorFilter}
              onChange={(event) => {
                setOperatorFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All operators")}</option>
              <option value="self">{t("Self (Agency owned)")}</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          <label>
            <span>{t("Branch")}</span>
            <CustomSelect
              value={branchFilter}
              onChange={(event) => {
                setBranchFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All branches")}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          {hasAnyFilter && (
            <button
              type="button"
              className="fleet-reset-btn"
              onClick={clearAllFilters}
            >
              {t("Clear filters")}
            </button>
          )}
        </div>
      )}

      <div
        className="fleet-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`fleet-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="fleet-bulk-actions">
          <div className="fleet-bulk-wrap" ref={selectedDownloadRef}>
            <button
              type="button"
              className="icon-action-btn"
              disabled={selectedIds.length === 0 || exporting}
              aria-expanded={selectedMenuOpen}
              aria-label={t("Download selected")}
              title={t("Download selected")}
              onClick={() => setSelectedMenuOpen((open) => !open)}
            >
              <Download size={15} aria-hidden="true" />
            </button>
            {selectedMenuOpen && selectedIds.length > 0 && (
              <div className="fleet-download-menu" role="menu">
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

          {canDeleteBus && (
            <button
              type="button"
              className="icon-action-btn is-danger"
              disabled={selectedIds.length === 0 || bulkDeleting}
              aria-label={t("Delete")}
              title={t("Delete")}
              onClick={() => setConfirmBulkOpen(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="icon-action-btn"
            disabled={selectedIds.length === 0}
            aria-label={t("Clear selection")}
            title={t("Clear selection")}
            onClick={() => setSelectedIds([])}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      <div className="fleet-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={busDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/buses/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Bus number", secondary: "Details" }}
            emptyTitle="No bus drafts"
            emptyDescription="Unfinished buses you leave before saving will appear here."
            emptyIcon={<BusFront size={24} aria-hidden="true" />}
            tableClassName="fleet-table"
            scrollClassName="fleet-table-scroll"
            emptyClassName="fleet-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("buses", id);
              setBusDrafts(loadEntityDrafts("buses"));
            }}
          />
        ) : loading ? (
          <div className="fleet-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="fleet-empty">
            <BusFront size={24} aria-hidden="true" />
            <strong>{t("No buses found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another bus number.")
                : t("Add your first bus to start managing your fleet.")}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="fleet-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="fleet-table-scroll">
              <table className="fleet-table">
                <thead>
                  <tr>
                    <th className="fleet-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="fleet-checkbox"
                        checked={allOnPageSelected}
                        aria-label={t("Select all")}
                        onChange={toggleSelectAllOnPage}
                      />
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "busNumber" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("busNumber")}
                      >
                        <span>{t("Bus number")}</span>
                        {renderSortIcon("busNumber")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "busType" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("busType")}
                      >
                        <span>{t("Type")}</span>
                        {renderSortIcon("busType")}
                      </button>
                    </th>
                    <th>{t("Driver")}</th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>{t("Branch · Added by")}</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "status" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("status")}
                      >
                        <span>{t("Status")}</span>
                        {renderSortIcon("status")}
                      </button>
                    </th>
                    <th aria-label={t("Actions")} />
                  </tr>
                </thead>
                <tbody>
                  {(sort.id === "branch"
                    ? [...rows].sort((a, b) => {
                        const branchA =
                          (a.branchNames ?? []).filter(Boolean).join(" ") ||
                          a.branch?.name ||
                          "";
                        const branchB =
                          (b.branchNames ?? []).filter(Boolean).join(" ") ||
                          b.branch?.name ||
                          "";
                        const cmp =
                          branchA.localeCompare(branchB) ||
                          (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
                        return sort.direction === "asc" ? cmp : -cmp;
                      })
                    : rows
                  ).map((bus) => {
                    const checked = selectedIds.includes(bus.id);
                    const isActive = bus.status === "ACTIVE";
                    return (
                      <tr
                        key={bus.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="fleet-checkbox-col">
                          <input
                            type="checkbox"
                            className="fleet-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${bus.busNumber}`}
                            onChange={() => toggleSelectRow(bus.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/buses/${encodeURIComponent(bus.id)}`}
                            className="fleet-primary-link"
                          >
                            {bus.busNumber}
                          </Link>
                        </td>
                        <td>
                          {busTypeLabel(bus)} {bus.totalSeats}{" "}
                          {bus.totalSeats === 1 ? t("seat") : t("seats")}
                        </td>
                        <td>{bus.assignedDriver?.name ?? "—"}</td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={bus.branchNames}
                            branchName={bus.branch?.name}
                            addedBy={bus.addedBy}
                          />
                        </td>
                        <td>
                          <span
                            className={`fleet-status-pill ${bus.deletedAt || !isActive ? "is-warn" : "is-active"}`}
                          >
                            {bus.deletedAt
                              ? t("Deleted")
                              : isActive
                                ? t("Active")
                                : t("In maintenance")}
                          </span>
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            {bus.deletedAt ? (
                              canDeleteBus && (
                                <button
                                  type="button"
                                  className="tickets-view-btn"
                                  disabled={restoringId === bus.id}
                                  onClick={async () => {
                                    setRestoringId(bus.id);
                                    try {
                                      await restoreTransportRecord(
                                        "buses",
                                        bus.id,
                                      );
                                      await loadBuses();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore bus",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === bus.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              )
                            ) : (
                              <>
                                <Link
                                  href={`/dashboard/buses/${encodeURIComponent(bus.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${bus.busNumber}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                {canCreateBus && (
                                  <Link
                                    href={`/dashboard/buses/${encodeURIComponent(bus.id)}/edit`}
                                    className="icon-action-btn is-edit"
                                    title={t("Edit")}
                                    aria-label={`${t("Edit")} ${bus.busNumber}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </Link>
                                )}
                                {canDeleteBus && (
                                  <button
                                    type="button"
                                    className="icon-action-btn is-danger"
                                    disabled={bulkDeleting}
                                    title={t("Delete")}
                                    aria-label={`${t("Delete")} ${bus.busNumber}`}
                                    onClick={() =>
                                      void handleDeleteSingleBus(bus)
                                    }
                                  >
                                    <Trash2 size={15} aria-hidden="true" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="fleet-mobile-list">
              {rows.map((bus) => {
                const checked = selectedIds.includes(bus.id);
                const isActive = bus.status === "ACTIVE";
                return (
                  <div key={bus.id} className="fleet-mobile-card-row">
                    <input
                      type="checkbox"
                      className="fleet-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${bus.busNumber}`}
                      onChange={() => toggleSelectRow(bus.id)}
                    />
                    <div className="fleet-mobile-card-body">
                      <div className="fleet-mobile-card-top">
                        <Link
                          href={`/dashboard/buses/${encodeURIComponent(bus.id)}`}
                          className="fleet-primary-link"
                        >
                          {bus.busNumber}
                        </Link>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Type")}</span>
                        <strong>
                          {busTypeLabel(bus)} {bus.totalSeats} {t("seats")}
                        </strong>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Driver")}</span>
                        <strong>{bus.assignedDriver?.name ?? "—"}</strong>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Status")}</span>
                        <span
                          className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
                        >
                          {isActive ? t("Active") : t("In maintenance")}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {totalBuses > 0 && (
        <div className="fleet-pagination">
          <span className="fleet-range-text">
            {startIndex}–{endIndex} /{" "}
            {totalBuses.toLocaleString(
              locale === "en" ? "en-IN" : `${locale}-IN`,
            )}
          </span>
          <div className="fleet-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`fleet-page-btn ${page === pageNumber ? "is-active" : ""}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      {confirmBulkOpen && (
        <div
          className="fleet-delete-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-bus-delete-title"
        >
          <div className="fleet-delete-dialog">
            <div className="fleet-delete-icon">
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 id="bulk-bus-delete-title">{t("Remove selected?")}</h3>
              <p>
                {t(
                  "Trips and bookings stay intact. Unused records are removed or archived safely.",
                )}{" "}
                ({selectedRecords.length} {t("selected")})
              </p>
            </div>
            <div className="fleet-delete-actions">
              <button
                type="button"
                className="fleet-delete-confirm-btn"
                disabled={bulkDeleting}
                onClick={() => void confirmBulkDelete()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{bulkDeleting ? t("Loading…") : t("Yes, remove")}</span>
              </button>
              <button
                type="button"
                className="fleet-delete-keep-btn"
                disabled={bulkDeleting}
                onClick={() => setConfirmBulkOpen(false)}
              >
                {t("Keep")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
