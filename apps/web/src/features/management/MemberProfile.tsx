"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  LoaderCircle,
  Pencil,
  Shield,
  X,
} from "lucide-react";
import {
  activateAgent,
  deactivateAgent,
  getAgentPerformance,
  getBranches,
  getTeamMemberProfile,
  type AgentPerformance,
  type Branch,
  type TeamMemberProfile,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { formatLocalizedDate } from "../../i18n/dictionaries";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import {
  formatCompactTeamRupees,
  formatTeamPhoneDisplay,
  getInitials,
} from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";

export function MemberProfile({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();

  const [member, setMember] = useState<TeamMemberProfile | null>(null);
  const [performance, setPerformance] = useState<AgentPerformance | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState("");

  const canEdit =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("agent:update"));

  useEffect(() => {
    let active = true;
    void Promise.all([
      getTeamMemberProfile(id),
      getAgentPerformance(id).catch(() => null),
      user?.agencyId
        ? getBranches(user.agencyId).catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([profileRes, perfRes, branchRows]) => {
        if (!active) return;
        setMember(profileRes);
        setPerformance(perfRes);
        setBranches((branchRows as Branch[]) ?? []);
        setError("");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load member",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user?.agencyId]);

  async function toggleStatus() {
    if (!member || statusBusy) return;
    setStatusBusy(true);
    try {
      if (member.status === "ACTIVE") {
        await deactivateAgent(member.id);
      } else {
        await activateAgent(member.id);
      }
      const updated = await getTeamMemberProfile(member.id);
      setMember(updated);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update status",
      );
    } finally {
      setStatusBusy(false);
    }
  }

  const branchLabel = (() => {
    if (!member) return "—";
    if (member.branchIds?.length && branches.length) {
      const map = new Map(branches.map((b) => [b.id, b.name]));
      const names = member.branchIds
        .map((bid) => map.get(bid))
        .filter((name): name is string => Boolean(name));
      if (names.length) return names.join(", ");
    }
    return member.branch?.name ?? t("All branches");
  })();

  const statusMeta = !member
    ? { label: "", className: "" }
    : member.status !== "ACTIVE"
      ? { label: t("Closed"), className: "is-closed" }
      : member.invited
        ? { label: t("Invited"), className: "is-invited" }
        : { label: t("Active"), className: "is-active" };

  const thisMonthBookings = performance?.thisMonthBookings ?? 0;
  const thisMonthSales = performance?.thisMonthSales ?? 0;
  const cancelRequestsSent = performance?.cancelRequestsSent ?? 0;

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
            <h1>{t("Member")}</h1>
            <p className="team-subtitle">{t("Profile")}</p>
          </div>
        </div>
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
        member && (
          <>
            <div className="team-card">
              <div className="member-top-row">
                <div className="member-identity">
                  <span className="team-avatar-circle is-large">
                    {getInitials(member.firstName, member.lastName)}
                  </span>
                  <div>
                    <h2>
                      {member.firstName} {member.lastName}
                    </h2>
                    <p>
                      {member.role.name} ·{" "}
                      {member.branch?.name ?? t("All branches")}
                    </p>
                  </div>
                </div>

                <span className={`team-status-pill ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
              </div>

              <div className="member-info-grid">
                <div className="member-info-item">
                  <span className="member-info-label">{t("Mobile")}</span>
                  <span className="member-info-value">
                    {formatTeamPhoneDisplay(member.phone)}
                  </span>
                </div>

                <div className="member-info-item">
                  <span className="member-info-label">{t("Email")}</span>
                  <span className="member-info-value">{member.email}</span>
                </div>

                <div className="member-info-item">
                  <span className="member-info-label">{t("Joined")}</span>
                  <span className="member-info-value">
                    {formatLocalizedDate(locale, member.createdAt, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>

                <div className="member-info-item">
                  <span className="member-info-label">{t("Role")}</span>
                  <span className="member-info-value">{member.role.name}</span>
                </div>

                <div className="member-info-item">
                  <span className="member-info-label">{t("Branch")}</span>
                  <span className="member-info-value">{branchLabel}</span>
                </div>

                <div className="member-info-item">
                  <span className="member-info-label">{t("Last login")}</span>
                  <span className="member-info-value">
                    {member.lastLoginAt
                      ? formatLocalizedDate(locale, member.lastLoginAt, {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "—"}
                  </span>
                </div>
              </div>

              {canEdit && (
                <div className="member-actions-row">
                  <Link
                    href={`/dashboard/team/${encodeURIComponent(member.id)}/edit`}
                    className="icon-action-btn is-lg is-edit"
                    title={t("Edit details")}
                    aria-label={t("Edit details")}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </Link>

                  <Link
                    href={`/dashboard/roles/members/${encodeURIComponent(member.id)}/edit`}
                    className="icon-action-btn is-lg is-soft-brand"
                    title={t("Change access")}
                    aria-label={t("Change access")}
                  >
                    <Shield size={16} aria-hidden="true" />
                  </Link>

                  {member.id !== user?.id && (
                    <button
                      type="button"
                      className={`icon-action-btn is-lg ${member.status === "ACTIVE" ? "is-danger" : "is-restore"}`}
                      disabled={statusBusy}
                      title={
                        member.status === "ACTIVE"
                          ? t("Close account")
                          : t("Active")
                      }
                      aria-label={
                        member.status === "ACTIVE"
                          ? t("Close account")
                          : t("Active")
                      }
                      onClick={() => void toggleStatus()}
                    >
                      {member.status === "ACTIVE" ? (
                        <X size={16} aria-hidden="true" />
                      ) : (
                        <Check size={16} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="team-card">
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                {t("This month's work")}
              </h2>

              <div className="member-work-grid">
                <div className="member-metric-box">
                  <span className="member-metric-title">{t("Bookings")}</span>
                  <span className="member-metric-value">
                    {thisMonthBookings}
                  </span>
                  <span className="member-metric-sub">{t("This month")}</span>
                </div>

                <div className="member-metric-box">
                  <span className="member-metric-title">{t("Sales")}</span>
                  <span className="member-metric-value">
                    {formatCompactTeamRupees(thisMonthSales, locale)}
                  </span>
                  <span className="member-metric-sub">{t("From tickets")}</span>
                </div>

                <div className="member-metric-box">
                  <span className="member-metric-title">
                    {t("Cancel requests")}
                  </span>
                  <span className="member-metric-value">
                    {cancelRequestsSent}
                  </span>
                  <span className="member-metric-sub">{t("Sent")}</span>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
