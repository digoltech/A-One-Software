"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, Mail } from "lucide-react";
import {
  createAgent,
  getBranches,
  getWorkspaceRoles,
  type Branch,
  type WorkspaceRole,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  formatTeamPhoneSubmit,
  splitMemberFullName,
} from "./team-roles-helpers";
import "../../styles/team-roles-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { RequiredMark } from "../../ui/RequiredMark";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";

export function TeamMemberNewForm({
  initialRoleId,
}: {
  initialRoleId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const savedRef = useRef(false);
  const t = useTranslations();
  const { user } = useAuth();
  const initialDraft = draftId
    ? getEntityDraft<{
        fullName?: string;
        email?: string;
        phone?: string;
        selectedBranchIds?: string[];
        roleId?: string;
      }>("agents", draftId)?.data
    : undefined;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState(initialDraft?.fullName ?? "");
  const [email, setEmail] = useState(initialDraft?.email ?? "");
  const [phone, setPhone] = useState(initialDraft?.phone ?? "");
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>(
    Array.isArray(initialDraft?.selectedBranchIds)
      ? initialDraft.selectedBranchIds
      : [],
  );
  const [roleId, setRoleId] = useState(
    initialRoleId ?? initialDraft?.roleId ?? "",
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useAutoSaveEntityDraft({
    resource: "agents",
    draftId,
    enabled: true,
    savedRef,
    getDraft: () => {
      if (!fullName.trim() && !email.trim() && !phone.trim()) {
        return null;
      }
      return {
        title: fullName.trim() || email.trim() || "Untitled member",
        subtitle: email.trim() || phone.trim() || undefined,
        data: {
          fullName,
          email,
          phone,
          selectedBranchIds,
          roleId,
        },
      };
    },
  });

  useEffect(() => {
    let active = true;
    const agencyId = user?.agencyId ?? "default";
    void Promise.all([
      getBranches(agencyId).catch(() => []),
      getWorkspaceRoles(user?.agencyId ?? undefined, "active").catch(() => ({
        roles: [] as WorkspaceRole[],
      })),
    ]).then(([branchRows, roleRes]) => {
      if (!active) return;
      const list = (branchRows as Branch[]) ?? [];
      setBranches(list);
      if (list.length > 0 && selectedBranchIds.length === 0) {
        const defaultBranch =
          list.find((b) => b.id === user?.branchId)?.id ?? list[0].id;
        setSelectedBranchIds([defaultBranch]);
      }
      setRoles(roleRes.roles);
      if (!initialRoleId && roleRes.roles.length > 0) {
        const preferred =
          roleRes.roles.find((r) => r.code === "AGENT") ?? roleRes.roles[0];
        setRoleId(preferred.id);
      }
    });
    return () => {
      active = false;
    };
  }, [initialRoleId, selectedBranchIds.length, user?.agencyId, user?.branchId]);

  const phoneDigits = phone.replace(/\D/g, "");
  const phoneInvalid = phoneDigits.length > 0 && phoneDigits.length !== 10;
  const nameValid = fullName.trim().length >= 2;

  function toggleBranch(branchId: string) {
    setSelectedBranchIds((current) =>
      current.includes(branchId)
        ? current.length > 1
          ? current.filter((item) => item !== branchId)
          : current
        : [...current, branchId],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      setError(t("Enter full name and email."));
      return;
    }
    if (phoneInvalid) {
      setError(t("Mobile must be 10 digits"));
      return;
    }

    const { firstName, lastName } = splitMemberFullName(fullName);
    setBusy(true);
    setError("");
    try {
      const created = await createAgent(user?.agencyId ?? "default", {
        firstName,
        lastName,
        email: email.trim(),
        ...(phoneDigits.length === 10
          ? { phone: formatTeamPhoneSubmit(phone) }
          : {}),
        ...(selectedBranchIds.length > 0
          ? {
              branchId: selectedBranchIds[0],
              branchIds: selectedBranchIds,
            }
          : {}),
        ...(roleId ? { roleId } : {}),
      });
      savedRef.current = true;
      deleteEntityDraft("agents", draftId);
      router.push(`/dashboard/team/${encodeURIComponent(created.id)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add member");
      setBusy(false);
    }
  }

  return (
    <div className="team-shell" style={{ maxWidth: 1060 }}>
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
            <h1>{t("New member")}</h1>
            <p className="team-subtitle">{t("Set name, branch and role")}</p>
          </div>
        </div>
      </div>

      <div className="team-stepper-row">
        <div className="team-stepper-labels">
          <button
            type="button"
            className={`team-step-item ${step === 1 ? "is-active" : ""}`}
            onClick={() => setStep(1)}
          >
            <span className="team-step-badge">1</span>
            <span>{t("Details")}</span>
          </button>
          <span style={{ color: "#cbbab7" }}>—</span>
          <button
            type="button"
            className={`team-step-item ${step === 2 ? "is-active" : ""}`}
            onClick={() => setStep(2)}
          >
            <span className="team-step-badge">2</span>
            <span>{t("Role & branch")}</span>
          </button>
          <span style={{ color: "#cbbab7" }}>—</span>
          <button
            type="button"
            className={`team-step-item ${step === 3 ? "is-active" : ""}`}
            onClick={() => setStep(3)}
          >
            <span className="team-step-badge">3</span>
            <span>{t("Review")}</span>
          </button>
        </div>
      </div>

      <form onSubmit={submit} className="team-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="team-editor-grid">
          <label className="team-editor-field">
            <span className="team-field-caption">
              {t("Full name")}
              <RequiredMark required />
            </span>
            <div className={`team-input-shell ${nameValid ? "is-valid" : ""}`}>
              <input
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
                placeholder="Sunita Joshi"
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
                placeholder="sunita@aonetourism.in"
              />
            </div>
          </label>

          <label className="team-editor-field is-full">
            <span className="team-field-caption">{t("Mobile (optional)")}</span>
            <div
              className={`team-input-shell ${phoneInvalid ? "is-error" : ""}`}
            >
              <span className="team-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern={phone ? "[0-9]{10}" : undefined}
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="9898022610"
              />
            </div>
            {phoneInvalid && (
              <span className="team-inline-error" role="alert">
                <AlertTriangle size={13} aria-hidden="true" />
                <span>{t("Mobile must be 10 digits")}</span>
              </span>
            )}
          </label>

          {branches.length > 0 && (
            <div className="team-editor-field is-full">
              <span className="team-field-caption">{t("Which branch")}</span>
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

          <label className="team-editor-field is-full">
            <span className="team-field-caption">
              {t("Role")}
              <RequiredMark required />
            </span>
            <CustomSelect
              className="team-editor-select"
              value={roleId}
              onChange={(event) => setRoleId(event.target.value)}
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </CustomSelect>
            <span className="team-field-hint">
              {t("Permissions set automatically by role")}
            </span>
          </label>
        </div>

        <div className="team-info-banner" role="note">
          <Mail size={16} aria-hidden="true" />
          <span>
            {t("Invitation will be sent by email and valid for 7 days")}
          </span>
        </div>

        <div className="team-header-actions">
          <button type="submit" className="team-primary-pill" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save")}</span>
          </button>
          <Link href="/dashboard/team" className="team-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
