"use client";

import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  getCurrentUser,
  logout as requestLogout,
} from "../services/api-client";
import type { AuthStatus, AuthUser } from "../types";
import { clearPrivateBrowserData } from "../../../lib/private-browser-data";

type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  error: string | null;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  patchUser: (patch: Partial<AuthUser>) => void;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: AuthUser | null;
  realm?: "CUSTOMER" | "ADMIN";
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [status, setStatus] = useState<AuthStatus>(
    initialUser ? "authenticated" : "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const loadUser = useCallback(() => getCurrentUser(), []);

  useEffect(() => {
    if (initialUser) return;
    let active = true;
    loadUser()
      .then((nextUser) => {
        if (active) {
          setUser(nextUser);
          setStatus("authenticated");
        }
      })
      .catch(() => {
        if (active) {
          clearPrivateBrowserData();
          setStatus("unauthenticated");
          setError(null);
        }
      });
    return () => {
      active = false;
    };
  }, [initialUser, loadUser]);

  const logout = useCallback(async () => {
    try {
      await requestLogout();
    } catch {
      // Clear client state regardless of server logout response
    }
    clearPrivateBrowserData();
    setUser(null);
    setStatus("unauthenticated");
    router.push("/auth/login");
    router.refresh();
  }, [router]);

  const refreshUser = useCallback(async () => {
    setUser(await loadUser());
    router.refresh();
  }, [router, loadUser]);

  const patchUser = useCallback((patch: Partial<AuthUser>) => {
    setUser((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const value = useMemo(
    () => ({ user, status, error, logout, refreshUser, patchUser }),
    [user, status, error, logout, refreshUser, patchUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
