"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { AuthUser } from "../types";
import {
  getAccessibleBranches,
  getCurrentUser,
  selectActiveBranch,
  type AccessibleBranch,
} from "../services/api-client";
import { AccountSplitShell } from "./AccountSplitShell";

const LAST_BRANCH_STORAGE_KEY = "aone_last_branch_id";

function branchAvatarLetters(name: string, code: string) {
  const cleanName = name.trim();
  if (cleanName.length >= 2) return cleanName.slice(0, 2).toUpperCase();
  if (code.trim().length >= 2) return code.trim().slice(0, 2).toUpperCase();
  return (cleanName[0] || code[0] || "B").toUpperCase();
}

function branchRoleSummary(user: AuthUser | null) {
  if (!user) return "Booking desk";
  if (
    ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(user.role) ||
    user.roleScope === "GLOBAL"
  ) {
    return "Owner · Full access";
  }
  if (user.role === "BRANCH_ADMIN") return "Branch Manager";
  return "Booking desk";
}

export function SelectBranchView() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [branches, setBranches] = useState<AccessibleBranch[]>([]);
  const [lastUsedId, setLastUsedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let storedBranchId: string | null = null;
    try {
      storedBranchId = localStorage.getItem(LAST_BRANCH_STORAGE_KEY);
    } catch {
      storedBranchId = null;
    }

    Promise.all([getCurrentUser(), getAccessibleBranches()])
      .then(([currentUser, branchResponse]) => {
        if (!active) return;
        setUser(currentUser);
        setBranches(branchResponse.branches);
        const preferred =
          storedBranchId &&
          branchResponse.branches.some((b) => b.id === storedBranchId)
            ? storedBranchId
            : currentUser.branchId &&
                branchResponse.branches.some(
                  (b) => b.id === currentUser.branchId,
                )
              ? currentUser.branchId
              : (branchResponse.branches[0]?.id ?? null);
        setLastUsedId(preferred);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load your branches right now.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const orderedBranches = useMemo(() => {
    if (!lastUsedId) return branches;
    return [...branches].sort((a, b) =>
      a.id === lastUsedId ? -1 : b.id === lastUsedId ? 1 : 0,
    );
  }, [branches, lastUsedId]);

  const roleSubtitle = branchRoleSummary(user);

  async function handleSelect(branch: AccessibleBranch) {
    if (selectingId) return;
    setSelectingId(branch.id);
    setError("");
    try {
      await selectActiveBranch(branch.id);
      try {
        localStorage.setItem(LAST_BRANCH_STORAGE_KEY, branch.id);
      } catch {
        // Ignore storage errors in restricted browser contexts.
      }
      router.replace("/dashboard/home");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to open this branch right now.",
      );
      setSelectingId(null);
    }
  }

  return (
    <AccountSplitShell formLabelledBy="select-branch-title">
      <h2 id="select-branch-title" className="account-open-heading">
        Which branch are you working at today?
      </h2>
      <p className="account-open-subheading">
        {loading
          ? "Loading your branches..."
          : `You have access to ${branches.length} ${branches.length === 1 ? "branch" : "branches"}`}
      </p>

      {error && (
        <p className="account-open-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="account-branch-loading" role="status">
          <Loader2 size={18} className="account-spin" aria-hidden="true" />
          <span>Fetching your accessible branches...</span>
        </div>
      ) : orderedBranches.length === 0 ? (
        <div className="account-branch-empty">
          <p>No active branches are assigned to your account yet.</p>
          <button
            type="button"
            className="account-open-submit"
            onClick={() => router.replace("/dashboard/home")}
          >
            Continue to dashboard
          </button>
        </div>
      ) : (
        <div className="account-branch-list" role="list">
          {orderedBranches.map((branch) => {
            const isLastUsed = branch.id === lastUsedId;
            const isChoosing = selectingId === branch.id;
            return (
              <button
                key={branch.id}
                type="button"
                role="listitem"
                className={`account-branch-card${isChoosing ? " is-selecting" : ""}`}
                onClick={() => void handleSelect(branch)}
                disabled={Boolean(selectingId)}
              >
                <span className="account-branch-avatar" aria-hidden="true">
                  {branchAvatarLetters(branch.name, branch.code)}
                </span>
                <span className="account-branch-meta">
                  <strong>{branch.name}</strong>
                  <span>{roleSubtitle}</span>
                </span>
                <span className="account-branch-pill">
                  {isChoosing
                    ? "Opening..."
                    : isLastUsed
                      ? "Last used"
                      : "Access granted"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </AccountSplitShell>
  );
}
