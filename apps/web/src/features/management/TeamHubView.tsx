"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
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
  Users,
  X,
} from "lucide-react";
import {
  deleteAgent,
  getAgentsPage,
  getWorkspaceRoles,
  restoreManagementRecord,
  type ManagementRecord,
  type WorkspaceRole,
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
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { getInitials } from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";

type MemberSortId = "name" | "role" | "branch" | "status" | "updatedAt";

const PAGE_SIZE = 15;

export function TeamHubView() {
  const t = useTranslations();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const branchParam = searchParams.get("branchId") ?? "";
  const confirm = useConfirmation();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();

  const [rows, setRows] = useState<ManagementRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState(branchParam);
  const [prevBranchParam, setPrevBranchParam] = useState(branchParam);
  if (prevBranchParam !== branchParam) {
    setPrevBranchParam(branchParam);
    setBranchFilter(branchParam);
    setPage(1);
  }
  const [roleFilter, setRoleFilter] = useState("");
  const [inviteStatusFilter, setInviteStatusFilter] = useState<
    "" | "ACTIVE" | "INVITED" | "INACTIVE"
  >("");
  const [moreOpen, setMoreOpen] = useState(false);

  const [sort, setSort] = useState<{
    id: MemberSortId;
    direction: "asc" | "desc";
  }>({
    id: "updatedAt",
    direction: "desc",
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<RecordVisibility>("active");
  const [memberDrafts, setMemberDrafts] = useState<EntityDraft[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [selectedMenuOpen, setSelectedMenuOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);
  const selectedDownloadRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const agencyId = user?.agencyId ?? "default";
  const canManageRoles =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("agent:update"));
  const canCreateMember =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("agent:create"));
  const canDeleteMember =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("agent:delete"));

  useEffect(() => {
    let active = true;
    void getWorkspaceRoles(user?.agencyId ?? undefined, "active")
      .then((res) => {
        if (active) setRoles(res.roles);
      })
      .catch(() => {
        // Non-fatal; role filter stays empty.
      });
    return () => {
      active = false;
    };
  }, [user?.agencyId]);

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

  const loadMembers = useCallback(async () => {
    setMemberDrafts(loadEntityDrafts("agents"));
    if (visibility === "drafts") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await getAgentsPage(
        agencyId,
        page,
        search.trim(),
        "",
        branchFilter,
        visibility,
        {
          limit: PAGE_SIZE,
          roleId: roleFilter || undefined,
          inviteStatus: inviteStatusFilter || undefined,
          sortBy: sort.id,
          sortDirection: sort.direction,
        },
      );
      setRows(res.data);
      setTotal(res.meta.total);
      setPages(res.meta.totalPages);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load team");
    } finally {
      setLoading(false);
    }
  }, [
    agencyId,
    page,
    search,
    branchFilter,
    roleFilter,
    inviteStatusFilter,
    sort,
    visibility,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMembers();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadMembers]);

  const selectedRecords = useMemo(() => {
    const set = new Set(selectedIds);
    return rows.filter((row) => set.has(row.id));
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

  const hasAnyFilter = Boolean(
    search.trim() || branchFilter || roleFilter || inviteStatusFilter,
  );

  function toggleSort(columnId: Exclude<MemberSortId, "updatedAt">) {
    setPage(1);
    setSort((current) => ({
      id: columnId,
      direction:
        current.id === columnId && current.direction === "asc" ? "desc" : "asc",
    }));
  }

  function renderSortIcon(columnId: Exclude<MemberSortId, "updatedAt">) {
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
    const pageIds = rows.map((r) => r.id);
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
    setBranchFilter("");
    setRoleFilter("");
    setInviteStatusFilter("");
    setPage(1);
  }

  function branchDisplayOf(row: ManagementRecord): string {
    if (Array.isArray(row.branchNames) && row.branchNames.length > 0) {
      return row.branchNames.join(", ");
    }
    if (row.branchName) return row.branchName;
    return t("All branches");
  }

  function statusMeta(row: ManagementRecord): {
    label: string;
    className: string;
  } {
    if (row.status !== "ACTIVE") {
      return { label: t("Closed"), className: "is-closed" };
    }
    if (row.invited) {
      return { label: t("Invited"), className: "is-invited" };
    }
    return { label: t("Active"), className: "is-active" };
  }

  async function buildAndExport(
    records: ManagementRecord[],
    format: ExportFormat,
    suffix: string,
  ) {
    await downloadTable(
      "Team",
      [
        {
          header: "Member",
          values: records.map((r) =>
            `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim(),
          ),
        },
        { header: "Email", values: records.map((r) => String(r.email ?? "")) },
        {
          header: "Role",
          values: records.map((r) => String(r.roleName ?? "")),
        },
        { header: "Branch", values: records.map((r) => branchDisplayOf(r)) },
        { header: "Status", values: records.map((r) => statusMeta(r).label) },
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
        const res = await getAgentsPage(
          agencyId,
          nextPage,
          search.trim(),
          "",
          branchFilter,
          "active",
          {
            limit: 100,
            roleId: roleFilter || undefined,
            inviteStatus: inviteStatusFilter || undefined,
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
    } finally {
      setExporting(false);
    }
  }

  async function handleBulkDelete() {
    if (selectedRecords.length === 0 || bulkDeleting) return;
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: `${t("Yes, remove")} (${selectedRecords.length})`,
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      for (const member of selectedRecords) {
        await deleteAgent(member.id);
      }
      setSelectedIds([]);
      await loadMembers();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove members",
      );
      await loadMembers();
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleDeleteSingleMember(member: ManagementRecord) {
    if (bulkDeleting) return;
    const name = `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim();
    const accepted = await confirm({
      title: t("Remove selected?"),
      description: name || member.email || "",
      confirmLabel: t("Yes, remove"),
      destructive: true,
    });
    if (!accepted) return;
    setBulkDeleting(true);
    setError("");
    try {
      await deleteAgent(member.id);
      setSelectedIds((prev) => prev.filter((id) => id !== member.id));
      await loadMembers();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove member",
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
    <div className="team-shell">
      <div className="team-header-row">
        <div className="team-title-group">
          <h1>{t("Team")}</h1>
          <p className="team-subtitle">
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}{" "}
            {total === 1 ? t("member") : t("members")}
          </p>
        </div>

        <div className="team-header-actions">
          {canManageRoles && (
            <Link href="/dashboard/roles" className="team-outline-pill">
              <Shield size={16} aria-hidden="true" />
              <span>{t("Roles")}</span>
            </Link>
          )}
          {canCreateMember && (
            <Link href="/dashboard/team/new" className="team-primary-pill">
              <Plus size={16} aria-hidden="true" />
              <span>{t("Add member")}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="team-toolbar">
        <div className="team-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="team-search-input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("Search name or email")}
            aria-label={t("Search name or email")}
          />
          {search && (
            <button
              type="button"
              className="team-search-clear"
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

        <div className="team-download-wrap" ref={downloadRef}>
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
            <div className="team-download-menu" role="menu">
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

      <div className="team-dropdown-row">
        <RecordVisibilitySelect
          ariaLabel="Filter records"
          className="team-dropdown"
          value={visibility}
          draftCount={memberDrafts.length}
          onChange={(next) => {
            setVisibility(next);
            setPage(1);
          }}
        />

        <CustomSelect
          aria-label={t("Branch")}
          className={`team-dropdown ${branchFilter ? "is-active" : ""}`}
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

        <CustomSelect
          aria-label={t("Role")}
          className={`team-dropdown ${roleFilter ? "is-active" : ""}`}
          value={roleFilter}
          onChange={(event) => {
            setRoleFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("Role: All")}</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </CustomSelect>

        <CustomSelect
          aria-label={t("Status")}
          className={`team-dropdown ${inviteStatusFilter ? "is-active" : ""}`}
          value={inviteStatusFilter}
          onChange={(event) => {
            setInviteStatusFilter(
              event.target.value as "" | "ACTIVE" | "INVITED" | "INACTIVE",
            );
            setPage(1);
          }}
        >
          <option value="">{t("Status: All")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="INVITED">{t("Invited")}</option>
          <option value="INACTIVE">{t("Closed")}</option>
        </CustomSelect>

        <button
          type="button"
          className={`icon-action-btn is-lg ${moreOpen ? "is-active" : ""}`}
          aria-expanded={moreOpen}
          aria-label={t("Filter")}
          title={t("Filter")}
          style={{ marginLeft: "auto" }}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      </div>

      {moreOpen && hasAnyFilter && (
        <div className="team-dropdown-row">
          <button
            type="button"
            className="team-reset-btn"
            onClick={clearAllFilters}
          >
            {t("Clear filters")}
          </button>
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

          {canDeleteMember && (
            <button
              type="button"
              className="icon-action-btn is-danger"
              disabled={selectedIds.length === 0 || bulkDeleting}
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
        {visibility === "drafts" ? (
          <DraftsTable
            rows={memberDrafts.map((draft) => ({
              id: draft.id,
              title: draft.title,
              subtitle: draft.subtitle,
              updatedAt: draft.updatedAt,
              resumeHref: `/dashboard/team/new?draftId=${encodeURIComponent(draft.id)}`,
            }))}
            columns={{ primary: "Member", secondary: "Email" }}
            emptyTitle="No member drafts"
            emptyDescription="Unfinished team members you leave before saving will appear here."
            emptyIcon={<Users size={24} aria-hidden="true" />}
            tableClassName="team-table"
            scrollClassName="team-table-scroll"
            emptyClassName="team-empty"
            onDeleteDrafts={(ids) => {
              for (const id of ids) deleteEntityDraft("agents", id);
              setMemberDrafts(loadEntityDrafts("agents"));
            }}
          />
        ) : loading ? (
          <div className="team-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="team-empty">
            <Users size={24} aria-hidden="true" />
            <strong>No team members found</strong>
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
                      checked={allOnPageSelected}
                      aria-label={t("Select all")}
                      onChange={toggleSelectAllOnPage}
                    />
                  </th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "name" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("name")}
                    >
                      <span>{t("Member")}</span>
                      {renderSortIcon("name")}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "role" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("role")}
                    >
                      <span>{t("Role")}</span>
                      {renderSortIcon("role")}
                    </button>
                  </th>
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
                  <th>
                    <button
                      type="button"
                      className={`team-sort-btn ${sort.id === "status" ? "is-sorted" : ""}`}
                      onClick={() => toggleSort("status")}
                    >
                      <span>{t("Status")}</span>
                      {renderSortIcon("status")}
                    </button>
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((member) => {
                  const checked = selectedIds.includes(member.id);
                  const fullName =
                    `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim();
                  const pill = statusMeta(member);
                  return (
                    <tr
                      key={member.id}
                      className={checked ? "is-selected-row" : undefined}
                    >
                      <td className="team-checkbox-col">
                        <input
                          type="checkbox"
                          className="team-checkbox"
                          checked={checked}
                          aria-label={`${t("Select")} ${fullName}`}
                          onChange={() => toggleSelectRow(member.id)}
                        />
                      </td>
                      <td>
                        <Link
                          href={`/dashboard/team/${encodeURIComponent(member.id)}`}
                          className="team-member-cell"
                        >
                          <span className="team-avatar-circle">
                            {getInitials(member.firstName, member.lastName)}
                          </span>
                          <span className="team-member-name">
                            {fullName || member.email || "—"}
                          </span>
                        </Link>
                      </td>
                      <td data-label={t("Role")}>{member.roleName ?? "—"}</td>
                      <td data-label={t("Branch")}>
                        <RecordOwnershipCell
                          branchNames={member.branchNames}
                          branchName={branchDisplayOf(member)}
                          addedBy={member.addedBy}
                          fallbackActor="Owner"
                        />
                      </td>
                      <td data-label={t("Status")}>
                        <span
                          className={`team-status-pill ${member.deletedAt ? "is-inactive" : pill.className}`}
                        >
                          {member.deletedAt ? t("Deleted") : pill.label}
                        </span>
                      </td>
                      <td>
                        <div className="icon-actions-group">
                          {member.deletedAt ? (
                            canDeleteMember && (
                              <button
                                type="button"
                                className="tickets-view-btn"
                                disabled={restoringId === member.id}
                                onClick={async () => {
                                  setRestoringId(member.id);
                                  try {
                                    await restoreManagementRecord(
                                      "agents",
                                      member.id,
                                    );
                                    await loadMembers();
                                  } catch (cause) {
                                    setError(
                                      cause instanceof Error
                                        ? cause.message
                                        : "Unable to restore member",
                                    );
                                  } finally {
                                    setRestoringId(null);
                                  }
                                }}
                              >
                                {restoringId === member.id
                                  ? t("Restoring…")
                                  : t("Restore")}
                              </button>
                            )
                          ) : (
                            <>
                              <Link
                                href={`/dashboard/team/${encodeURIComponent(member.id)}`}
                                className="icon-action-btn is-view"
                                title={t("View")}
                                aria-label={`${t("View")} ${fullName || member.email || ""}`}
                              >
                                <Eye size={15} aria-hidden="true" />
                              </Link>
                              {canManageRoles && (
                                <Link
                                  href={`/dashboard/team/${encodeURIComponent(member.id)}/edit`}
                                  className="icon-action-btn is-edit"
                                  title={t("Edit")}
                                  aria-label={`${t("Edit")} ${fullName || member.email || ""}`}
                                >
                                  <Pencil size={15} aria-hidden="true" />
                                </Link>
                              )}
                              {canDeleteMember && member.id !== user?.id && (
                                <button
                                  type="button"
                                  className="icon-action-btn is-danger"
                                  disabled={bulkDeleting}
                                  title={t("Delete")}
                                  aria-label={`${t("Delete")} ${fullName || member.email || ""}`}
                                  onClick={() =>
                                    void handleDeleteSingleMember(member)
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
        )}
      </div>

      {total > 0 && (
        <div className="team-pagination">
          <span className="team-range-text">
            {startIndex}–{endIndex} /{" "}
            {total.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`)}
          </span>
          <div className="team-page-numbers">
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`team-page-btn ${page === pageNumber ? "is-active" : ""}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
