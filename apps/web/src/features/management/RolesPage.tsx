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
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteWorkspaceRole,
  getWorkspaceRoles,
  type WorkspaceRole,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import { TableSkeleton } from "../../ui/Skeleton";
import { TableExportModal } from "../../ui/TableExportModal";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { UnifiedDeleteModal } from "../../ui/UnifiedDeleteModal";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import {
  roleScopeLabel,
  summarizeRoleCapabilities,
} from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";

type RoleSortId = "name" | "scope" | "userCount" | "branch";

export function RolesPage() {
  const t = useTranslations();
  const locale = useLocale();
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceRole | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const { user } = useAuth();

  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [systemFilter, setSystemFilter] = useState<"" | "SYSTEM" | "CUSTOM">(
    "",
  );

  const [sort, setSort] = useState<{
    id: RoleSortId;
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

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const canManageRoles =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("agent:update"));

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

  const agencyId = user?.agencyId ?? undefined;
  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWorkspaceRoles(agencyId, "active");
      setRoles(res.roles);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load roles");
    } finally {
      setLoading(false);
    }
  }, [agencyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRoles();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRoles]);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roles.filter((role) => {
      if (scopeFilter === "BRANCH" && role.scope !== "BRANCH") return false;
      if (scopeFilter === "AGENCY" && role.scope === "BRANCH") return false;
      if (systemFilter === "SYSTEM" && !role.isSystem) return false;
      if (systemFilter === "CUSTOM" && role.isSystem) return false;
      if (q) {
        const capabilities = summarizeRoleCapabilities(role)
          .join(", ")
          .toLowerCase();
        if (
          !role.name.toLowerCase().includes(q) &&
          !role.code.toLowerCase().includes(q) &&
          !capabilities.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const mult = sort.direction === "asc" ? 1 : -1;
      if (sort.id === "userCount") {
        return (a.userCount - b.userCount) * mult;
      }
      if (sort.id === "scope") {
        return a.scope.localeCompare(b.scope) * mult;
      }
      if (sort.id === "branch") {
        const branchA =
          (a.branchNames ?? []).filter(Boolean).join(" ") || "Agency-wide";
        const branchB =
          (b.branchNames ?? []).filter(Boolean).join(" ") || "Agency-wide";
        return (
          (branchA.localeCompare(branchB) ||
            (a.addedBy ?? "").localeCompare(b.addedBy ?? "")) * mult
        );
      }
      return a.name.localeCompare(b.name) * mult;
    });
  }, [roles, search, scopeFilter, systemFilter, sort]);

  const selectedRecords = useMemo(() => {
    const set = new Set(selectedIds);
    return filteredRoles.filter((role) => set.has(role.id));
  }, [filteredRoles, selectedIds]);

  const deletableSelected = useMemo(
    () => selectedRecords.filter((role) => !role.isSystem),
    [selectedRecords],
  );

  const allSelected =
    filteredRoles.length > 0 &&
    filteredRoles.every((role) => selectedIds.includes(role.id));
  const someSelected =
    filteredRoles.some((role) => selectedIds.includes(role.id)) && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const hasAdvancedFilter = Boolean(systemFilter);
  const hasAnyFilter = Boolean(
    search.trim() || scopeFilter || hasAdvancedFilter,
  );

  function toggleSort(columnId: RoleSortId) {
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: RoleSortId) {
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

  function toggleSelectAll() {
    const ids = filteredRoles.map((r) => r.id);
    if (allSelected) {
      setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
      return;
    }
    setSelectedIds((current) => [...new Set([...current, ...ids])]);
  }

  function clearAllFilters() {
    setSearch("");
    setScopeFilter("");
    setSystemFilter("");
  }

  async function buildAndExport(
    records: WorkspaceRole[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Roles",
      [
        { header: "Role", values: records.map((r) => r.name) },
        {
          header: "Scope",
          values: records.map((r) => roleScopeLabel(r.scope)),
        },
        { header: "Members", values: records.map((r) => String(r.userCount)) },
        {
          header: "What they can do",
          values: records.map((r) => summarizeRoleCapabilities(r).join(", ")),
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
    } finally {
      setExporting(false);
    }
  }

  function handleBulkDelete() {
    if (deletableSelected.length === 0 || bulkDeleting) return;
    setConfirmBulkOpen(true);
  }

  async function confirmBulkDelete() {
    if (deletableSelected.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    setError("");
    try {
      for (const role of deletableSelected) {
        await deleteWorkspaceRole(role.id, user?.agencyId ?? undefined);
      }
      setSelectedIds([]);
      setConfirmBulkOpen(false);
      await loadRoles();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete roles",
      );
      setConfirmBulkOpen(false);
      await loadRoles();
    } finally {
      setBulkDeleting(false);
    }
  }

  async function confirmDeleteSingleRole() {
    if (!deleteTarget || deleteTarget.isSystem || bulkDeleting) return;
    setBulkDeleting(true);
    setError("");
    try {
      await deleteWorkspaceRole(deleteTarget.id, user?.agencyId ?? undefined);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await loadRoles();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete role",
      );
      setDeleteTarget(null);
      await loadRoles();
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div className="team-shell">
      <div className="team-header-row">
        <div className="team-title-wrap">
          <Link
            href="/dashboard/team"
            className="team-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="team-title-group">
            <h1>{t("Roles")}</h1>
            <p className="team-subtitle">{t("Who can do what")}</p>
          </div>
        </div>

        {canManageRoles && (
          <Link href="/dashboard/roles/new" className="hub-add-pill">
            <Plus size={16} aria-hidden="true" />
            <span>{t("New role")}</span>
          </Link>
        )}
      </div>

      <div className="team-toolbar">
        <div className="team-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="team-search-input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Search role")}
            aria-label={t("Search role")}
          />
          {search && (
            <button
              type="button"
              className="team-search-clear"
              aria-label={t("Clear")}
              onClick={() => setSearch("")}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="team-download-wrap" ref={downloadRef}>
          <button
            type="button"
            className="hub-download-pill"
            disabled={exporting || filteredRoles.length === 0}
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
            title="Roles"
            fileName="roles"
            rows={filteredRoles}
            selectedRows={selectedRecords}
            columns={[
              { id: "role", label: "Role", value: (r) => r.name },
              {
                id: "scope",
                label: "Scope",
                value: (r) => roleScopeLabel(r.scope),
              },
              {
                id: "members",
                label: "Members",
                value: (r) => String(r.userCount),
              },
              {
                id: "capabilities",
                label: "What they can do",
                value: (r) => summarizeRoleCapabilities(r).join(", "),
              },
            ]}
            onClose={() => setDownloadMenuOpen(false)}
          />
        </div>
      </div>

      <div className="team-dropdown-row">
        <CustomSelect
          aria-label={t("Scope")}
          className={`team-dropdown ${scopeFilter ? "is-active" : ""}`}
          value={scopeFilter}
          onChange={(event) => setScopeFilter(event.target.value)}
        >
          <option value="">{t("All")}</option>
          <option value="AGENCY">{t("Whole agency")}</option>
          <option value="BRANCH">{t("Branch")}</option>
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
        <div className="team-card" style={{ padding: "14px 16px" }}>
          <div className="team-dropdown-row">
            <CustomSelect
              aria-label={t("Role")}
              className="team-dropdown"
              value={systemFilter}
              onChange={(event) =>
                setSystemFilter(event.target.value as "" | "SYSTEM" | "CUSTOM")
              }
            >
              <option value="">{t("All")}</option>
              <option value="SYSTEM">Default roles</option>
              <option value="CUSTOM">Custom roles</option>
            </CustomSelect>
            {hasAnyFilter && (
              <button
                type="button"
                className="team-reset-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className="team-selection-bar"
        role="region"
        aria-label={t("Bulk selection actions")}
      >
        <span
          className={`team-selection-count ${selectedIds.length > 0 ? "has-selection" : ""}`}
        >
          {selectedIds.length} {t("selected")}
        </span>

        <div className="team-bulk-actions">
          <div className="team-bulk-wrap" ref={selectedDownloadRef}>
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
              <div className="team-download-menu" role="menu">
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

          {canManageRoles && (
            <button
              type="button"
              className="icon-action-btn is-danger"
              disabled={deletableSelected.length === 0 || bulkDeleting}
              aria-label={t("Delete")}
              title={t("Delete")}
              onClick={() => void handleBulkDelete()}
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

      <div className="team-table-card">
        {loading ? (
          <TableSkeleton columns={4} rows={5} />
        ) : filteredRoles.length === 0 ? (
          <div className="team-empty">
            <Shield size={24} aria-hidden="true" />
            <strong>No roles found</strong>
          </div>
        ) : (
          <div className="team-table-scroll">
            <table className="team-table">
              <thead>
                <tr>
                  <th className="team-checkbox-col">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      className="team-checkbox"
                      checked={allSelected}
                      aria-label={t("Select all")}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("name")}
                    >
                      <span>{t("Role")}</span>
                      {renderSortIcon("name")}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "scope" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("scope")}
                    >
                      <span>{t("Scope")}</span>
                      {renderSortIcon("scope")}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "userCount" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("userCount")}
                    >
                      <span>{t("members")}</span>
                      {renderSortIcon("userCount")}
                    </button>
                  </th>
                  <th>{t("What they can do")}</th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "branch" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("branch")}
                    >
                      <span>{t("Branch · Added by")}</span>
                      {renderSortIcon("branch")}
                    </button>
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredRoles.map((role) => {
                  const checked = selectedIds.includes(role.id);
                  const capabilities = summarizeRoleCapabilities(role)
                    .map((item) => t(item))
                    .join(", ");
                  return (
                    <tr
                      key={role.id}
                      className={checked ? "is-selected-row" : undefined}
                    >
                      <td className="team-checkbox-col">
                        <input
                          type="checkbox"
                          className="team-checkbox"
                          checked={checked}
                          aria-label={`${t("Select")} ${role.name}`}
                          onChange={() => toggleSelectRow(role.id)}
                        />
                      </td>
                      <td>
                        <strong>{role.name}</strong>
                      </td>
                      <td data-label={t("Scope")}>
                        {t(roleScopeLabel(role.scope))}
                      </td>
                      <td data-label={t("Members")}>
                        {role.userCount.toLocaleString(
                          locale === "en" ? "en-IN" : `${locale}-IN`,
                        )}{" "}
                        {role.userCount === 1 ? t("member") : t("members")}
                      </td>
                      <td data-label={t("Permissions")}>{capabilities}</td>
                      <td data-label={t("Branch")}>
                        <RecordOwnershipCell
                          branchNames={role.branchNames}
                          agencyWide
                          addedBy={role.addedBy}
                          fallbackActor="System"
                        />
                      </td>
                      <td>
                        <div className="icon-actions-group">
                          <Link
                            href={`/dashboard/roles/${encodeURIComponent(role.id)}`}
                            className="icon-action-btn is-view"
                            title={t("View")}
                            aria-label={`${t("View")} ${role.name}`}
                          >
                            <Eye size={15} aria-hidden="true" />
                          </Link>
                          {canManageRoles && (
                            <Link
                              href={`/dashboard/roles/${encodeURIComponent(role.id)}/edit`}
                              className="icon-action-btn is-edit"
                              title={t("Edit")}
                              aria-label={`${t("Edit")} ${role.name}`}
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </Link>
                          )}
                          {canManageRoles && !role.isSystem && (
                            <button
                              type="button"
                              className="icon-action-btn is-danger"
                              disabled={bulkDeleting}
                              aria-label={`${t("Delete")} ${role.name}`}
                              title={t("Delete")}
                              onClick={() => setDeleteTarget(role)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <UnifiedDeleteModal
        open={confirmBulkOpen}
        title="Delete selected roles?"
        name={`${deletableSelected.length} ${t("selected")}`}
        kind="role"
        message="Members assigned to deleted roles may lose access until reassigned."
        confirmLabel="Delete"
        busy={bulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
        onClose={() => setConfirmBulkOpen(false)}
      />

      <UnifiedDeleteModal
        open={Boolean(deleteTarget)}
        title="Delete role?"
        name={deleteTarget?.name ?? ""}
        kind="role"
        message="Members assigned to this role may lose access until reassigned."
        confirmLabel="Delete"
        busy={bulkDeleting}
        onConfirm={() => void confirmDeleteSingleRole()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
