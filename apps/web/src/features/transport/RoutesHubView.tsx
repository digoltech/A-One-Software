"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteTransportRecord,
  getDeletionPreview,
  getRoutes,
  restoreTransportRecord,
  type Route,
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
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { parseRouteMeta, routeDisplayLabel } from "./route-formatters";
import "../../styles/routes-hub.css";

type RouteSortId = "route" | "stops" | "branch" | "status" | "updatedAt";

const PAGE_SIZE = 15;

export function RoutesHubView() {
  const t = useTranslations();
  const locale = useLocale();
  const confirm = useConfirmation();
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();

  const [rows, setRows] = useState<Route[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [stopsFilter, setStopsFilter] = useState("");
  const [distanceFilter, setDistanceFilter] = useState("");
  const [durationFilter, setDurationFilter] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: RouteSortId;
    direction: "asc" | "desc";
  }>({
    id: "updatedAt",
    direction: "desc",
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [routeDrafts, setRouteDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const canManageRoutes =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("route:create"));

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

  const hasColumnFilter = Boolean(
    stopsFilter || distanceFilter || durationFilter,
  );

  const matchesColumnFilters = useCallback(
    (route: Route) => {
      const stopCount = route._count?.stops ?? 0;
      if (stopsFilter === "direct" && stopCount !== 0) return false;
      if (stopsFilter === "one" && stopCount !== 1) return false;
      if (stopsFilter === "multi" && stopCount < 2) return false;

      const meta = parseRouteMeta(route.description);
      const km = meta.distanceKm ? Number(meta.distanceKm) : NaN;
      if (distanceFilter === "unset" && Number.isFinite(km)) return false;
      if (distanceFilter === "short" && (!Number.isFinite(km) || km >= 300))
        return false;
      if (
        distanceFilter === "medium" &&
        (!Number.isFinite(km) || km < 300 || km > 800)
      )
        return false;
      if (distanceFilter === "long" && (!Number.isFinite(km) || km <= 800))
        return false;

      const hrs = meta.durationHours ? Number(meta.durationHours) : NaN;
      if (durationFilter === "unset" && Number.isFinite(hrs)) return false;
      if (durationFilter === "short" && (!Number.isFinite(hrs) || hrs >= 6))
        return false;
      if (
        durationFilter === "medium" &&
        (!Number.isFinite(hrs) || hrs < 6 || hrs > 12)
      )
        return false;
      if (durationFilter === "long" && (!Number.isFinite(hrs) || hrs <= 12))
        return false;

      return true;
    },
    [stopsFilter, distanceFilter, durationFilter],
  );

  const loadRoutes = useCallback(async () => {
    setRouteDrafts(loadEntityDrafts("routes"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await getRoutes({
        page: hasColumnFilter ? "1" : String(page),
        limit: hasColumnFilter ? "200" : String(PAGE_SIZE),
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        branchId: branchFilter || undefined,
        employee: employeeFilter || undefined,
        visibility,
        sortBy: sort.id,
        sortDirection: sort.direction,
      });
      if (hasColumnFilter) {
        const filtered = res.data.filter(matchesColumnFilters);
        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        const safePage = Math.min(page, totalPages);
        const start = (safePage - 1) * PAGE_SIZE;
        setRows(filtered.slice(start, start + PAGE_SIZE));
        setTotal(filtered.length);
        setPages(totalPages);
      } else {
        setRows(res.data);
        setTotal(res.meta.total);
        setPages(res.meta.totalPages);
      }
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load routes",
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    search,
    statusFilter,
    branchFilter,
    employeeFilter,
    visibility,
    sort,
    hasColumnFilter,
    matchesColumnFilters,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRoutes();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadRoutes]);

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

  const hasAdvancedFilter = Boolean(
    employeeFilter || stopsFilter || distanceFilter || durationFilter,
  );
  const hasAnyFilter = Boolean(
    search.trim() || statusFilter || branchFilter || hasAdvancedFilter,
  );

  function toggleSort(columnId: Exclude<RouteSortId, "updatedAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<RouteSortId, "updatedAt">) {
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
    setBranchFilter("");
    setEmployeeFilter("");
    setStopsFilter("");
    setDistanceFilter("");
    setDurationFilter("");
    setPage(1);
  }

  async function buildAndExport(
    records: Route[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Routes",
      [
        { header: "Route", values: records.map((r) => routeDisplayLabel(r)) },
        {
          header: "Distance",
          values: records.map((r) => {
            const meta = parseRouteMeta(r.description);
            return meta.distanceKm ? `${meta.distanceKm} km` : "—";
          }),
        },
        {
          header: "Duration",
          values: records.map((r) => {
            const meta = parseRouteMeta(r.description);
            return meta.durationHours ? `${meta.durationHours} hours` : "—";
          }),
        },
        {
          header: "Stops",
          values: records.map((r) => String(r._count?.stops ?? 0)),
        },
        {
          header: "Status",
          values: records.map((r) =>
            r.status === "ACTIVE" ? "Active" : "Inactive",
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
      const collected: Route[] = [];
      let nextPage = 1;
      let totalPagesToFetch = 1;
      do {
        const res = await getRoutes({
          page: String(nextPage),
          limit: "50",
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          branchId: branchFilter || undefined,
          employee: employeeFilter || undefined,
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
        cause instanceof Error ? cause.message : "Unable to export routes",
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
          : "Unable to export selected routes",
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
        const preview = await getDeletionPreview("routes", item.id);
        await deleteTransportRecord("routes", item.id, preview.version);
      }
      setSelectedIds([]);
      await loadRoutes();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected routes",
      );
      await loadRoutes();
    } finally {
      setConfirmBulkOpen(false);
      setBulkDeleting(false);
    }
  }

  async function handleDeleteSingleRoute(route: Route) {
    if (bulkDeleting) return;
    const label = routeDisplayLabel(route);
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: label,
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      const preview = await getDeletionPreview("routes", route.id);
      await deleteTransportRecord("routes", route.id, preview.version);
      setSelectedIds((prev) => prev.filter((id) => id !== route.id));
      await loadRoutes();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove route",
      );
    } finally {
      setBulkDeleting(false);
    }
  }

  const startIndex = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(total, page * PAGE_SIZE);
  const pageNumbers = Array.from({ length: Math.min(pages, 7) }, (_, i) => {
    if (pages <= 7) return i + 1;
    if (page <= 4) return i + 1;
    if (page >= pages - 3) return pages - 6 + i;
    return page - 3 + i;
  });

  return (
    <div className="routes-shell">
      <div className="routes-header-row">
        <div className="routes-title-group">
          <h1>{t("Routes")}</h1>
          <p className="routes-subtitle">
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
            {total === 1 ? t("route") : t("routes")}
          </p>
        </div>

        {canManageRoutes && (
          <Link href="/dashboard/routes/new" className="routes-primary-pill">
            <Plus size={16} aria-hidden="true" />
            <span>{t("New route")}</span>
          </Link>
        )}
      </div>

      <div className="routes-toolbar">
        <div className="routes-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="routes-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search route")}
            aria-label={t("Search route")}
          />
          {search && (
            <button
              type="button"
              className="routes-search-clear"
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

        <div className="routes-download-wrap" ref={downloadRef}>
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
            <div className="routes-download-menu" role="menu">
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

      <div className="routes-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="routes-dropdown"
          value={visibility}
          draftCount={routeDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Status")}
          className={`routes-dropdown ${statusFilter ? "is-active" : ""}`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="INACTIVE">{t("Inactive")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("Branch")}
          className={`routes-dropdown ${branchFilter ? "is-active" : ""}`}
          value={branchFilter}
          onChange={(event) => {
            setBranchFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("Branch: All")}</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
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
        <div className="routes-advanced-filters">
          <label>
            <span>{t("Distance")}</span>
            <CustomSelect
              value={distanceFilter}
              onChange={(event) => {
                setDistanceFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All distances")}</option>
              <option value="short">{t("Under 300 km")}</option>
              <option value="medium">{t("300 – 800 km")}</option>
              <option value="long">{t("800+ km")}</option>
              <option value="unset">{t("Not set")}</option>
            </CustomSelect>
          </label>

          <label>
            <span>{t("Duration")}</span>
            <CustomSelect
              value={durationFilter}
              onChange={(event) => {
                setDurationFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All durations")}</option>
              <option value="short">{t("Under 6 hours")}</option>
              <option value="medium">{t("6 – 12 hours")}</option>
              <option value="long">{t("12+ hours")}</option>
              <option value="unset">{t("Not set")}</option>
            </CustomSelect>
          </label>

          <label>
            <span>{t("Stops")}</span>
            <CustomSelect
              value={stopsFilter}
              onChange={(event) => {
                setStopsFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All stops")}</option>
              <option value="direct">{t("Direct (0 stops)")}</option>
              <option value="one">{t("1 stop")}</option>
              <option value="multi">{t("2+ stops")}</option>
            </CustomSelect>
          </label>

          <label>
            <span>{t("Added by")}</span>
            <CustomSelect
              value={employeeFilter}
              onChange={(event) => {
                setEmployeeFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All staff")}</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.name}>
                  {emp.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          {hasAnyFilter && (
            <button
              type="button"
              className="routes-reset-btn"
              onClick={clearAllFilters}
            >
              {t("Clear filters")}
            </button>
          )}
        </div>
      )}

      <div
        className="routes-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`routes-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="routes-bulk-actions">
          <div className="routes-bulk-wrap" ref={selectedDownloadRef}>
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
              <div className="routes-download-menu" role="menu">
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

          {canManageRoutes && (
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

      <div className="routes-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={routeDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/routes/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Route", secondary: "Details" }}
            emptyTitle="No route drafts"
            emptyDescription="Unfinished routes you leave before saving will appear here."
            emptyIcon={<MapPin size={24} aria-hidden="true" />}
            tableClassName="routes-table"
            scrollClassName="routes-table-scroll"
            emptyClassName="routes-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("routes", id);
              setRouteDrafts(loadEntityDrafts("routes"));
            }}
          />
        ) : loading ? (
          <div className="routes-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="routes-empty">
            <MapPin size={24} aria-hidden="true" />
            <strong>{t("No routes found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another route.")
                : t("Add your first route to define cities and stops.")}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="routes-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="routes-table-scroll">
              <table className="routes-table">
                <thead>
                  <tr>
                    <th className="routes-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="routes-checkbox"
                        checked={allOnPageSelected}
                        aria-label={t("Select all")}
                        onChange={toggleSelectAllOnPage}
                      />
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`routes-sort-btn ${sort.id === "route" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("route")}
                      >
                        <span>{t("Route")}</span>
                        {renderSortIcon("route")}
                      </button>
                    </th>
                    <th>{t("Distance")}</th>
                    <th>{t("Duration")}</th>
                    <th>
                      <button
                        type="button"
                        className={`routes-sort-btn ${sort.id === "stops" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("stops")}
                      >
                        <span>{t("Stops")}</span>
                        {renderSortIcon("stops")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`routes-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>{t("Branch · Added by")}</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`routes-sort-btn ${sort.id === "status" ? "is-sorted" : ""}`}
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
                          "Agency-wide";
                        const branchB =
                          (b.branchNames ?? []).filter(Boolean).join(" ") ||
                          "Agency-wide";
                        const cmp =
                          branchA.localeCompare(branchB) ||
                          (a.addedBy ?? "").localeCompare(b.addedBy ?? "");
                        return sort.direction === "asc" ? cmp : -cmp;
                      })
                    : rows
                  ).map((route) => {
                    const checked = selectedIds.includes(route.id);
                    const meta = parseRouteMeta(route.description);
                    const stopCount = route._count?.stops ?? 0;
                    const isActive = route.status === "ACTIVE";
                    const label = routeDisplayLabel(route);
                    return (
                      <tr
                        key={route.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="routes-checkbox-col">
                          <input
                            type="checkbox"
                            className="routes-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${label}`}
                            onChange={() => toggleSelectRow(route.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/routes/${encodeURIComponent(route.id)}`}
                            className="routes-primary-link"
                          >
                            {label}
                          </Link>
                        </td>
                        <td>
                          {meta.distanceKm ? `${meta.distanceKm} km` : "—"}
                        </td>
                        <td>
                          {meta.durationHours
                            ? `${meta.durationHours} ${t("hours")}`
                            : "—"}
                        </td>
                        <td>
                          {stopCount} {stopCount === 1 ? t("stop") : t("stops")}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={route.branchNames}
                            agencyWide
                            addedBy={route.addedBy}
                          />
                        </td>
                        <td>
                          <span
                            className={`routes-status-pill ${route.deletedAt || !isActive ? "is-inactive" : "is-active"}`}
                          >
                            {route.deletedAt
                              ? t("Deleted")
                              : isActive
                                ? t("Active")
                                : t("Inactive")}
                          </span>
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            {route.deletedAt ? (
                              canManageRoutes && (
                                <button
                                  type="button"
                                  className="tickets-view-btn"
                                  disabled={restoringId === route.id}
                                  onClick={async () => {
                                    setRestoringId(route.id);
                                    try {
                                      await restoreTransportRecord(
                                        "routes",
                                        route.id,
                                      );
                                      await loadRoutes();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore route",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === route.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              )
                            ) : (
                              <>
                                <Link
                                  href={`/dashboard/routes/${encodeURIComponent(route.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${label}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                {canManageRoutes && (
                                  <Link
                                    href={`/dashboard/routes/${encodeURIComponent(route.id)}/edit`}
                                    className="icon-action-btn is-edit"
                                    title={t("Edit")}
                                    aria-label={`${t("Edit")} ${label}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </Link>
                                )}
                                {canManageRoutes && (
                                  <button
                                    type="button"
                                    className="icon-action-btn is-danger"
                                    disabled={bulkDeleting}
                                    title={t("Delete")}
                                    aria-label={`${t("Delete")} ${label}`}
                                    onClick={() =>
                                      void handleDeleteSingleRoute(route)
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

            <div className="routes-mobile-list">
              {rows.map((route) => {
                const checked = selectedIds.includes(route.id);
                const meta = parseRouteMeta(route.description);
                const stopCount = route._count?.stops ?? 0;
                const isActive = route.status === "ACTIVE";
                const label = routeDisplayLabel(route);
                return (
                  <div key={route.id} className="routes-mobile-card-row">
                    <input
                      type="checkbox"
                      className="routes-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${label}`}
                      onChange={() => toggleSelectRow(route.id)}
                    />
                    <div className="routes-mobile-card-body">
                      <div className="routes-mobile-card-top">
                        <Link
                          href={`/dashboard/routes/${encodeURIComponent(route.id)}`}
                          className="routes-primary-link"
                        >
                          {label}
                        </Link>
                        <span
                          className={`routes-status-pill ${isActive ? "is-active" : "is-inactive"}`}
                        >
                          {isActive ? t("Active") : t("Inactive")}
                        </span>
                      </div>
                      <div className="routes-mobile-card-meta">
                        <span>
                          {meta.distanceKm ? `${meta.distanceKm} km` : "—"}
                        </span>
                        <span>
                          {meta.durationHours
                            ? `${meta.durationHours} ${t("hours")}`
                            : "—"}
                        </span>
                        <span>
                          {stopCount} {stopCount === 1 ? t("stop") : t("stops")}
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

      {total > 0 && (
        <div className="routes-pagination">
          <span className="routes-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
          </span>
          <div className="routes-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`routes-page-btn ${page === pageNumber ? "is-active" : ""}`}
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
          className="routes-delete-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-route-delete-title"
        >
          <div className="routes-delete-dialog">
            <div className="routes-delete-icon">
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 id="bulk-route-delete-title">{t("Remove selected?")}</h3>
              <p>
                {t(
                  "Trips and bookings stay intact. Unused records are removed or archived safely.",
                )}{" "}
                ({selectedRecords.length} {t("selected")})
              </p>
            </div>
            <div className="routes-delete-actions">
              <button
                type="button"
                className="routes-delete-confirm-btn"
                disabled={bulkDeleting}
                onClick={() => void confirmBulkDelete()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{bulkDeleting ? t("Loading…") : t("Yes, remove")}</span>
              </button>
              <button
                type="button"
                className="routes-delete-keep-btn"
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
