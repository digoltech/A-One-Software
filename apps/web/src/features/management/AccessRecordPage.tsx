"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  Eye,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Shield,
} from "lucide-react";
import {
  customizeWorkspaceMember,
  getWorkspaceRoles,
  saveWorkspaceRole,
  type PermissionOption,
  type WorkspaceMember,
  type WorkspaceRole,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { CustomSelect } from "../../ui/CustomSelect";
import {
  getInitials,
  isCellGranted,
  PERMISSION_MATRIX_ROWS,
  type MatrixAction,
} from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";

const MATRIX_ACTIONS: { id: MatrixAction; label: string }[] = [
  { id: "view", label: "View" },
  { id: "add", label: "Add" },
  { id: "edit", label: "Edit" },
  { id: "delete", label: "Delete" },
];

export function AccessRecordPage({
  kind,
  mode,
  id,
  initialAgencyId,
  copyId,
}: {
  kind: "role" | "member";
  mode: "new" | "detail" | "edit";
  id?: string;
  initialAgencyId?: string;
  copyId?: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();

  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [availablePermissions, setAvailablePermissions] = useState<
    PermissionOption[]
  >([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);

  const [name, setName] = useState("");
  const [scope, setScope] = useState<"BRANCH" | "AGENCY">("BRANCH");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const downloadRef = useRef<HTMLDivElement>(null);

  const canManage =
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
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [downloadMenuOpen]);

  useEffect(() => {
    let active = true;
    void getWorkspaceRoles(
      initialAgencyId ?? user?.agencyId ?? undefined,
      "all",
    )
      .then((res) => {
        if (!active) return;
        setRoles(res.roles);
        setAvailablePermissions(res.permissions);
        setMembers(res.users);

        const targetRoleId =
          kind === "role"
            ? (copyId ?? id)
            : res.users.find((u) => u.id === id)?.roleId;

        if (kind === "member" && id) {
          const member = res.users.find((u) => u.id === id);
          if (member) {
            const memberRole = res.roles.find((r) => r.id === member.roleId);
            setName(
              mode === "edit"
                ? `${member.firstName} ${member.lastName}`.trim() + " Access"
                : (memberRole?.name ??
                    `${member.firstName} ${member.lastName}`),
            );
            setScope(memberRole?.scope === "BRANCH" ? "BRANCH" : "AGENCY");
            setSelectedCodes(memberRole?.permissions ?? []);
          }
        } else if (targetRoleId) {
          const role = res.roles.find((r) => r.id === targetRoleId);
          if (role) {
            setName(copyId ? `${role.name} Copy` : role.name);
            setScope(role.scope === "BRANCH" ? "BRANCH" : "AGENCY");
            setSelectedCodes(role.permissions);
          }
        } else if (mode === "new") {
          setSelectedCodes([
            "booking:read",
            "booking:create",
            "finance:payment",
            "trip:read",
            "trip:create",
            "finance:read",
            "bus:read",
            "driver:read",
          ]);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load role",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, mode, id, copyId, initialAgencyId, user?.agencyId]);

  const currentRole = useMemo(() => {
    if (kind === "role" && id) return roles.find((r) => r.id === id) ?? null;
    if (kind === "member" && id) {
      const m = members.find((u) => u.id === id);
      return m ? (roles.find((r) => r.id === m.roleId) ?? null) : null;
    }
    return null;
  }, [kind, id, roles, members]);

  const roleMembers = useMemo(() => {
    if (!currentRole) return [];
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (m.roleId !== currentRole.id) return false;
      if (!q) return true;
      const full =
        `${m.firstName} ${m.lastName} ${m.branchName ?? ""}`.toLowerCase();
      return full.includes(q);
    });
  }, [currentRole, members, memberSearch]);

  const availableSet = useMemo(
    () => new Set(availablePermissions.map((p) => p.code)),
    [availablePermissions],
  );

  function toggleMatrixCell(codes: string[]) {
    if (mode === "detail") return;
    const validCodes = availableSet.size
      ? codes.filter((c) => availableSet.has(c))
      : codes;
    if (validCodes.length === 0) return;

    setSelectedCodes((current) => {
      const hasAny = validCodes.some((c) => current.includes(c));
      if (hasAny) {
        return current.filter((c) => !validCodes.includes(c));
      }
      return [...new Set([...current, ...validCodes])];
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "detail" || saving) return;
    if (name.trim().length < 2) {
      setError(t("Enter a valid role name."));
      return;
    }
    if (selectedCodes.length === 0) {
      setError(t("Choose at least one permission"));
      return;
    }

    setSaving(true);
    setError("");
    try {
      const filteredPerms = availableSet.size
        ? selectedCodes.filter((c) => availableSet.has(c))
        : selectedCodes;

      if (kind === "member" && id) {
        await customizeWorkspaceMember(id, {
          agencyId: initialAgencyId ?? user?.agencyId ?? undefined,
          name: name.trim(),
          scope,
          permissions: filteredPerms,
        });
        router.push(`/dashboard/team/${encodeURIComponent(id)}`);
      } else {
        const saved = await saveWorkspaceRole({
          ...(mode === "edit" && id ? { id } : {}),
          agencyId: initialAgencyId ?? user?.agencyId ?? undefined,
          name: name.trim(),
          scope,
          permissions: filteredPerms,
        });
        router.push(`/dashboard/roles/${encodeURIComponent(saved.id)}`);
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save role");
      setSaving(false);
    }
  }

  async function exportRoleMembers(format: ExportFormat) {
    setDownloadMenuOpen(false);
    if (!currentRole) return;
    setExporting(true);
    try {
      await downloadTable(
        `${currentRole.name} Members`,
        [
          {
            header: "Member",
            values: roleMembers.map((m) =>
              `${m.firstName} ${m.lastName}`.trim(),
            ),
          },
          { header: "Email", values: roleMembers.map((m) => m.email) },
          {
            header: "Branch",
            values: roleMembers.map((m) => m.branchName ?? "All branches"),
          },
          {
            header: "Status",
            values: roleMembers.map((m) =>
              m.status === "ACTIVE" ? "Active" : "Closed",
            ),
          },
        ],
        format,
        currentRole.code.toLowerCase(),
      );
    } finally {
      setExporting(false);
    }
  }

  const backHref =
    kind === "member" && id
      ? `/dashboard/team/${encodeURIComponent(id)}`
      : mode === "edit" && id
        ? `/dashboard/roles/${encodeURIComponent(id)}`
        : "/dashboard/roles";

  const nameValid = name.trim().length >= 2;

  if (mode === "detail") {
    return (
      <div className="team-shell">
        <div className="team-header-row">
          <div className="team-title-wrap">
            <Link
              href="/dashboard/roles"
              className="team-back-circle"
              aria-label={t("Back to list")}
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </Link>
            <div className="team-title-group">
              <h1>{currentRole?.name ?? t("Roles")}</h1>
              <p className="team-subtitle">{t("Role details")}</p>
            </div>
          </div>

          {canManage && currentRole && (
            <div className="team-header-actions">
              <Link
                href={`/dashboard/roles/${encodeURIComponent(currentRole.id)}/edit`}
                className="icon-action-btn is-lg is-edit"
                title={t("Edit")}
                aria-label={`${t("Edit")} ${currentRole.name}`}
              >
                <Pencil size={16} aria-hidden="true" />
              </Link>
              <Link
                href={`/dashboard/team/new?roleId=${encodeURIComponent(currentRole.id)}`}
                className="team-primary-pill"
              >
                <Plus size={16} aria-hidden="true" />
                <span>{t("New member in this role")}</span>
              </Link>
            </div>
          )}
        </div>

        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="team-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : (
          <>
            <div className="team-card">
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                {t("Permissions")}
              </h2>

              <table className="perm-matrix-table">
                <thead>
                  <tr>
                    <th>{t("Feature")}</th>
                    {MATRIX_ACTIONS.map((action) => (
                      <th key={action.id}>{t(action.label)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSION_MATRIX_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td>{t(row.label)}</td>
                      {MATRIX_ACTIONS.map((action) => {
                        const granted = isCellGranted(
                          selectedCodes,
                          row.actions[action.id],
                        );
                        return (
                          <td key={action.id}>
                            <button
                              type="button"
                              disabled
                              aria-label={`${row.label} ${action.label}: ${granted ? "granted" : "not granted"}`}
                              className={`perm-toggle-box ${granted ? "is-checked" : ""}`}
                            >
                              {granted && (
                                <Check size={14} aria-hidden="true" />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="team-card">
              <div className="team-header-row" style={{ alignItems: "center" }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                  {t("Members in this role")} ({roleMembers.length})
                </h2>

                <div className="team-header-actions">
                  <button
                    type="button"
                    className="team-back-circle"
                    aria-label={t("Search")}
                    onClick={() => setMemberSearchOpen((open) => !open)}
                  >
                    <Search size={15} aria-hidden="true" />
                  </button>

                  <div className="team-download-wrap" ref={downloadRef}>
                    <button
                      type="button"
                      className="team-small-neutral-pill"
                      disabled={exporting || roleMembers.length === 0}
                      onClick={() => setDownloadMenuOpen((open) => !open)}
                    >
                      <Download size={14} aria-hidden="true" />
                      <span>{t("Download")}</span>
                    </button>
                    {downloadMenuOpen && (
                      <div className="team-download-menu" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void exportRoleMembers("csv")}
                        >
                          CSV (.csv)
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void exportRoleMembers("xlsx")}
                        >
                          Excel (.xlsx)
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void exportRoleMembers("pdf")}
                        >
                          PDF (.pdf)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {memberSearchOpen && (
                <div className="team-search-box" style={{ flex: "none" }}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    className="team-search-input"
                    value={memberSearch}
                    onChange={(event) => setMemberSearch(event.target.value)}
                    placeholder={t("Search name or email")}
                  />
                </div>
              )}

              {roleMembers.length === 0 ? (
                <p className="team-subtitle">No members in this role yet.</p>
              ) : (
                <div className="team-table-scroll">
                  <table className="team-table">
                    <thead>
                      <tr>
                        <th>{t("Member")}</th>
                        <th>{t("Branch")}</th>
                        <th>{t("Status")}</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {roleMembers.map((member) => {
                        const isActive = member.status === "ACTIVE";
                        return (
                          <tr key={member.id}>
                            <td>
                              <Link
                                href={`/dashboard/team/${encodeURIComponent(member.id)}`}
                                className="team-member-cell"
                              >
                                <span className="team-avatar-circle">
                                  {getInitials(
                                    member.firstName,
                                    member.lastName,
                                  )}
                                </span>
                                <span className="team-member-name">
                                  {member.firstName} {member.lastName}
                                </span>
                              </Link>
                            </td>
                            <td>{member.branchName ?? t("All branches")}</td>
                            <td>
                              <span
                                className={`team-status-pill ${isActive ? "is-active" : "is-closed"}`}
                              >
                                {isActive ? t("Active") : t("Closed")}
                              </span>
                            </td>
                            <td>
                              <div className="icon-actions-group">
                                <Link
                                  href={`/dashboard/team/${encodeURIComponent(member.id)}`}
                                  className="icon-action-btn is-view"
                                  title={t("View")}
                                  aria-label={`${t("View")} ${member.firstName} ${member.lastName}`}
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </Link>
                                <Link
                                  href={`/dashboard/roles/members/${encodeURIComponent(member.id)}/edit`}
                                  className="icon-action-btn is-soft-brand"
                                  title={t("Access")}
                                  aria-label={`${t("Access")} ${member.firstName} ${member.lastName}`}
                                >
                                  <Shield size={15} aria-hidden="true" />
                                </Link>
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
          </>
        )}
      </div>
    );
  }

  return (
    <div className="team-shell" style={{ maxWidth: 1060 }}>
      <div className="team-header-row">
        <div className="team-title-wrap">
          <Link
            href={backHref}
            className="team-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="team-title-group">
            <h1>{mode === "edit" ? t("Edit role") : t("New role")}</h1>
            <p className="team-subtitle">
              {t("Set name and choose permissions")}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="team-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="team-loading" role="status">
            <LoaderCircle size={18} className="spin" aria-hidden="true" />
            <span>{t("Loading…")}</span>
          </div>
        ) : (
          <>
            <div className="team-editor-grid">
              <label className="team-editor-field">
                <span className="team-field-caption">{t("Role name")}</span>
                <div
                  className={`team-input-shell ${nameValid ? "is-valid" : ""}`}
                >
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    maxLength={80}
                    placeholder="Sales Agent"
                  />
                  {nameValid && (
                    <Check
                      size={16}
                      className="team-valid-check"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </label>

              <label className="team-editor-field">
                <span className="team-field-caption">{t("Scope")}</span>
                <CustomSelect
                  className="team-editor-select"
                  value={scope}
                  onChange={(event) =>
                    setScope(event.target.value as "BRANCH" | "AGENCY")
                  }
                >
                  <option value="BRANCH">{t("My branch only")}</option>
                  <option value="AGENCY">{t("Whole agency")}</option>
                </CustomSelect>
              </label>
            </div>

            <table className="perm-matrix-table">
              <thead>
                <tr>
                  <th>{t("Feature")}</th>
                  {MATRIX_ACTIONS.map((action) => (
                    <th key={action.id}>{t(action.label)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERMISSION_MATRIX_ROWS.map((row) => (
                  <tr key={row.id}>
                    <td>{t(row.label)}</td>
                    {MATRIX_ACTIONS.map((action) => {
                      const granted = isCellGranted(
                        selectedCodes,
                        row.actions[action.id],
                      );
                      return (
                        <td key={action.id}>
                          <button
                            type="button"
                            aria-pressed={granted}
                            aria-label={`${row.label} ${action.label}`}
                            className={`perm-toggle-box ${granted ? "is-checked" : ""}`}
                            onClick={() =>
                              toggleMatrixCell(row.actions[action.id])
                            }
                          >
                            {granted && <Check size={14} aria-hidden="true" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="perm-warning-banner" role="note">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{t("Choose at least one permission")}</span>
            </div>

            <div className="team-header-actions">
              <button
                type="submit"
                className="team-primary-pill"
                disabled={saving}
              >
                <Check size={16} aria-hidden="true" />
                <span>{saving ? t("Loading…") : t("Save role")}</span>
              </button>
              <Link href={backHref} className="team-cancel-pill">
                {t("Cancel")}
              </Link>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
