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
  Trash2,
  X,
} from "lucide-react";
import {
  deleteManagementRecord,
  getBranchesPage,
  restoreManagementRecord,
  type ManagementRecord,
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
import { useConfirmation } from "../../ui/ConfirmationModal";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import "../../styles/branches-hub.css";

type BranchSortId =
  "name" | "code" | "city" | "team" | "branch" | "status" | "updatedAt";

const PAGE_SIZE = 15;

export function BranchesHubView() {
  const t = useTranslations();
  const locale = useLocale();
  const confirm = useConfirmation();
  const { user, refreshUser } = useAuth();

  const [rows, setRows] = useState<ManagementRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");

  const [sort, setSort] = useState<{
    id: BranchSortId;
    direction: "asc" | "desc";
  }>({
    id: "updatedAt",
    direction: "desc",
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [branchDrafts, setBranchDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const agencyId = user?.agencyId ?? "default";
  const canCreate =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("branch:create"));
  const canDelete =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("branch:delete"));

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

  const loadBranches = useCallback(async () => {
    setBranchDrafts(loadEntityDrafts("branches"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await getBranchesPage(
        agencyId,
        page,
        search.trim(),
        statusFilter,
        visibility,
        {
          limit: PAGE_SIZE,
          city: cityFilter || undefined,
          sortBy: sort.id,
          sortDirection: sort.direction,
        },
      );
      setRows(res.data);
      setTotal(res.meta.total);
      setPages(res.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load branches",
      );
    } finally {
      setLoading(false);
    }
  }, [agencyId, page, search, statusFilter, cityFilter, sort, visibility]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBranches();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadBranches]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.city?.trim()) set.add(row.city.trim());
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

  const hasAnyFilter = Boolean(search.trim() || statusFilter || cityFilter);

  function toggleSort(columnId: Exclude<BranchSortId, "updatedAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<BranchSortId, "updatedAt">) {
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
    setPage(1);
  }

  function memberCountOf(branch: ManagementRecord): number {
    return Number(branch.agentCount ?? branch._count?.users ?? 0);
  }

  async function buildAndExport(
    records: ManagementRecord[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Branches",
      [
        { header: "Name", values: records.map((b) => String(b.name ?? "")) },
        { header: "Code", values: records.map((b) => String(b.code ?? "")) },
        { header: "City", values: records.map((b) => String(b.city ?? "—")) },
        {
          header: "Team",
          values: records.map((b) => String(memberCountOf(b))),
        },
        {
          header: "Status",
          values: records.map((b) =>
            b.status === "ACTIVE" ? "Active" : "Closed",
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
      const collected: ManagementRecord[] = [];
      let nextPage = 1;
      let totalPagesToFetch = 1;
      do {
        const res = await getBranchesPage(
          agencyId,
          nextPage,
          search.trim(),
          statusFilter,
          "active",
          {
            limit: 100,
            city: cityFilter || undefined,
            sortBy: sort.id,
            sortDirection: sort.direction,
          },
        );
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
        cause instanceof Error ? cause.message : "Unable to export branches",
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
          : "Unable to export selected branches",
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
        await deleteManagementRecord("branches", item.id);
      }
      setSelectedIds([]);
      await Promise.all([loadBranches(), refreshUser()]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove selected branches",
      );
      await loadBranches();
    } finally {
      setConfirmBulkOpen(false);
      setBulkDeleting(false);
    }
  }

  async function handleDeleteSingleBranch(branch: ManagementRecord) {
    if (bulkDeleting) return;
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: String(branch.name ?? ""),
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      await deleteManagementRecord("branches", branch.id);
      setSelectedIds((prev) => prev.filter((id) => id !== branch.id));
      await Promise.all([loadBranches(), refreshUser()]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove branch",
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
    <div className="branches-shell">
      <div className="branches-header-row">
        <div className="branches-title-group">
          <h1>{t("Branches")}</h1>
          <p className="branches-subtitle">
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
            {total === 1 ? t("branch") : t("branches")}
          </p>
        </div>

        {canCreate && (
          <Link
            href="/dashboard/branches/new"
            className="branches-primary-pill"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t("New branch")}</span>
          </Link>
        )}
      </div>

      <div className="branches-toolbar">
        <div className="branches-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="branches-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search branch")}
            aria-label={t("Search branch")}
          />
          {search && (
            <button
              type="button"
              className="branches-search-clear"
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

        <div className="branches-download-wrap" ref={downloadRef}>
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
            <div className="branches-download-menu" role="menu">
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

      <div className="branches-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="branches-dropdown"
          value={visibility}
          draftCount={branchDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Status")}
          className={`branches-dropdown ${statusFilter ? "is-active" : ""}`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All statuses")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="INACTIVE">{t("Closed")}</option>
        </CustomSelect>

        <CustomSelect
          aria-label={t("City")}
          className={`branches-dropdown ${cityFilter ? "is-active" : ""}`}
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

        {hasAnyFilter && (
          <button
            type="button"
            className="branches-reset-btn"
            onClick={clearAllFilters}
          >
            {t("Clear filters")}
          </button>
        )}
      </div>

      <div
        className="branches-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`branches-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="branches-bulk-actions">
          <div className="branches-bulk-wrap" ref={selectedDownloadRef}>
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
              <div className="branches-download-menu" role="menu">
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

      <div className="branches-table-card">
        {visibility === "drafts" ? (
          <DraftsTable
            rows={branchDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/branches/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Branch", secondary: "City" }}
            emptyTitle="No branch drafts"
            emptyDescription="Unfinished branches you leave before saving will appear here."
            emptyIcon={<Building2 size={24} aria-hidden="true" />}
            tableClassName="branches-table"
            scrollClassName="branches-table-scroll"
            emptyClassName="branches-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("branches", id);
              setBranchDrafts(loadEntityDrafts("branches"));
            }}
          />
        ) : loading ? (
          <div className="branches-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="branches-empty">
            <Building2 size={24} aria-hidden="true" />
            <strong>{t("No branches found")}</strong>
            <p>
              {hasAnyFilter
                ? t("Try clearing filters or searching another branch name.")
                : t("Add your first branch to organize offices and staff.")}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="branches-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="branches-table-scroll">
              <table className="branches-table">
                <thead>
                  <tr>
                    <th className="branches-checkbox-col">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className="branches-checkbox"
                        checked={allOnPageSelected}
                        aria-label={t("Select all")}
                        onChange={toggleSelectAllOnPage}
                      />
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("name")}
                      >
                        <span>{t("Name")}</span>
                        {renderSortIcon("name")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "code" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("code")}
                      >
                        <span>{t("Code")}</span>
                        {renderSortIcon("code")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "city" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("city")}
                      >
                        <span>{t("City")}</span>
                        {renderSortIcon("city")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "team" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("team")}
                      >
                        <span>{t("Team")}</span>
                        {renderSortIcon("team")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                        onClick={() => toggleSort("branch")}
                      >
                        <span>{t("Branch · Added by")}</span>
                        {renderSortIcon("branch")}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        className={`branches-sort-btn ${sort.id === "status" ? "is-sorted" : ""}`}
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
                        const cmp =
                          String(a.name ?? "").localeCompare(
                            String(b.name ?? ""),
                          ) ||
                          String(a.addedBy ?? "").localeCompare(
                            String(b.addedBy ?? ""),
                          );
                        return sort.direction === "asc" ? cmp : -cmp;
                      })
                    : rows
                  ).map((branch) => {
                    const checked = selectedIds.includes(branch.id);
                    const count = memberCountOf(branch);
                    const isActive = branch.status === "ACTIVE";
                    const name = String(branch.name ?? "—");
                    return (
                      <tr
                        key={branch.id}
                        className={checked ? "is-selected-row" : undefined}
                      >
                        <td className="branches-checkbox-col">
                          <input
                            type="checkbox"
                            className="branches-checkbox"
                            checked={checked}
                            aria-label={`${t("Select")} ${name}`}
                            onChange={() => toggleSelectRow(branch.id)}
                          />
                        </td>
                        <td>
                          <Link
                            href={`/dashboard/branches/${encodeURIComponent(branch.id)}`}
                            className="branches-primary-link"
                          >
                            {name}
                          </Link>
                        </td>
                        <td>{branch.code ?? "—"}</td>
                        <td>{branch.city?.trim() || "—"}</td>
                        <td>
                          {count} {count === 1 ? t("member") : t("members")}
                        </td>
                        <td>
                          <RecordOwnershipCell
                            branchName={name}
                            addedBy={branch.addedBy}
                            fallbackActor="Owner"
                          />
                        </td>
                        <td>
                          <span
                            className={`branches-status-pill ${branch.deletedAt || !isActive ? "is-closed" : "is-active"}`}
                          >
                            {branch.deletedAt
                              ? t("Deleted")
                              : isActive
                                ? t("Active")
                                : t("Closed")}
                          </span>
                        </td>
                        <td>
                          <div className="icon-actions-group">
                            {branch.deletedAt ? (
                              canDelete && (
                                <button
                                  type="button"
                                  className="tickets-view-btn"
                                  disabled={restoringId === branch.id}
                                  onClick={async () => {
                                    setRestoringId(branch.id);
                                    try {
                                      await restoreManagementRecord(
                                        "branches",
                                        branch.id,
                                      );
                                      await loadBranches();
                                    } catch (cause) {
                                      setError(
                                        cause instanceof Error
                                          ? cause.message
                                          : "Unable to restore branch",
                                      );
                                    } finally {
                                      setRestoringId(null);
                                    }
                                  }}
                                >
                                  {restoringId === branch.id
                                    ? t("Restoring…")
                                    : t("Restore")}
                                </button>
                              )
                            ) : (
                              <>
                                <Link
                                  href={`/dashboard/branches/${encodeURIComponent(branch.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${name}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                {canCreate && (
                                  <Link
                                    href={`/dashboard/branches/${encodeURIComponent(branch.id)}/edit`}
                                    className="icon-action-btn is-edit"
                                    title={t("Edit")}
                                    aria-label={`${t("Edit")} ${name}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </Link>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    className="icon-action-btn is-danger"
                                    disabled={bulkDeleting}
                                    title={t("Delete")}
                                    aria-label={`${t("Delete")} ${name}`}
                                    onClick={() =>
                                      void handleDeleteSingleBranch(branch)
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

            <div className="branches-mobile-list">
              {rows.map((branch) => {
                const checked = selectedIds.includes(branch.id);
                const count = memberCountOf(branch);
                const isActive = branch.status === "ACTIVE";
                const name = String(branch.name ?? "—");
                return (
                  <div key={branch.id} className="branches-mobile-card-row">
                    <input
                      type="checkbox"
                      className="branches-checkbox"
                      checked={checked}
                      aria-label={`${t("Select")} ${name}`}
                      onChange={() => toggleSelectRow(branch.id)}
                    />
                    <div className="branches-mobile-card-body">
                      <div className="branches-mobile-card-top">
                        <Link
                          href={`/dashboard/branches/${encodeURIComponent(branch.id)}`}
                          className="branches-primary-link"
                        >
                          {name}
                        </Link>
                      </div>
                      <div className="branches-mobile-kv">
                        <span>{t("Code")}</span>
                        <strong>{branch.code ?? "—"}</strong>
                      </div>
                      <div className="branches-mobile-kv">
                        <span>{t("City")}</span>
                        <strong>{branch.city?.trim() || "—"}</strong>
                      </div>
                      <div className="branches-mobile-kv">
                        <span>{t("Team")}</span>
                        <strong>
                          {count} {count === 1 ? t("member") : t("members")}
                        </strong>
                      </div>
                      <div className="branches-mobile-kv">
                        <span>{t("Status")}</span>
                        <span
                          className={`branches-status-pill ${isActive ? "is-active" : "is-closed"}`}
                        >
                          {isActive ? t("Active") : t("Closed")}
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
        <div className="branches-pagination">
          <span className="branches-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
          </span>
          <div className="branches-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`branches-page-btn ${page === pageNumber ? "is-active" : ""}`}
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
          className="branches-delete-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-branch-delete-title"
        >
          <div className="branches-delete-dialog">
            <div className="branches-delete-icon">
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 id="bulk-branch-delete-title">{t("Remove selected?")}</h3>
              <p>
                {t(
                  "Bookings and team records stay intact. Unused branches are removed safely.",
                )}{" "}
                ({selectedRecords.length} {t("selected")})
              </p>
            </div>
            <div className="branches-delete-actions">
              <button
                type="button"
                className="branches-delete-confirm-btn"
                disabled={bulkDeleting}
                onClick={() => void confirmBulkDelete()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{bulkDeleting ? t("Loading…") : t("Yes, remove")}</span>
              </button>
              <button
                type="button"
                className="branches-delete-keep-btn"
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
