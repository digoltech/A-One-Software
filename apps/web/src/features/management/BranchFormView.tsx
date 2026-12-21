"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, MapPin, Plus, Trash2, UserPlus } from "lucide-react";
import {
  createAgent,
  createBranch,
  getAgentsPage,
  getBranch,
  getBranches,
  getWorkspaceRoles,
  updateAgent,
  updateBranch,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/branches-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { LocationInput } from "../../ui/LocationInput";
import { RequiredMark } from "../../ui/RequiredMark";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";

function suggestBranchCode(name: string, existingCodes: string[] = []): string {
  const base = name
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase();
  if (!base) return "";
  const taken = new Set(existingCodes.map((item) => item.toUpperCase()));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}${suffix}`)) suffix += 1;
  return `${base}${suffix}`.slice(0, 12);
}

function stripIndiaPrefix(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone
    .trim()
    .replace(/^\+?91[\s-]*/, "")
    .replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function formatPhoneSubmit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) return trimmed.replace(/\s+/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return digits || trimmed;
}

type TeamMemberDraft = {
  name: string;
  email: string;
};

type ExistingEmployee = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  branchId?: string | null;
  branchIds?: string[];
};

function splitMemberName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] ?? "", lastName: "-" };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") };
}

export function BranchFormView({ branchId }: { branchId?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const savedRef = useRef(false);
  const t = useTranslations();
  const { user } = useAuth();
  const initialDraft =
    !branchId && draftId
      ? getEntityDraft<{
          name?: string;
          code?: string;
          city?: string;
          phone?: string;
          address?: string;
          teamMembers?: TeamMemberDraft[];
        }>("branches", draftId)?.data
      : undefined;

  const [name, setName] = useState(initialDraft?.name ?? "");
  const [code, setCode] = useState(initialDraft?.code ?? "");
  const [city, setCity] = useState(initialDraft?.city ?? "");
  const [phone, setPhone] = useState(initialDraft?.phone ?? "");
  const [address, setAddress] = useState(initialDraft?.address ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [step, setStep] = useState<1 | 2>(1);
  const [existingCodes, setExistingCodes] = useState<string[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberDraft[]>(
    Array.isArray(initialDraft?.teamMembers) &&
      initialDraft.teamMembers.length > 0
      ? initialDraft.teamMembers
      : [{ name: "", email: "" }],
  );

  useAutoSaveEntityDraft({
    resource: "branches",
    draftId,
    enabled: !branchId,
    savedRef,
    getDraft: () => {
      if (!name.trim() && !city.trim() && !phone.trim() && !address.trim()) {
        return null;
      }
      return {
        title: name.trim() || code.trim() || "Untitled branch",
        subtitle: city.trim() || phone.trim() || undefined,
        data: {
          name,
          code,
          city,
          phone,
          address,
          teamMembers,
        },
      };
    },
  });
  const [existingEmployees, setExistingEmployees] = useState<
    ExistingEmployee[]
  >([]);
  const [adminRoleId, setAdminRoleId] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const agencyId = user?.agencyId ?? "default";
    if (!branchId) {
      void getBranches(agencyId)
        .then((res) => {
          if (active) {
            setExistingCodes(
              (res as Array<{ code?: string }>)
                .map((b) => b.code ?? "")
                .filter(Boolean),
            );
          }
        })
        .catch(() => undefined);
    }
    void Promise.all([
      getAgentsPage(agencyId, 1, "", "").catch(() => ({ data: [] })),
      getWorkspaceRoles(agencyId).catch(() => ({
        roles: [],
        permissions: [],
        users: [],
      })),
    ]).then(([agentRes, rolesRes]) => {
      if (!active) return;
      const adminRoles = new Set(
        rolesRes.roles
          .filter(
            (role) => role.code === "BRANCH_ADMIN" || /branch/i.test(role.name),
          )
          .map((role) => role.id),
      );
      const adminRole =
        rolesRes.roles.find((role) => role.code === "BRANCH_ADMIN") ??
        rolesRes.roles.find((role) => /branch/i.test(role.name));
      setAdminRoleId(adminRole?.id);

      const merged = new Map<
        string,
        ExistingEmployee & { isAdmin?: boolean }
      >();
      for (const member of rolesRes.users) {
        merged.set(member.email.toLowerCase(), {
          id: member.id,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          branchId: member.branchId,
          isAdmin: adminRoles.has(member.roleId),
        });
      }
      if (Array.isArray(agentRes.data)) {
        for (const emp of agentRes.data as ExistingEmployee[]) {
          const key = emp.email.toLowerCase();
          const prev = merged.get(key);
          merged.set(key, {
            ...prev,
            ...emp,
            isAdmin: prev?.isAdmin,
          });
        }
      }

      const list = Array.from(merged.values());
      setExistingEmployees(list);
      if (branchId) {
        const assigned = list
          .filter(
            (emp) =>
              emp.branchId === branchId || emp.branchIds?.includes(branchId),
          )
          .sort(
            (a, b) => Number(Boolean(b.isAdmin)) - Number(Boolean(a.isAdmin)),
          );
        if (assigned.length > 0) {
          setTeamMembers(
            assigned.map((emp) => ({
              name: `${emp.firstName} ${emp.lastName}`.trim(),
              email: emp.email,
            })),
          );
        }
      }
    });
    return () => {
      active = false;
    };
  }, [branchId, user?.agencyId]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    void getBranch(branchId)
      .then((branch) => {
        if (!active) return;
        setName(branch.name);
        setCode(branch.code);
        setCity(branch.city ?? "");
        setPhone(stripIndiaPrefix(branch.phone));
        setAddress(branch.address ?? "");
        setStatus(branch.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load branch",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  const nameValid = name.trim().length >= 2;
  const backHref = branchId
    ? `/dashboard/branches/${encodeURIComponent(branchId)}`
    : "/dashboard/branches";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nameValid) {
      setError(t("Enter branch name."));
      return;
    }
    const cleanedCode = code.trim().toUpperCase();
    if (cleanedCode.length < 2) {
      setError(t("Enter a valid branch code."));
      return;
    }

    const filledMembers = teamMembers
      .map((item, idx) => ({
        name: item.name.trim(),
        email: item.email.trim(),
        isAdmin: idx === 0,
      }))
      .filter((item) => item.name || item.email);

    const first = teamMembers[0];
    if (!first?.name.trim() || !first?.email.trim()) {
      setError(t("Enter name and email for the branch admin."));
      return;
    }

    const seenEmails = new Set<string>();
    for (const member of filledMembers) {
      if (!member.name || !member.email) {
        setError(t("Enter both name and email for each team member you add."));
        return;
      }
      const lowerEmail = member.email.toLowerCase();
      if (seenEmails.has(lowerEmail)) {
        setError(t("Each team member must have a unique email address."));
        return;
      }
      seenEmails.add(lowerEmail);
      const existing = existingEmployees.find(
        (emp) => emp.email.toLowerCase() === lowerEmail,
      );
      if (
        existing &&
        `${existing.firstName} ${existing.lastName}`.trim().toLowerCase() !==
          member.name.toLowerCase()
      ) {
        setError(
          `${t("Email already exists for")} ${existing.firstName} ${existing.lastName}.`,
        );
        return;
      }
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        name: name.trim(),
        code: cleanedCode,
        city: city.trim() || undefined,
        phone: formatPhoneSubmit(phone) || undefined,
        address: address.trim() || undefined,
        ...(branchId ? { status } : {}),
      };

      const agencyId = user?.agencyId ?? "default";
      let targetBranchId = branchId;
      if (branchId) {
        await updateBranch(branchId, payload);
      } else {
        const created = await createBranch(agencyId, payload);
        targetBranchId = created.id;
      }

      savedRef.current = true;
      deleteEntityDraft("branches", draftId);
      if (targetBranchId) {
        const keptEmails = new Set(
          filledMembers.map((m) => m.email.toLowerCase()),
        );
        if (branchId) {
          for (const emp of existingEmployees) {
            const wasAssigned =
              emp.branchId === branchId || emp.branchIds?.includes(branchId);
            if (wasAssigned && !keptEmails.has(emp.email.toLowerCase())) {
              const remainingBranchIds = (emp.branchIds ?? []).filter(
                (id) => id !== branchId,
              );
              if (remainingBranchIds.length > 0) {
                await updateAgent(emp.id, {
                  branchIds: remainingBranchIds,
                  ...(emp.branchId === branchId
                    ? { branchId: remainingBranchIds[0] }
                    : {}),
                });
              }
            }
          }
        }
        for (const member of filledMembers) {
          const existing = existingEmployees.find(
            (emp) => emp.email.toLowerCase() === member.email.toLowerCase(),
          );
          if (existing) {
            const nextBranchIds = Array.from(
              new Set([
                ...(existing.branchIds ?? []),
                ...(existing.branchId ? [existing.branchId] : []),
                targetBranchId,
              ]),
            );
            await updateAgent(existing.id, { branchIds: nextBranchIds });
          } else {
            const { firstName, lastName } = splitMemberName(member.name);
            await createAgent(agencyId, {
              firstName,
              lastName,
              email: member.email,
              branchId: targetBranchId,
              branchIds: [targetBranchId],
              ...(member.isAdmin && adminRoleId ? { roleId: adminRoleId } : {}),
            });
          }
        }
        router.push(
          `/dashboard/branches/${encodeURIComponent(targetBranchId)}`,
        );
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save branch",
      );
      setBusy(false);
    }
  }

  return (
    <div className="branches-editor-shell">
      <div className="branches-header-row">
        <div className="branches-title-wrap">
          <Link
            href={backHref}
            className="branches-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="branches-title-group">
            <h1>{branchId ? t("Edit branch") : t("New branch")}</h1>
            <p className="branches-subtitle">{t("Fill in details")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="branches-editor-card">
        {error && (
          <div
            ref={errorRef}
            className="state-message state-error"
            role="alert"
          >
            {error}
          </div>
        )}

        <div
          role="tablist"
          aria-label={t("Branch steps")}
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 18,
            paddingBottom: 14,
            borderBottom: "1px solid var(--line, #ece5e2)",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            className={
              step === 1 ? "branches-primary-pill" : "branches-cancel-pill"
            }
            onClick={() => setStep(1)}
          >
            <span>1. {t("Branch details")}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            className={
              step === 2 ? "branches-primary-pill" : "branches-cancel-pill"
            }
            onClick={() => {
              if (name.trim().length < 2) {
                setError(t("Enter a valid branch name."));
                return;
              }
              setError("");
              setStep(2);
            }}
          >
            <span>2. {t("Team members")}</span>
          </button>
        </div>

        <div className="branches-editor-grid">
          {step === 1 && (
            <>
              <label className="branches-editor-field">
                <span className="branches-field-caption">
                  {t("Branch name")}
                  <RequiredMark required />
                </span>
                <div
                  className={`branches-input-shell ${nameValid ? "is-valid" : ""}`}
                >
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => {
                      const next = event.target.value;
                      setName(next);
                      if (!branchId) {
                        setCode(suggestBranchCode(next, existingCodes));
                      }
                    }}
                    required
                    placeholder="Surat"
                  />
                  {nameValid && (
                    <Check
                      size={16}
                      className="branches-valid-check"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </label>

              <label className="branches-editor-field">
                <span className="branches-field-caption">
                  {t("Code")} ({t("Auto-generated")})
                </span>
                <div className="branches-input-shell">
                  <input
                    type="text"
                    value={code}
                    readOnly
                    tabIndex={-1}
                    required
                    maxLength={12}
                    placeholder="SUR"
                    aria-readonly="true"
                    style={{ cursor: "not-allowed", opacity: 0.78 }}
                  />
                </div>
              </label>

              <label className="branches-editor-field">
                <span className="branches-field-caption">
                  {t("City")} ({t("optional")})
                </span>
                <div className="branches-input-shell">
                  <MapPin size={16} aria-hidden="true" />
                  <LocationInput
                    kind="city"
                    value={city}
                    onValueChange={setCity}
                    placeholder="Surat"
                  />
                </div>
              </label>

              <label className="branches-editor-field">
                <span className="branches-field-caption">
                  {t("Phone")} ({t("optional")})
                </span>
                <div className="branches-input-shell">
                  <span className="branches-phone-prefix">+91</span>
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
                    placeholder="9825012345"
                    autoComplete="tel-national"
                  />
                </div>
              </label>

              <label className="branches-editor-field is-full">
                <span className="branches-field-caption">
                  {t("Address")} ({t("optional")})
                </span>
                <textarea
                  className="branches-editor-textarea"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Ring Road, Surat"
                />
              </label>

              {branchId && (
                <label className="branches-editor-field is-full">
                  <span className="branches-field-caption">{t("Status")}</span>
                  <CustomSelect
                    className="branches-editor-select"
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as "ACTIVE" | "INACTIVE")
                    }
                  >
                    <option value="ACTIVE">{t("Active")}</option>
                    <option value="INACTIVE">{t("Closed")}</option>
                  </CustomSelect>
                </label>
              )}
            </>
          )}

          {step === 2 && (
            <div className="branches-editor-field is-full">
              <span className="branches-field-caption">
                {t("Team members")}
                <RequiredMark required />
              </span>
              <datalist id="branch-existing-team-members">
                {existingEmployees.map((emp) => {
                  const fullName = `${emp.firstName} ${emp.lastName}`.trim();
                  return (
                    <option key={emp.id} value={fullName} label={emp.email} />
                  );
                })}
              </datalist>
              <div className="branches-team-list">
                {teamMembers.map((member, index) => (
                  <div className="branches-team-row" key={index}>
                    <span
                      className={`branches-role-badge${index === 0 ? " is-admin" : ""}`}
                    >
                      {index === 0 ? t("Admin") : t("Member")}
                    </span>
                    <div className="branches-input-shell">
                      <UserPlus size={15} aria-hidden="true" />
                      <input
                        type="text"
                        list="branch-existing-team-members"
                        required={index === 0}
                        value={member.name}
                        onChange={(event) => {
                          const nextName = event.target.value;
                          const matched = existingEmployees.find(
                            (emp) =>
                              `${emp.firstName} ${emp.lastName}`
                                .trim()
                                .toLowerCase() ===
                              nextName.trim().toLowerCase(),
                          );
                          setTeamMembers((prev) =>
                            prev.map((item, idx) =>
                              idx === index
                                ? {
                                    name: nextName,
                                    email: matched ? matched.email : item.email,
                                  }
                                : item,
                            ),
                          );
                        }}
                        placeholder={
                          index === 0 ? t("Admin name") : t("Team member name")
                        }
                        aria-label={
                          index === 0
                            ? t("Branch admin name")
                            : `${t("Team member")} ${index + 1} ${t("name")}`
                        }
                      />
                    </div>
                    <div className="branches-input-shell">
                      <input
                        type="email"
                        required={index === 0}
                        value={member.email}
                        onChange={(event) => {
                          const nextEmail = event.target.value;
                          setTeamMembers((prev) =>
                            prev.map((item, idx) =>
                              idx === index
                                ? { ...item, email: nextEmail }
                                : item,
                            ),
                          );
                        }}
                        placeholder={t("Email address")}
                        aria-label={
                          index === 0
                            ? t("Branch admin email")
                            : `${t("Team member")} ${index + 1} ${t("email")}`
                        }
                      />
                    </div>
                    {index === 0 ? (
                      <button
                        type="button"
                        className="branches-add-member-btn"
                        onClick={() =>
                          setTeamMembers((prev) => [
                            ...prev,
                            { name: "", email: "" },
                          ])
                        }
                      >
                        <Plus size={15} aria-hidden="true" />
                        <span>{t("Add")}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="branches-remove-member-btn"
                        onClick={() =>
                          setTeamMembers((prev) =>
                            prev.filter((_, idx) => idx !== index),
                          )
                        }
                        aria-label={t("Remove team member")}
                        title={t("Remove team member")}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="branches-editor-actions">
          {step === 1 ? (
            <>
              <button
                type="button"
                className="branches-primary-pill"
                onClick={() => {
                  if (name.trim().length < 2) {
                    setError(t("Enter a valid branch name."));
                    return;
                  }
                  const cleanedCode = code.trim().toUpperCase();
                  if (cleanedCode.length < 2) {
                    setError(t("Enter a valid branch code."));
                    return;
                  }
                  setError("");
                  setStep(2);
                }}
              >
                <span>{t("Next: Team members")} →</span>
              </button>
              <Link href={backHref} className="branches-cancel-pill">
                {t("Cancel")}
              </Link>
            </>
          ) : (
            <>
              <button
                type="submit"
                className="branches-primary-pill"
                disabled={busy}
              >
                <Check size={16} aria-hidden="true" />
                <span>{busy ? t("Loading…") : t("Save branch")}</span>
              </button>
              <button
                type="button"
                className="branches-cancel-pill"
                disabled={busy}
                onClick={() => setStep(1)}
              >
                ← {t("Back")}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
