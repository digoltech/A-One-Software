"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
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
  getOperators,
  restoreTransportRecord,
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
import { TableSkeleton } from "../../ui/Skeleton";
import { TableExportModal } from "../../ui/TableExportModal";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { DeleteRecordButton } from "../../ui/DeleteRecordButton";
import { UnifiedDeleteModal } from "../../ui/UnifiedDeleteModal";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import {
  formatOperatorPhone,
  operatorIsPaused,
  parseOperatorMeta,
} from "./operator-formatters";
import "../../styles/operators-hub.css";

type OperatorSortId = "name" | "phone" | "buses" | "branch";

const PAGE_SIZE = 15;

export function OperatorsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();

  const [rows, setRows] = useState<Operator[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [operatorDrafts, setOperatorDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: OperatorSortId;
    direction: "asc" | "desc";
  }>({
    id: "name",
    direction: "asc",
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const canManage =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("bus:create"));
  const canDelete =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("bus:delete"));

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

  const agencyId = user?.agencyId ?? "default";
  const loadOperators = useCallback(async () => {
    setOperatorDrafts(loadEntityDrafts("operators"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const includeSelfFleet =
        (visibility === "active" || visibility === "all") &&
        page === 1 &&
        statusFilter !== "PAUSED" &&
        !cityFilter &&
        !employeeFilter &&
        (!search.trim() ||
          "self own fleet agency owned".includes(search.trim().toLowerCase()));
      const [res, selfBusRes] = await Promise.all([
        getOperators({
          page: String(page),
          limit: String(PAGE_SIZE),
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          city: cityFilter || undefined,
          branchId: branchFilter || undefined,
          employee: employeeFilter || undefined,
          visibility,
          sortBy: sort.id,
          sortDirection: sort.direction,
        }),
        includeSelfFleet
          ? getBuses({
              operatorId: "self",
              limit: "1",
              ...(branchFilter ? { branchId: branchFilter } : {}),
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const selfRow: Operator | null = includeSelfFleet
        ? {
            id: "self",
            agencyId,
            name: "Self (Own Fleet)",
            contactPhone: "",
            _count: { buses: selfBusRes?.meta.total ?? 0, drivers: 0 },
          }
        : null;
      setRows(selfRow ? [selfRow, ...res.data] : res.data);
      setTotal(res.meta.total + (selfRow ? 1 : 0));
      setPages(res.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load operators",
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    search,
    statusFilter,
    cityFilter,
    branchFilter,
    employeeFilter,
    visibility,
    sort,
    agencyId,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOperators();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadOperators]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.address?.trim()) set.add(row.address.trim());
    }
    if (cityFilter) set.add(cityFilter);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows, cityFilter]);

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

  const hasAdvancedFilter = Boolean(branchFilter || employeeFilter);
  const hasAnyFilter = Boolean(
    search.trim() || statusFilter || cityFilter || hasAdvancedFilter,
  );

  function toggleSort(columnId: OperatorSortId) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: OperatorSortId) {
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
    setCityFilter("");
    setBranchFilter("");
    setEmployeeFilter("");
    setPage(1);
  }

  async function buildAndExport(
    records: Operator[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Operators",
      [
        { header: "Name", values: records.map((o) => o.name) },
        { header: "Phone", values: records.map((o) => o.contactPhone ?? "") },
        { header: "City", values: records.map((o) => o.address ?? "") },
        {
          header: "Commission (%)",
          values: records.map((o) => parseOperatorMeta(o.notes).commissionPct),
        },
        {
          header: "Buses",
          values: records.map((o) => String(o._count?.buses ?? 0)),
        },
        { header: "GST", values: records.map((o) => o.gstin ?? "") },
        {
          header: "Status",
          values: records.map((o) =>
            operatorIsPaused(o) ? "Paused" : "Active",
          ),
        },
      ],
      format,
      suffix,
    );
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
          : "Unable to export selected operators",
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
        const preview = await getDeletionPreview("operators", item.id);
        await deleteTransportRecord("operators", item.id, preview.version);
      }
      setSelectedIds([]);
      await loadOperators();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected operators",
      );
      await loadOperators();
    } finally {
      setConfirmBulkOpen(false);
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
    <div className="operators-shell">
      <div className="operators-header-row">
        <div className="operators-title-group">
          <h1>{t("Operators")}</h1>
          <p className="operators-subtitle">
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
            {total === 1 ? t("operator") : t("operators")}
          </p>
        </div>

        {canManage && (
          <Link href="/dashboard/operators/add" className="hub-add-pill">
            <Plus size={16} aria-hidden="true" />
            <span>{t("New operator")}</span>
          </Link>
        )}
      </div>

      <div className="operators-toolbar">
        <div className="operators-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="operators-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search name")}
            aria-label={t("Search name")}
          />
          {search && (
            <button
              type="button"
              className="operators-search-clear"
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

        <div className="operators-download-wrap" ref={downloadRef}>
          <button
            type="button"
            className="hub-download-pill"
            disabled={exporting}
            aria-expanded={downloadMenuOpen}
            aria-label={exporting ? t("Exporting…") : t("Download")}
            title={exporting ? t("Exporting…") : t("Download")}
            onClick={() => setDownloadMenuOpen((open) => !open)}
          >
            {exporting ? (
              <LoaderCircle size={15} className="spin" aria-hidden="true" />
            ) : (
              <Download size={15} aria-hidden="true" />
            )}
            <span>{exporting ? t("Exporting…") : t("Download")}</span>
          </button>
          <TableExportModal
            open={downloadMenuOpen}
            title="Operators"
            fileName="operators"
            rows={rows}
            selectedRows={rows.filter((o) => selectedIds.includes(o.id))}
            columns={[
              { id: "name", label: "Name", value: (o) => o.name },
              {
                id: "phone",
                label: "Phone",
                value: (o) => o.contactPhone ?? "",
              },
              { id: "city", label: "City", value: (o) => o.address ?? "" },
              {
                id: "commission",
                label: "Commission (%)",
                value: (o) => parseOperatorMeta(o.notes).commissionPct,
              },
              {
                id: "buses",
                label: "Buses",
                value: (o) => String(o._count?.buses ?? 0),
              },
              { id: "gst", label: "GST", value: (o) => o.gstin ?? "" },
              {
                id: "status",
                label: "Status",
                value: (o) => (operatorIsPaused(o) ? "Paused" : "Active"),
              },
            ]}
            onClose={() => setDownloadMenuOpen(false)}
          />
        </div>
      </div>

      <div className="operators-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="operators-dropdown"
          value={visibility}
          draftCount={operatorDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Status")}
          className={`operators-dropdown ${statusFilter ? "is-active" : ""}`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="PAUSED">{t("Paused")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("City")}
          className={`operators-dropdown ${cityFilter ? "is-active" : ""}`}
          value={cityFilter}
          onChange={(event) => {
            setCityFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("City: All")}</option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </CustomSelect>

        <button
          type="button"
          className={`icon-action-btn is-lg operators-filter-toggle-btn ${moreOpen || hasAdvancedFilter ? "is-active" : ""}`}
          aria-expanded={moreOpen}
          aria-label={t("Filter")}
          title={t("Filter")}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {moreOpen && (
        <div className="operators-advanced-filters">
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

          <label>
            <span>{t("Staff")}</span>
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
              className="operators-reset-btn"
              onClick={clearAllFilters}
            >
              {t("Clear filters")}
            </button>
          )}
        </div>
      )}

      <div
        className="operators-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`operators-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="operators-bulk-actions">
          <div className="operators-bulk-wrap" ref={selectedDownloadRef}>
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
              <div className="operators-download-menu" role="menu">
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

          {canDelete && (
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

      <div className="operators-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={operatorDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/operators/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Name", secondary: "Phone" }}
            emptyTitle="No operator drafts"
            emptyDescription="Unfinished operators you leave before saving will appear here."
            emptyIcon={<Building2 size={24} aria-hidden="true" />}
            tableClassName="operators-table"
            scrollClassName="operators-table-scroll"
            emptyClassName="operators-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("operators", id);
              setOperatorDrafts(loadEntityDrafts("operators"));
            }}
          />
        ) : loading ? (
          <TableSkeleton columns={5} rows={6} />
        ) : rows.length === 0 ? (
          <div className="operators-empty">
            <Building2 size={24} aria-hidden="true" />
            <strong>{t("No operators found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another operator name.")
                : t(
                    "Add your first operator to track their buses and commission.",
                  )}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="operators-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="operators-table-scroll">
              <table className="operators-table">
                <thead>
                  <tr>
                    <th className="operators-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="operators-checkbox"
                        checked={allOnPageSelected}
                        aria-label={t("Select all")}
                        onChange={toggleSelectAllOnPage}
                      />
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`operators-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("name")}
                      >
                        <span>{t("Name")}</span>
                        {renderSortIcon("name")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`operators-sort-btn ${sort.id === "phone" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("phone")}
                      >
                        <span>{t("Phone")}</span>
                        {renderSortIcon("phone")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`operators-sort-btn ${sort.id === "buses" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("buses")}
                      >
                        <span>{t("Buses")}</span>
                        {renderSortIcon("buses")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`operators-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>{t("Branch · Added by")}</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th>{t("Status")}</th>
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
                  ).map((operator) => {
                    const checked = selectedIds.includes(operator.id);
                    const busCount = operator._count?.buses ?? 0;
                    const paused = operatorIsPaused(operator);
                    return (
                      <tr
                        key={operator.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="operators-checkbox-col">
                          <input
                            type="checkbox"
                            className="operators-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${operator.name}`}
                            onChange={() => toggleSelectRow(operator.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/operators/${encodeURIComponent(operator.id)}`}
                            className="operators-primary-link"
                          >
                            {operator.id === "self"
                              ? t("Self (Own Fleet)")
                              : operator.name}
                          </Link>
                        </td>
                        <td>
                          {operator.id === "self" ? (
                            <span style={{ opacity: 0.7 }}>
                              {t("Agency owned")}
                            </span>
                          ) : (
                            formatOperatorPhone(operator.contactPhone)
                          )}
                        </td>
                        <td>
                          {busCount} {busCount === 1 ? t("bus") : t("buses")}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={operator.branchNames}
                            agencyWide
                            addedBy={operator.addedBy}
                          />
                        </td>
                        <td>
                          <span
                            className={`operators-status-pill ${operator.deletedAt || paused ? "is-paused" : "is-active"}`}
                          >
                            {operator.deletedAt
                              ? t("Deleted")
                              : paused
                                ? t("Paused")
                                : t("Active")}
                          </span>
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            {operator.deletedAt ? (
                              canDelete && (
                                <button
                                  type="button"
                                  className="table-restore-btn"
                                  disabled={restoringId === operator.id}
                                  onClick={async () => {
                                    setRestoringId(operator.id);
                                    try {
                                      await restoreTransportRecord(
                                        "operators",
                                        operator.id,
                                      );
                                      await loadOperators();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore operator",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === operator.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              )
                            ) : (
                              <>
                                <Link
                                  href={`/dashboard/operators/${encodeURIComponent(operator.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${operator.name}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                {canManage && operator.id !== "self" && (
                                  <Link
                                    href={`/dashboard/operators/${encodeURIComponent(operator.id)}/edit`}
                                    className="icon-action-btn is-edit"
                                    title={t("Edit")}
                                    aria-label={`${t("Edit")} ${operator.name}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </Link>
                                )}
                                {canDelete && operator.id !== "self" && (
                                  <DeleteRecordButton
                                    resource="operators"
                                    id={operator.id}
                                    triggerClassName="icon-action-btn is-danger"
                                    triggerAriaLabel={`${t("Delete")} ${operator.name}`}
                                    triggerIconOnly
                                    onDeleted={loadOperators}
                                  />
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

            <div className="operators-mobile-list">
              {rows.map((operator) => {
                const checked = selectedIds.includes(operator.id);
                const busCount = operator._count?.buses ?? 0;
                const paused = operatorIsPaused(operator);
                return (
                  <div key={operator.id} className="operators-mobile-card-row">
                    <input
                      type="checkbox"
                      className="operators-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${operator.name}`}
                      onChange={() => toggleSelectRow(operator.id)}
                    />
                    <div className="operators-mobile-card-body">
                      <div className="operators-mobile-card-top">
                        <Link
                          href={`/dashboard/operators/${encodeURIComponent(operator.id)}`}
                          className="operators-primary-link"
                        >
                          {operator.name}
                        </Link>
                        <span
                          className={`operators-status-pill ${paused ? "is-paused" : "is-active"}`}
                        >
                          {paused ? t("Paused") : t("Active")}
                        </span>
                      </div>
                      <div className="operators-mobile-card-meta">
                        <span>
                          {formatOperatorPhone(operator.contactPhone)}
                        </span>
                        <span>
                          {busCount} {busCount === 1 ? t("bus") : t("buses")}
                        </span>
                        {operator.address && <span>{operator.address}</span>}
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
        <div className="operators-pagination">
          <span className="operators-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
          </span>
          <div className="operators-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`operators-page-btn ${page === pageNumber ? "is-active" : ""}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      <UnifiedDeleteModal
        open={confirmBulkOpen}
        title="Delete selected operators?"
        name={`${selectedRecords.length} ${t("selected")}`}
        kind="operator"
        message="Tours and bookings stay intact. Unused operators are removed safely."
        confirmLabel="Delete"
        busy={bulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
        onClose={() => setConfirmBulkOpen(false)}
      />
    </div>
  );
}
