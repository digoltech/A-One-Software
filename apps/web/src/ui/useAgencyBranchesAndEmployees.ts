"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../features/auth/components/AuthProvider";
import { getBranches, getAgents } from "../features/auth/services/api-client";

export type OptionItem = { id: string; name: string };

export function useAgencyBranchesAndEmployees(explicitAgencyId?: string) {
  const { user } = useAuth();
  const agencyId =
    explicitAgencyId || user?.agencyId || (user?.id ? "default" : "");
  const [branches, setBranches] = useState<OptionItem[]>([]);
  const [employees, setEmployees] = useState<OptionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!agencyId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setLoading(true);
      Promise.all([
        getBranches(agencyId).catch(() => []),
        getAgents(agencyId).catch(() => []),
      ])
        .then(([branchRows, agentRows]) => {
          if (!active) return;
          setBranches(
            (branchRows as { id: string; name: string }[]).map((b) => ({
              id: b.id,
              name: b.name,
            })),
          );
          setEmployees(
            (
              agentRows as {
                id: string;
                firstName: string;
                lastName: string;
              }[]
            ).map((a) => ({
              id: a.id,
              name: `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim() || a.id,
            })),
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [agencyId]);

  return {
    branches: agencyId ? branches : [],
    employees: agencyId ? employees : [],
    loading: agencyId ? loading : false,
  };
}
