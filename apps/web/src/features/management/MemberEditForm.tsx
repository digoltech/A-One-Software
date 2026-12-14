"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, LoaderCircle, Mail } from "lucide-react";
import {
  getBranches,
  getTeamMemberProfile,
  updateAgent,
  type Branch,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  formatTeamPhoneSubmit,
  splitMemberFullName,
  stripTeamIndiaPrefix,
} from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";
import { RequiredMark } from "../../ui/RequiredMark";

export function MemberEditForm({ id }: { id: string }) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      getTeamMemberProfile(id),
      user?.agencyId
        ? getBranches(user.agencyId).catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([profile, branchRows]) => {
        if (!active) return;
        setFullName(`${profile.firstName} ${profile.lastName}`.trim());
        setPhone(stripTeamIndiaPrefix(profile.phone));
        setEmail(profile.email);
        const initialBranches = profile.branchIds?.length
          ? profile.branchIds
          : profile.branchId
            ? [profile.branchId]
            : [];
        setSelectedBranchIds(initialBranches);
        setStatus(profile.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
        setBranches((branchRows as Branch[]) ?? []);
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

  function toggleBranch(branchId: string) {
    setSelectedBranchIds((current) =>
      current.includes(branchId)
        ? current.filter((item) => item !== branchId)
        : [...current, branchId],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fullName.trim()) {
      setError(t("Enter full name."));
      return;
    }
    const { firstName, lastName } = splitMemberFullName(fullName);
    setSaving(true);
    setError("");
    try {
      await updateAgent(id, {
        firstName,
        lastName,
        email: email.trim(),
        phone: formatTeamPhoneSubmit(phone) || undefined,
        branchId: selectedBranchIds[0] ?? null,
        branchIds: selectedBranchIds,
        status,
      });
      router.push(`/dashboard/team/${encodeURIComponent(id)}`);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update member",
      );
      setSaving(false);
    }
  }

  const backHref = `/dashboard/team/${encodeURIComponent(id)}`;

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
            <h1>{t("Edit member details")}</h1>
            <p className="team-subtitle">{fullName}</p>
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
                <span className="team-field-caption">
                  {t("Full name")}
                  <RequiredMark required />
                </span>
                <div className="team-input-shell">
                  <input
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    required
                  />
                </div>
              </label>

              <label className="team-editor-field">
                <span className="team-field-caption">
                  {t("Mobile (optional)")}
                </span>
                <div className="team-input-shell">
                  <span className="team-phone-prefix">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern={phone ? "[0-9]{10}" : undefined}
                    value={phone}
                    onChange={(event) =>
                      setPhone(
                        event.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    placeholder="9898022610"
                  />
                </div>
              </label>

              <label className="team-editor-field is-full">
                <span className="team-field-caption">
                  {t("Email")}
                  <RequiredMark required />
                </span>
                <div className="team-input-shell">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
              </label>

              {branches.length > 0 && (
                <div className="team-editor-field is-full">
                  <span className="team-field-caption">{t("Branch")}</span>
                  <div className="team-branch-chips">
                    {branches.map((branch) => {
                      const active = selectedBranchIds.includes(branch.id);
                      return (
                        <button
                          key={branch.id}
                          type="button"
                          className={`team-branch-chip ${active ? "is-active" : ""}`}
                          onClick={() => toggleBranch(branch.id)}
                        >
                          {branch.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="team-editor-field is-full">
                <span className="team-field-caption">{t("Status")}</span>
                <div className="team-status-segment">
                  <button
                    type="button"
                    className={`team-status-seg-btn ${status === "ACTIVE" ? "is-active" : ""}`}
                    onClick={() => setStatus("ACTIVE")}
                  >
                    {t("Active")}
                  </button>
                  <button
                    type="button"
                    className={`team-status-seg-btn ${status === "INACTIVE" ? "is-active" : ""}`}
                    onClick={() => setStatus("INACTIVE")}
                  >
                    {t("Closed")}
                  </button>
                </div>
              </div>
            </div>

            <div className="team-header-actions">
              <button
                type="submit"
                className="team-primary-pill"
                disabled={saving}
              >
                <Check size={16} aria-hidden="true" />
                <span>{saving ? t("Loading…") : t("Save")}</span>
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
