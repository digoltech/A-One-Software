"use client";
import { LocalizedValue } from "./i18n/LocalizedValue";
import { localizeText } from "./i18n/errors";
import { Translate } from "./i18n/Translate";

import { cn } from "./lib/utils";
import "./styles/section-header.css";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { NotificationQuickView } from "./features/management/NotificationQuickView";
import { BrowserPushLoginPrompt } from "./features/management/BrowserPushPrompt";
import { LanguageSelector } from "./i18n/LanguageSelector";
import { ThemeMenu } from "./ui/ThemeMenu";
import { useTranslations } from "./i18n/LocaleProvider";
import { Button } from "./ui/Button";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronsUpDown,
  Loader2,
  Search,
  LogOut,
  Ellipsis,
  PanelLeft,
  Settings,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import {
  WorkspaceHeadingContext,
  type WorkspaceHeading,
} from "./ui/PageHeader";
import { useAuth } from "./features/auth/components/AuthProvider";
import { WalkthroughController } from "./features/walkthrough/WalkthroughController";
import {
  getAccessibleBranches,
  resolveAssetUrl,
  searchWorkspace,
  selectActiveBranch,
  type AccessibleBranch,
} from "./features/auth/services/api-client";
import type { AuthUser } from "./features/auth/types";

import {
  getWorkspaceNavigation,
  isWorkspaceNavActive,
  mobilePrimaryPaths,
} from "./ui/workspace-navigation";

type HeaderSearchItem = {
  id: string;
  title: string;
  detail: string;
  kind: string;
  href: string;
};

const SEARCH_DEBOUNCE_MS = 200;

type NavItem = {
  label: string;
  path: string;
  permission?: string;
};

function HeaderSearch({ user }: { user: AuthUser | null }) {
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HeaderSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const normalized = query.trim();
  const can = useCallback(
    (permission: string) =>
      user?.role === "SUPER_ADMIN" || !!user?.permissions.includes(permission),
    [user],
  );

  const quickLinks = useMemo<HeaderSearchItem[]>(() => {
    const items = getWorkspaceNavigation(user).flatMap(
      (group) => group.items,
    ) as NavItem[];
    return items
      .filter((item) => !item.permission || can(item.permission))
      .slice(0, 6)
      .map((item) => ({
        id: item.path,
        title: item.label,
        detail: "Open workspace page",
        kind: "Page",
        href: item.path,
      }));
  }, [can, user]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  useEffect(() => {
    if (normalized.length < 2) {
      const resetTimer = window.setTimeout(() => {
        setResults([]);
        setLoading(false);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const values = await searchWorkspace(normalized, controller.signal);
        if (active) setResults(values);
      } catch {
        if (active && !controller.signal.aborted) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [normalized, user?.id]);

  const items = useMemo(
    () => (normalized.length >= 2 ? results : quickLinks),
    [normalized, results, quickLinks],
  );

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setQuery("");
        close();
        return;
      }
      if (!items.length) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((current) =>
          current + 1 >= items.length ? 0 : current + 1,
        );
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((current) =>
          current - 1 < 0 ? items.length - 1 : current - 1,
        );
        return;
      }
      if (event.key === "Enter") {
        const item = items[activeIndex];
        if (!item) return;
        event.preventDefault();
        setQuery("");
        close();
        router.push(item.href);
      }
    },
    [activeIndex, close, items, router],
  );

  const showPanel = open && items.length > 0;

  return (
    <div
      className={cn(`header-search ${open ? "search-open" : ""}`)}
      ref={searchRef}
    >
      <Search size={17} aria-hidden="true" />
      <input
        ref={inputRef}
        aria-label="Search records"
        type="search"
        role="combobox"
        maxLength={100}
        aria-expanded={showPanel}
        aria-controls="header-search-results"
        autoComplete="off"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setResults([]);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search bookings, passengers, tours, buses, routes…"
      />
      {query ? (
        <button
          type="button"
          className={cn("header-search-clear")}
          aria-label="Clear search"
          onClick={() => {
            setQuery("");
            setResults([]);
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
        >
          <X size={15} />
        </button>
      ) : (
        <kbd>
          <Translate text={"Ctrl K"} />
        </kbd>
      )}
      {showPanel && (
        <div
          className={cn("header-search-results")}
          id="header-search-results"
          role="listbox"
          aria-label="Search results"
        >
          <div className={cn("header-search-caption")}>
            <LocalizedValue
              value={
                normalized.length < 2
                  ? "Jump to a workspace page"
                  : loading
                    ? "Searching records…"
                    : results.length
                      ? `${results.length} matching records`
                      : "No matching records"
              }
            />
          </div>
          {items.map((item, index) => (
            <Link
              className={cn(
                "header-search-result",
                index === activeIndex && "is-active",
              )}
              href={item.href}
              key={`${item.kind}-${item.id}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                setOpen(false);
                setActiveIndex(-1);
                setQuery("");
              }}
            >
              <span className={cn("header-search-kind")}>
                <LocalizedValue value={item.kind} />
              </span>
              <span className={cn("header-search-result-copy")}>
                <strong>{item.title}</strong>
                <small>
                  <LocalizedValue value={item.detail} />
                </small>
              </span>
              <ArrowRight size={15} />
            </Link>
          ))}
          {normalized.length >= 2 && !loading && !results.length && (
            <p className={cn("header-search-empty")}>
              <LocalizedValue value="No bookings, passengers, tours, buses or routes match your search." />
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [branches, setBranches] = useState<AccessibleBranch[]>([]);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [switchingBranchId, setSwitchingBranchId] = useState<string | null>(
    null,
  );
  const [branchSwitchError, setBranchSwitchError] = useState("");
  const branchSwitcherRef = useRef<HTMLDivElement>(null);
  const [workspaceHeading, setWorkspaceHeading] =
    useState<WorkspaceHeading | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const navigation = getWorkspaceNavigation(user);
  const primaryItems = mobilePrimaryPaths.flatMap((path) =>
    navigation
      .flatMap((group) => group.items)
      .filter(
        (item) =>
          item.path === path ||
          (path === "/dashboard/home" && item.path === "/dashboard/superadmin"),
      ),
  );
  const primaryActive = primaryItems.some((item) =>
    isWorkspaceNavActive(pathname, item.path),
  );
  useEffect(() => {
    const timer = window.setTimeout(() => setMobileOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;

    const mobileViewport = window.matchMedia("(max-width: 900px)");
    if (!mobileViewport.matches) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusableNodes = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
        ) ?? [],
      ).filter((node) => node.getClientRects().length > 0);

    getFocusableNodes()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileMenuRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const nodes = getFocusableNodes();
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobileOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    mobileViewport.addEventListener("change", handleViewportChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      mobileViewport.removeEventListener("change", handleViewportChange);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [mobileOpen]);
  function openLogout() {
    setMobileOpen(false);
    setLogoutError("");
    setLogoutOpen(true);
  }
  useEffect(() => {
    const syncPreferences = () => {
      try {
        document.documentElement.dataset.density =
          localStorage.getItem("digol-density") === "compact"
            ? "compact"
            : "comfortable";
        document.documentElement.dataset.motion =
          localStorage.getItem("digol-motion") ?? "standard";
        document.documentElement.dataset.focus =
          localStorage.getItem("digol-focus") ?? "standard";
        document.documentElement.dataset.fontSize =
          localStorage.getItem("digol-font-size") === "large"
            ? "large"
            : "standard";
        document.documentElement.dataset.contrast =
          localStorage.getItem("digol-contrast") === "high"
            ? "high"
            : "standard";
        document.documentElement.dataset.tableStripes =
          localStorage.getItem("digol-table-stripes") === "on" ? "on" : "off";
        document.documentElement.dataset.rowHover =
          localStorage.getItem("digol-row-hover") === "off" ? "off" : "on";
        document.documentElement.dataset.linkStyle =
          localStorage.getItem("digol-link-style") === "underlined"
            ? "underlined"
            : "standard";
        setSidebarCollapsed(
          localStorage.getItem("digol-sidebar") === "collapsed",
        );
      } catch {
        /* Use the default when storage is unavailable. */
      }
    };
    const timer = window.setTimeout(syncPreferences, 0);
    window.addEventListener("digol-appearance", syncPreferences);
    window.addEventListener("storage", syncPreferences);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("digol-appearance", syncPreferences);
      window.removeEventListener("storage", syncPreferences);
    };
  }, []);
  useEffect(() => {
    if (!user?.id) {
      const timer = window.setTimeout(() => setBranches([]), 0);
      return () => window.clearTimeout(timer);
    }
    let active = true;
    getAccessibleBranches()
      .then((response) => {
        if (active) setBranches(response.branches);
      })
      .catch(() => {
        if (active) setBranches([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.branchId, pathname]);
  useEffect(() => {
    if (!branchMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        branchSwitcherRef.current &&
        !branchSwitcherRef.current.contains(event.target as Node)
      ) {
        setBranchMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBranchMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [branchMenuOpen]);
  const pageLabels: Record<string, string> = {
    dashboard: "Dashboard",
    billing: "Billing",
    setup: "Subscription setup",
    home: "Home",
    superadmin: "Super Admin",
    bookings: "Bookings",
    customers: "Customers",
    finance: "Finance",
    reports: "Reports",
    operators: "Operators",
    notifications: "Notifications",
    agencies: "Agencies",
    branches: "Branches",
    agents: "Agents",
    buses: "Buses",
    drivers: "Drivers",
    routes: "Routes & Stops",
    tours: "Tours",
    trips: "Tours",
    "seat-layout": "Seat layouts",
    settings: "Settings",
    profile: "Profile",
    roles: "Roles & permissions",
    team: "Team members",
    stops: "Stops",
    cancellations: "Cancellation review",
    ledger: "Ledger",
    rows: "CSV rows",
    activity: "Agency activity",
    data: "Bulk data",
    extra: "Extra",
    privacy: "Privacy requests",
  };
  const pathParts = pathname.split("/").filter(Boolean);
  const breadcrumbParts = pathParts.map((part, index) => ({
    href: `/${pathParts.slice(0, index + 1).join("/")}`,
    label:
      index === pathParts.length - 1 && workspaceHeading
        ? workspaceHeading.title
        : t(pageLabels[part] ?? (index >= 2 ? "Details" : part)),
    current: index === pathParts.length - 1,
  }));
  const dashboardPath =
    user?.role === "SUPER_ADMIN" ? "/dashboard/superadmin" : "/dashboard/home";
  const firstInitial = user?.firstName?.trim()?.[0] ?? "";
  const lastInitial = user?.lastName?.trim()?.[0] ?? "";
  const userInitials = (
    firstInitial + lastInitial ||
    user?.email?.[0] ||
    "AO"
  ).toUpperCase();
  const userFullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.email?.split("@")[0] ||
    "Staff member";
  const rawRole = user?.roleName ?? user?.role ?? "";
  const userRoleLabel =
    rawRole === "ADMIN" || rawRole === "AGENCY_ADMIN"
      ? "Owner"
      : rawRole === "BRANCH_ADMIN"
        ? "Branch Manager"
        : rawRole === "AGENT"
          ? "Agent"
          : rawRole === "SUPER_ADMIN"
            ? "Super Admin"
            : rawRole
              ? rawRole.replaceAll("_", " ")
              : "Staff";

  const isGlobalAdmin =
    ["ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(rawRole) ||
    user?.roleScope === "GLOBAL";
  const activeBranch =
    branches.find((branch) => branch.id === user?.branchId) ??
    branches[0] ??
    null;
  const canSwitchBranch = isGlobalAdmin && branches.length > 0;
  const activeBranchShort = activeBranch
    ? (activeBranch.code || activeBranch.name)
        .replace(/[^A-Za-z0-9]/g, "")
        .slice(0, 2)
        .toUpperCase() || "BR"
    : "";

  async function handleSwitchBranch(branch: AccessibleBranch) {
    if (switchingBranchId) return;
    if (branch.id === user?.branchId) {
      setBranchMenuOpen(false);
      return;
    }
    setSwitchingBranchId(branch.id);
    setBranchSwitchError("");
    try {
      await selectActiveBranch(branch.id);
      try {
        localStorage.setItem("aone_last_branch_id", branch.id);
      } catch {
        /* Ignore storage errors in restricted browser contexts. */
      }
      await refreshUser();
      setBranchMenuOpen(false);
      setMobileOpen(false);
    } catch (error) {
      setBranchSwitchError(
        error instanceof Error
          ? error.message
          : localizeText("Unable to switch branch. Please try again."),
      );
    } finally {
      setSwitchingBranchId(null);
    }
  }

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    setBranchMenuOpen(false);
    try {
      localStorage.setItem("digol-sidebar", next ? "collapsed" : "expanded");
      window.dispatchEvent(new Event("digol-appearance"));
    } catch {
      /* Keep the current sidebar choice for this session. */
    }
  }

  return (
    <WorkspaceHeadingContext.Provider value={setWorkspaceHeading}>
      <div
        className={cn(
          `app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`,
        )}
      >
        <aside
          ref={sidebarRef}
          id="workspace-navigation"
          aria-labelledby={mobileOpen ? "mobile-more-title" : undefined}
          role={mobileOpen ? "dialog" : undefined}
          aria-modal={mobileOpen ? true : undefined}
          className={cn(
            `sidebar workspace-sidebar ${mobileOpen ? "sidebar-open" : ""}`,
          )}
        >
          <div className={cn("brand workspace-sidebar-header")}>
            <Link
              href={dashboardPath}
              className={cn("sidebar-digol-brand sidebar-aone-brand")}
              aria-label={t("Go to dashboard")}
              onClick={() => setMobileOpen(false)}
            >
              <Image
                src="/aone-logo.png"
                alt="A-One Tourism — All India Tour Organisers"
                width={124}
                height={54}
                className="sidebar-aone-logo-img"
                priority
              />
            </Link>
            <h2 id="mobile-more-title" className="mobile-more-title">
              {t("More")}
            </h2>
            <button
              className={cn("sidebar-collapse-toggle")}
              type="button"
              aria-label={
                sidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")
              }
              aria-expanded={!sidebarCollapsed}
              title={
                sidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")
              }
              onClick={toggleSidebar}
            >
              <PanelLeft size={18} aria-hidden="true" />
            </button>
            <button
              className={cn("icon-button mobile-close")}
              aria-label="Close navigation"
              aria-controls="workspace-navigation"
              onClick={() => setMobileOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          {activeBranch && (
            <div
              className={cn(
                `sidebar-branch-switcher ${branchMenuOpen ? "is-open" : ""}`,
              )}
              ref={branchSwitcherRef}
            >
              {canSwitchBranch ? (
                <button
                  type="button"
                  className="sidebar-branch-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={branchMenuOpen}
                  aria-label={`${t("Active branch")}: ${activeBranch.name}`}
                  title={
                    sidebarCollapsed
                      ? `${activeBranch.name} · ${t("Switch branch")}`
                      : activeBranch.name
                  }
                  onClick={() => {
                    setBranchSwitchError("");
                    setBranchMenuOpen((open) => !open);
                  }}
                >
                  <span className="sidebar-branch-badge" aria-hidden="true">
                    <Building2 size={15} className="sidebar-branch-icon" />
                    <span className="sidebar-branch-short">
                      {activeBranchShort}
                    </span>
                  </span>
                  <span className="sidebar-branch-copy">
                    <strong className="sidebar-branch-name">
                      {activeBranch.name}
                    </strong>
                    <span className="sidebar-branch-meta">
                      {activeBranch.code}
                      {activeBranch.city ? ` · ${activeBranch.city}` : ""}
                    </span>
                  </span>
                  <ChevronsUpDown
                    size={15}
                    className="sidebar-branch-chevron"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <div
                  className="sidebar-branch-trigger is-static"
                  title={activeBranch.name}
                >
                  <span className="sidebar-branch-badge" aria-hidden="true">
                    <Building2 size={15} className="sidebar-branch-icon" />
                    <span className="sidebar-branch-short">
                      {activeBranchShort}
                    </span>
                  </span>
                  <span className="sidebar-branch-copy">
                    <strong className="sidebar-branch-name">
                      {activeBranch.name}
                    </strong>
                    <span className="sidebar-branch-meta">
                      {activeBranch.code}
                      {activeBranch.city ? ` · ${activeBranch.city}` : ""}
                    </span>
                  </span>
                </div>
              )}
              {canSwitchBranch && branchMenuOpen && (
                <div
                  className="sidebar-branch-menu"
                  role="listbox"
                  aria-label={t("Switch branch")}
                >
                  <div className="sidebar-branch-menu-title">
                    {t("Switch branch")}
                  </div>
                  {branchSwitchError && (
                    <p className="sidebar-branch-error" role="alert">
                      {branchSwitchError}
                    </p>
                  )}
                  <div className="sidebar-branch-menu-list">
                    {branches.map((branch) => {
                      const selected = branch.id === activeBranch.id;
                      const busy = switchingBranchId === branch.id;
                      const shortCode = (branch.code || branch.name)
                        .replace(/[^A-Za-z0-9]/g, "")
                        .slice(0, 2)
                        .toUpperCase();
                      return (
                        <button
                          key={branch.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          disabled={Boolean(switchingBranchId)}
                          className={cn(
                            `sidebar-branch-option ${selected ? "is-selected" : ""}`,
                          )}
                          onClick={() => handleSwitchBranch(branch)}
                        >
                          <span
                            className="sidebar-branch-option-code"
                            aria-hidden="true"
                          >
                            {shortCode}
                          </span>
                          <span className="sidebar-branch-option-copy">
                            <strong>{branch.name}</strong>
                            <span>
                              {branch.code}
                              {branch.city ? ` · ${branch.city}` : ""}
                            </span>
                          </span>
                          <span
                            className="sidebar-branch-option-state"
                            aria-hidden="true"
                          >
                            {busy ? (
                              <Loader2 size={14} className="sidebar-spin" />
                            ) : selected ? (
                              <Check size={14} />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          <nav className={cn("navigation")} aria-label="Primary navigation">
            {navigation.map((group) => (
              <div className={cn("nav-group")} key={group.label || "primary"}>
                {group.label && (
                  <p className={cn("nav-label")}>{t(group.label)}</p>
                )}
                {group.items.map((item) => {
                  const destination =
                    item.path === "/dashboard/home" ? dashboardPath : item.path;
                  const active = isWorkspaceNavActive(pathname, destination);
                  return (
                    <Link
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(destination)}
                      onFocus={() => router.prefetch(destination)}
                      key={item.path}
                      data-walkthrough-link={item.path.split("/").at(-1)}
                      data-mobile-primary={
                        primaryItems.some(
                          (primary) => primary.path === item.path,
                        ) || undefined
                      }
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      href={destination}
                      className={cn(
                        `nav-item ${active ? "nav-item-active" : ""}`,
                      )}
                      title={sidebarCollapsed ? t(item.label) : undefined}
                    >
                      <item.icon size={18} aria-hidden="true" />
                      <span>{t(item.label)}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <nav className="sidebar-footer" aria-label={t("Account navigation")}>
            <Link
              href="/dashboard/settings"
              data-walkthrough-link="settings"
              className={cn(
                "nav-item",
                pathname.startsWith("/dashboard/settings") && "nav-item-active",
              )}
              title={sidebarCollapsed ? t("Settings") : t("Settings")}
              aria-label={t("Settings")}
              aria-current={
                pathname.startsWith("/dashboard/settings") ? "page" : undefined
              }
              onClick={() => setMobileOpen(false)}
            >
              <Sun size={18} aria-hidden="true" />
              <span>{t("Settings")}</span>
            </Link>
            <Link
              href="/dashboard/profile"
              className={cn(
                "nav-item mobile-profile-link",
                pathname.startsWith("/dashboard/profile") && "nav-item-active",
              )}
              aria-current={
                pathname.startsWith("/dashboard/profile") ? "page" : undefined
              }
              onClick={() => setMobileOpen(false)}
            >
              <UserRound size={18} />
              <span>{t("My profile")}</span>
            </Link>
            <div className="sidebar-user-card">
              <Link
                href="/dashboard/profile"
                className="sidebar-user-avatar-link"
                aria-label={t("My profile")}
                title={
                  sidebarCollapsed
                    ? `${userFullName} · ${t(userRoleLabel)}`
                    : t("My profile")
                }
                onClick={() => setMobileOpen(false)}
              >
                <span className="sidebar-user-avatar" aria-hidden="true">
                  {user?.avatarUrl ? (
                    <img
                      src={resolveAssetUrl(user.avatarUrl)}
                      alt=""
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        borderRadius: "inherit",
                      }}
                    />
                  ) : (
                    userInitials
                  )}
                </span>
              </Link>
              <div className="sidebar-user-info">
                <Link
                  href="/dashboard/profile"
                  className="sidebar-user-name"
                  onClick={() => setMobileOpen(false)}
                >
                  {userFullName}
                </Link>
                <div className="sidebar-user-subline">
                  <span className="sidebar-user-role">{t(userRoleLabel)}</span>
                  <span className="sidebar-user-dot" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    className="sidebar-logout-button"
                    title={t("Log out")}
                    aria-label={t("Log out")}
                    onClick={openLogout}
                  >
                    <LogOut
                      size={16}
                      className="sidebar-logout-icon"
                      aria-hidden="true"
                    />
                    <span>{t("Logout")}</span>
                  </button>
                </div>
              </div>
            </div>
          </nav>
        </aside>
        {mobileOpen && (
          <button
            className={cn("mobile-backdrop")}
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <nav
          className="mobile-tabbar"
          aria-label={t("Primary navigation")}
          inert={mobileOpen}
        >
          {primaryItems.map((item) => (
            <Link
              key={item.path}
              prefetch={false}
              href={item.path}
              data-walkthrough-link={item.path.split("/").at(-1)}
              aria-current={
                isWorkspaceNavActive(pathname, item.path) ? "page" : undefined
              }
            >
              <item.icon size={21} aria-hidden="true" />
              <span>{t(item.label === "Dashboard" ? "Home" : item.label)}</span>
            </Link>
          ))}
          <button
            type="button"
            className="mobile-menu"
            ref={mobileMenuRef}
            aria-label={t("More")}
            aria-expanded={mobileOpen}
            aria-controls="workspace-navigation"
            data-active={!primaryActive || undefined}
            onClick={() => setMobileOpen(true)}
          >
            <Ellipsis size={22} aria-hidden="true" />
            <span>{t("More")}</span>
          </button>
        </nav>
        <main className={cn("main-area")} inert={mobileOpen}>
          <header className={cn("topbar")}>
            <div className={cn("topbar-page-meta")} aria-live="polite">
              <h1 className="mobile-page-title">
                <img
                  src="/aone-logo.png"
                  alt="A-One Tourism"
                  style={{ height: 30, width: "auto", display: "block" }}
                />
              </h1>
              {pathParts.length > 2 && (
                <Link
                  className="mobile-page-back"
                  href={
                    pathParts.length > 3
                      ? `/${pathParts
                          .slice(0, -1)
                          .filter((part) => part !== "new")
                          .join("/")}`
                      : dashboardPath
                  }
                >
                  ← {t("Back")}
                </Link>
              )}
              <nav className={cn("breadcrumb")} aria-label="Breadcrumb">
                <Link href={dashboardPath}>{t("Home")}</Link>
                {breadcrumbParts.map((part) => (
                  <span className={cn("breadcrumb-part")} key={part.href}>
                    <span aria-hidden="true">/</span>
                    {part.current ? (
                      <strong aria-current="page">{part.label}</strong>
                    ) : (
                      <Link href={part.href}>{part.label}</Link>
                    )}
                  </span>
                ))}
              </nav>
            </div>
            {workspaceHeading?.action && (
              <div className={cn("topbar-page-action")}>
                {workspaceHeading.action}
              </div>
            )}
            <div className={cn("topbar-actions")}>
              <HeaderSearch user={user} />
              <NotificationQuickView />
              <details
                className={cn("profile-menu")}
                onKeyDown={(event) => {
                  if (event.key === "Escape") event.currentTarget.open = false;
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
                onClick={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest("a")
                  )
                    event.currentTarget.open = false;
                }}
              >
                <summary
                  className={cn("profile profile-compact")}
                  role="button"
                  aria-label={t("User menu")}
                  title={t("User menu")}
                >
                  <span className={cn("profile-symbol")}>
                    <UserRound size={20} />
                  </span>
                </summary>
                {user && (
                  <div className={cn("profile-dropdown")}>
                    <div className={cn("profile-dropdown-identity")}>
                      <span
                        className="profile-dropdown-avatar"
                        aria-hidden="true"
                      >
                        {user.avatarUrl ? (
                          <img
                            src={resolveAssetUrl(user.avatarUrl)}
                            alt=""
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              borderRadius: "inherit",
                            }}
                          />
                        ) : (
                          <>
                            {user.firstName?.[0]}
                            {user.lastName?.[0]}
                          </>
                        )}
                      </span>
                      <span className="profile-dropdown-eyebrow">
                        <Translate text={"Signed in as"} />
                      </span>
                      <strong>{user.firstName}</strong>
                      <span>{user.email}</span>
                      <span>
                        {user.roleName ?? user.role.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div className="profile-dropdown-language">
                      <span>{t("Language")}</span>
                      <LanguageSelector />
                    </div>
                    <ThemeMenu />
                    <Link href="/dashboard/profile">
                      <UserRound size={16} /> {t("My profile")}
                    </Link>
                    <Link href="/dashboard/settings">
                      <Settings size={16} /> {t("Settings")}
                    </Link>
                    <button type="button" onClick={openLogout}>
                      <LogOut size={15} /> {t("Log out")}
                    </button>
                  </div>
                )}
              </details>
            </div>
          </header>
          <BrowserPushLoginPrompt />
          {logoutOpen && (
            <div
              className="modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !loggingOut)
                  setLogoutOpen(false);
              }}
            >
              <div
                className="logout-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="logout-title"
                aria-describedby="logout-description"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !loggingOut)
                    setLogoutOpen(false);
                  if (event.key === "Tab") {
                    const buttons = Array.from(
                      event.currentTarget.querySelectorAll<HTMLButtonElement>(
                        "button:not(:disabled)",
                      ),
                    );
                    const first = buttons[0];
                    const last = buttons[buttons.length - 1];
                    if (
                      event.shiftKey &&
                      document.activeElement === first &&
                      last
                    ) {
                      event.preventDefault();
                      last.focus();
                    } else if (
                      !event.shiftKey &&
                      document.activeElement === last &&
                      first
                    ) {
                      event.preventDefault();
                      first.focus();
                    }
                  }
                }}
              >
                <div className="logout-dialog-icon">
                  <LogOut size={23} />
                </div>
                <h2 id="logout-title">
                  <Translate text={"Log out of your account?"} />
                </h2>
                <p id="logout-description">
                  <Translate
                    text={
                      "You’ll need to sign in again to access your workspace."
                    }
                  />
                </p>
                {logoutError && (
                  <p className="form-error" role="alert">
                    {logoutError}
                  </p>
                )}
                <div className="logout-dialog-actions">
                  <Button
                    variant="secondary"
                    onClick={() => setLogoutOpen(false)}
                    disabled={loggingOut}
                    autoFocus
                  >
                    <Translate text={"Stay signed in"} />
                  </Button>
                  <Button
                    variant="destructive"
                    loading={loggingOut}
                    loadingLabel="Logging out…"
                    onClick={async () => {
                      setLoggingOut(true);
                      setLogoutError("");
                      try {
                        await logout();
                      } catch (error) {
                        setLogoutError(
                          error instanceof Error
                            ? error.message
                            : localizeText(
                                "Unable to log out. Please try again.",
                              ),
                        );
                        setLoggingOut(false);
                      }
                    }}
                  >
                    <LogOut size={16} /> <Translate text={"Log out"} />
                  </Button>
                </div>
              </div>
            </div>
          )}
          <div className={cn("content")} key={user?.branchId ?? "workspace"}>
            {children}
          </div>
          <WalkthroughController />
          <footer className="dashboard-footer">
            <span>© {new Date().getFullYear()} AOne · A-One by DigolTech</span>
            <nav aria-label="Support and legal">
              <Link href="/contact">
                <Translate text={"Contact"} />
              </Link>
              <Link href="/privacy-policy">
                <Translate text={"Privacy Policy"} />
              </Link>
              <Link href="/terms-and-conditions">
                <Translate text={"Terms"} />
              </Link>
            </nav>
          </footer>
        </main>
      </div>
    </WorkspaceHeadingContext.Provider>
  );
}
