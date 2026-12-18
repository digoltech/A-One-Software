"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  deleteTransportRecord,
  getDeletionPreview,
  getDrivers,
  getOperators,
  restoreTransportRecord,
  type Driver,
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
import {
  driverFullName,
  driverLicenseYear,
  formatFleetPhone,
  isDriverLicenseExpiring,
} from "./fleet-formatters";
import "../../styles/fleet-hub.css";

type DriverSortId =
  "name" | "phone" | "license" | "branch" | "status" | "updatedAt";

const PAGE_SIZE = 15;

export function DriversHubView() {
  const t = useTranslations();
  const locale = useLocale();
  const confirm = useConfirmation();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();

  const [rows, setRows] = useState<Driver[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [licenseFilter, setLicenseFilter] = useState("");
  const [operatorFilter, setOperatorFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [driverDrafts, setDriverDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: DriverSortId;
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

  const canCreateDriver =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("driver:create"));
  const canDeleteDriver =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("driver:delete"));

  useEffect(() => {
    let active = true;
    void getOperators({ limit: "100" })
      .then((res) => {
        if (active) setOperators(res.data);
      })
      .catch(() => {
        // Non-fatal.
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

  const loadDrivers = useCallback(async () => {
    setDriverDrafts(loadEntityDrafts("drivers"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await getDrivers({
        page: String(page),
        limit: String(PAGE_SIZE),
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        licenseStatus: licenseFilter || undefined,
        operatorId: operatorFilter || undefined,
        branchId: branchFilter || undefined,
        visibility,
        sortBy: sort.id,
        sortDirection: sort.direction,
      });
      setRows(result.data);
      setTotal(result.meta.total);
      setPages(result.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load drivers",
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    search,
    statusFilter,
    licenseFilter,
    operatorFilter,
    branchFilter,
    visibility,
    sort,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDrivers();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadDrivers]);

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
    search.trim() || statusFilter || licenseFilter || hasAdvancedFilter,
  );

  function toggleSort(columnId: Exclude<DriverSortId, "updatedAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<DriverSortId, "updatedAt">) {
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
    setLicenseFilter("");
    setOperatorFilter("");
    setBranchFilter("");
    setPage(1);
  }

  function statusMeta(driver: Driver): { label: string; isWarn: boolean } {
    if (driver.status !== "ACTIVE") {
      return { label: t("On leave"), isWarn: true };
    }
    if (isDriverLicenseExpiring(driver.licenseExpiryDate)) {
      return { label: t("Expiring soon"), isWarn: true };
    }
    return { label: t("Active"), isWarn: false };
  }

  async function buildAndExport(
    records: Driver[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Drivers",
      [
        { header: "Name", values: records.map((d) => driverFullName(d)) },
        { header: "Phone", values: records.map((d) => d.phone) },
        {
          header: "Bus",
          values: records.map((d) => d.assignedBus?.busNumber ?? "—"),
        },
        {
          header: "License number",
          values: records.map((d) => d.licenseNumber),
        },
        {
          header: "License expiry",
          values: records.map((d) => d.licenseExpiryDate?.slice(0, 10) ?? "—"),
        },
        {
          header: "Status",
          values: records.map((d) => statusMeta(d).label),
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
      const collected: Driver[] = [];
      let nextPage = 1;
      let totalPagesToFetch = 1;
      do {
        const res = await getDrivers({
          page: String(nextPage),
          limit: "50",
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          licenseStatus: licenseFilter || undefined,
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
        cause instanceof Error ? cause.message : "Unable to export drivers",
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
          : "Unable to export selected drivers",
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
        const preview = await getDeletionPreview("drivers", item.id);
        await deleteTransportRecord("drivers", item.id, preview.version);
      }
      setSelectedIds([]);
      await loadDrivers();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected drivers",
      );
      await loadDrivers();
    } finally {
      setConfirmBulkOpen(false);
      setBulkDeleting(false);
    }
  }

  async function handleDeleteSingleDriver(driver: Driver) {
    if (bulkDeleting) return;
    const fullName = driverFullName(driver);
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: fullName || driver.licenseNumber,
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      const preview = await getDeletionPreview("drivers", driver.id);
      await deleteTransportRecord("drivers", driver.id, preview.version);
      setSelectedIds((prev) => prev.filter((id) => id !== driver.id));
      await loadDrivers();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove driver",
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
    <div className="fleet-shell">
      <div className="fleet-header-row">
        <div className="fleet-title-wrap">
          <Link
            href="/dashboard/buses"
            className="fleet-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="fleet-title-group">
            <h1>{t("Drivers")}</h1>
            <p className="fleet-subtitle">
              {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
              {total === 1 ? t("driver") : t("drivers")}
            </p>
          </div>
        </div>

        {canCreateDriver && (
          <Link href="/dashboard/drivers/new" className="fleet-primary-pill">
            <Plus size={16} aria-hidden="true" />
            <span>{t("New driver")}</span>
          </Link>
        )}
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
            placeholder={t("Search name or phone")}
            aria-label={t("Search name or phone")}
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
          draftCount={driverDrafts.length}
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
          <option value="INACTIVE">{t("On leave")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("License")}
          className={`fleet-dropdown ${licenseFilter ? "is-active" : ""}`}
          value={licenseFilter}
          onChange={(event) => {
            setLicenseFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("License: All")}</option>
          <option value="EXPIRING">{t("Expiring soon")}</option>
          <option value="VALID">{t("Valid")}</option>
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

          {canDeleteDriver && (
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
            rows={driverDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/drivers/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Name", secondary: "Phone" }}
            emptyTitle="No driver drafts"
            emptyDescription="Unfinished drivers you leave before saving will appear here."
            emptyIcon={<UserRound size={24} aria-hidden="true" />}
            tableClassName="fleet-table"
            scrollClassName="fleet-table-scroll"
            emptyClassName="fleet-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("drivers", id);
              setDriverDrafts(loadEntityDrafts("drivers"));
            }}
          />
        ) : loading ? (
          <div className="fleet-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="fleet-empty">
            <UserRound size={24} aria-hidden="true" />
            <strong>{t("No drivers found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another driver name.")
                : t("Add your first driver to assign them to trips and buses.")}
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
                        className={`fleet-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("name")}
                      >
                        <span>{t("Name")}</span>
                        {renderSortIcon("name")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "phone" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("phone")}
                      >
                        <span>{t("Phone")}</span>
                        {renderSortIcon("phone")}
                      </button>
                    </th>
                    <th>{t("Bus")}</th>
                    <th>
                      <button
                        type="button"
                        className={`fleet-sort-btn ${sort.id === "license" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("license")}
                      >
                        <span>{t("License")}</span>
                        {renderSortIcon("license")}
                      </button>
                    </th>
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
                  ).map((driver) => {
                    const checked = selectedIds.includes(driver.id);
                    const fullName = driverFullName(driver);
                    const expiryYear = driverLicenseYear(
                      driver.licenseExpiryDate,
                    );
                    const pill = statusMeta(driver);
                    return (
                      <tr
                        key={driver.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="fleet-checkbox-col">
                          <input
                            type="checkbox"
                            className="fleet-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${fullName}`}
                            onChange={() => toggleSelectRow(driver.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/drivers/${encodeURIComponent(driver.id)}`}
                            className="fleet-primary-link"
                          >
                            {fullName || "—"}
                          </Link>
                        </td>
                        <td>{formatFleetPhone(driver.phone)}</td>
                        <td>{driver.assignedBus?.busNumber ?? "—"}</td>
                        <td>
                          {expiryYear
                            ? `${t("License")} ${expiryYear}`
                            : driver.licenseNumber}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchNames={driver.branchNames}
                            branchName={driver.branch?.name}
                            addedBy={driver.addedBy}
                          />
                        </td>
                        <td>
                          <span
                            className={`fleet-status-pill ${driver.deletedAt || pill.isWarn ? "is-warn" : "is-active"}`}
                          >
                            {driver.deletedAt ? t("Deleted") : pill.label}
                          </span>
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            {driver.deletedAt ? (
                              canDeleteDriver && (
                                <button
                                  type="button"
                                  className="tickets-view-btn"
                                  disabled={restoringId === driver.id}
                                  onClick={async () => {
                                    setRestoringId(driver.id);
                                    try {
                                      await restoreTransportRecord(
                                        "drivers",
                                        driver.id,
                                      );
                                      await loadDrivers();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore driver",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === driver.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              )
                            ) : (
                              <>
                                <Link
                                  href={`/dashboard/drivers/${encodeURIComponent(driver.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${fullName}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                {canCreateDriver && (
                                  <Link
                                    href={`/dashboard/drivers/${encodeURIComponent(driver.id)}/edit`}
                                    className="icon-action-btn is-edit"
                                    title={t("Edit")}
                                    aria-label={`${t("Edit")} ${fullName}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </Link>
                                )}
                                {canDeleteDriver && (
                                  <button
                                    type="button"
                                    className="icon-action-btn is-danger"
                                    disabled={bulkDeleting}
                                    title={t("Delete")}
                                    aria-label={`${t("Delete")} ${fullName}`}
                                    onClick={() =>
                                      void handleDeleteSingleDriver(driver)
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
              {rows.map((driver) => {
                const checked = selectedIds.includes(driver.id);
                const fullName = driverFullName(driver);
                const expiryYear = driverLicenseYear(driver.licenseExpiryDate);
                const pill = statusMeta(driver);
                return (
                  <div key={driver.id} className="fleet-mobile-card-row">
                    <input
                      type="checkbox"
                      className="fleet-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${fullName}`}
                      onChange={() => toggleSelectRow(driver.id)}
                    />
                    <div className="fleet-mobile-card-body">
                      <div className="fleet-mobile-card-top">
                        <Link
                          href={`/dashboard/drivers/${encodeURIComponent(driver.id)}`}
                          className="fleet-primary-link"
                        >
                          {fullName || "—"}
                        </Link>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Phone")}</span>
                        <strong>{formatFleetPhone(driver.phone)}</strong>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Bus")}</span>
                        <strong>{driver.assignedBus?.busNumber ?? "—"}</strong>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("License")}</span>
                        <strong>
                          {expiryYear
                            ? `${t("License")} ${expiryYear}`
                            : driver.licenseNumber}
                        </strong>
                      </div>
                      <div className="fleet-mobile-kv">
                        <span>{t("Status")}</span>
                        <span
                          className={`fleet-status-pill ${pill.isWarn ? "is-warn" : "is-active"}`}
                        >
                          {pill.label}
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
        <div className="fleet-pagination">
          <span className="fleet-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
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
          aria-labelledby="bulk-driver-delete-title"
        >
          <div className="fleet-delete-dialog">
            <div className="fleet-delete-icon">
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 id="bulk-driver-delete-title">{t("Remove selected?")}</h3>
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
