"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Bus,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Ticket,
  Trash2,
  Undo2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { CustomSelect } from "../../ui/CustomSelect";
import {
  notificationCategoryLabels,
  type NotificationCategory,
} from "@traos/shared";
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  restoreNotification,
} from "../auth/services/api-client";
import { NotificationSettings } from "./NotificationSettings";
import { announceNotificationsChanged } from "./notification-client";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/notifications-hub.css";

type Notice = Awaited<ReturnType<typeof getNotifications>>["items"][number];
type ReadFilter = "all" | "read" | "unread";
type SortOption = "newest" | "oldest" | "unread";
type VisibilityOption = "active" | "deleted" | "all";

const PAGE_SIZE = 6;

function getCategoryGroup(category: string | null): string {
  if (!category) return "general";
  if (category === "bookings") return "bookings";
  if (
    category === "payments" ||
    category === "cancellationRequests" ||
    category === "cancellationResults"
  ) {
    return "payments";
  }
  if (
    category === "tourPackages" ||
    category === "tours" ||
    category === "trips"
  ) {
    return "tourPackages";
  }
  if (
    category === "team" ||
    category === "members" ||
    category === "roles" ||
    category === "trial" ||
    category === "subscriptionChanges"
  ) {
    return "team";
  }
  return category;
}

function NoticeIcon({ category }: { category: string | null }) {
  if (category === "bookings") {
    return (
      <span className="notice-icon-tile is-booking" aria-hidden="true">
        <Ticket size={18} />
      </span>
    );
  }
  if (
    category === "cancellationRequests" ||
    category === "cancellationResults"
  ) {
    return (
      <span className="notice-icon-tile is-cancellation" aria-hidden="true">
        <Undo2 size={18} />
      </span>
    );
  }
  if (category === "payments") {
    return (
      <span className="notice-icon-tile is-payment" aria-hidden="true">
        <Wallet size={18} />
      </span>
    );
  }
  if (
    category === "tourPackages" ||
    category === "tours" ||
    category === "trips"
  ) {
    return (
      <span className="notice-icon-tile is-tour" aria-hidden="true">
        <Bus size={18} />
      </span>
    );
  }
  if (category === "team" || category === "members" || category === "roles") {
    return (
      <span className="notice-icon-tile is-team" aria-hidden="true">
        <Users size={18} />
      </span>
    );
  }
  return (
    <span className="notice-icon-tile is-general" aria-hidden="true">
      <Bell size={18} />
    </span>
  );
}

function formatRelativeNoticeTime(
  value: string,
  nowMs: number,
  locale: string,
  justNowLabel: string,
  yesterdayLabel: string,
): string {
  const created = new Date(value).getTime();
  if (Number.isNaN(created)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - created) / 1000));
  if (diffSec < 60) return justNowLabel;

  const rtf = new Intl.RelativeTimeFormat(`${locale}-IN`, { numeric: "auto" });
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return rtf.format(-diffMin, "minute");

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return rtf.format(-diffHours, "hour");

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return yesterdayLabel;
  if (diffDays < 30) return rtf.format(-diffDays, "day");

  return new Intl.DateTimeFormat(`${locale}-IN`, {
    dateStyle: "medium",
  }).format(new Date(value));
}

function buildPageNumbers(
  current: number,
  totalPages: number,
): (number | "dots")[] {
  if (totalPages <= 1) return [1];
  const sorted = [
    ...new Set([
      1,
      totalPages,
      current,
      ...(current - 1 >= 1 ? [current - 1] : []),
      ...(current + 1 <= totalPages ? [current + 1] : []),
    ]),
  ].sort((a, b) => a - b);
  const result: (number | "dots")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push("dots");
    }
    result.push(sorted[i]);
  }
  return result;
}

export function NotificationsPage({
  preferencesOnly = false,
}: {
  preferencesOnly?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { branches, employees } = useAgencyBranchesAndEmployees();

  const [items, setItems] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [read, setRead] = useState<ReadFilter>("all");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<SortOption>("newest");
  const [visibility, setVisibility] = useState<VisibilityOption>("active");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [bulkDownloadOpen, setBulkDownloadOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<
    { mode: "single"; item: Notice } | { mode: "bulk"; ids: string[] } | null
  >(null);

  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(!preferencesOnly);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const requestId = useRef(0);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const bulkDownloadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(target)
      ) {
        setDownloadMenuOpen(false);
      }
      if (
        bulkDownloadRef.current &&
        !bulkDownloadRef.current.contains(target)
      ) {
        setBulkDownloadOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDownloadMenuOpen(false);
        setBulkDownloadOpen(false);
        setConfirmDelete(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = query.trim();
      setSearch((prev) => {
        if (prev !== trimmed) setPage(1);
        return trimmed;
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    if (preferencesOnly) return;
    const currentRequest = ++requestId.current;
    try {
      const result = await getNotifications({
        page,
        pageSize: PAGE_SIZE,
        sort,
        search,
        read,
        category,
        visibility,
      });
      if (currentRequest !== requestId.current) return;
      setItems(result.items);
      setUnreadCount(result.unreadCount);
      setTotalCount(result.totalCount);
      setNowMs(Date.now());
      setError("");
      setLoading(false);
    } catch (cause) {
      if (currentRequest === requestId.current) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load notifications. Please retry.",
        );
        setLoading(false);
      }
    }
  }, [preferencesOnly, page, sort, search, read, category, visibility]);

  useEffect(() => {
    if (preferencesOnly) return;
    const refresh = () => {
      void load();
    };
    refresh();
    const refreshWhenVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(refreshWhenVisible, 30000);
    window.addEventListener("notifications-changed", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const worker = (event: MessageEvent) => {
      if (event.data?.type === "notifications-changed") refresh();
    };
    navigator.serviceWorker?.addEventListener("message", worker);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("Traos-notifications")
        : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      requestId.current += 1;
      window.clearInterval(timer);
      window.removeEventListener("notifications-changed", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      navigator.serviceWorker?.removeEventListener("message", worker);
      channel?.close();
    };
  }, [load, preferencesOnly]);

  const displayedItems = useMemo(() => {
    let list = items;
    if (branchFilter) {
      list = list.filter((item) => {
        const record = item as Record<string, unknown>;
        const booking = record.booking as Record<string, unknown> | undefined;
        const bId = booking?.branchId ?? record.branchId;
        return bId === branchFilter;
      });
    }
    if (employeeFilter) {
      list = list.filter((item) => {
        const record = item as Record<string, unknown>;
        return (
          record.userId === employeeFilter ||
          record.bookedById === employeeFilter ||
          record.actorId === employeeFilter
        );
      });
    }
    return list;
  }, [items, branchFilter, employeeFilter]);

  if (preferencesOnly) {
    return <NotificationSettings />;
  }

  const categoryLabel = (cat: string | null) => {
    const group = getCategoryGroup(cat);
    if (group === "bookings") return t("Bookings");
    if (group === "payments") return t("Payments");
    if (group === "tourPackages") return t("Tour packages");
    if (group === "team") return t("Team");
    if (cat && cat in notificationCategoryLabels) {
      return t(notificationCategoryLabels[cat as NotificationCategory]);
    }
    return t("General");
  };

  async function handleMarkAllRead() {
    setBusy("mark-all");
    setError("");
    try {
      await markAllNotificationsRead();
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to mark notifications as read.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleToggleRead(item: Notice) {
    if (!item.userId) return;
    setBusy(item.id);
    setError("");
    try {
      if (item.readAt) await markNotificationUnread(item.id);
      else await markNotificationRead(item.id);
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update notification.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setBusy("delete");
    setError("");
    try {
      if (confirmDelete.mode === "single") {
        await deleteNotification(confirmDelete.item.id);
        setSelectedIds((prev) =>
          prev.filter((id) => id !== confirmDelete.item.id),
        );
      } else {
        await Promise.all(
          confirmDelete.ids.map((id) => deleteNotification(id)),
        );
        setSelectedIds([]);
      }
      setSelectedIds((prev) =>
        confirmDelete.mode === "single"
          ? prev.filter((id) => id !== confirmDelete.item.id)
          : [],
      );
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to remove notification.",
      );
    } finally {
      setConfirmDelete(null);
      setBusy("");
    }
  }

  async function handleRestore(item: Notice) {
    setBusy(item.id);
    setError("");
    try {
      await restoreNotification(item.id);
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to restore notification.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleBulkRead() {
    if (!selectedIds.length) return;
    setBusy("bulk-read");
    setError("");
    try {
      const targetItems = displayedItems.filter(
        (item) => selectedIds.includes(item.id) && item.userId && !item.readAt,
      );
      await Promise.all(
        targetItems.map((item) => markNotificationRead(item.id)),
      );
      setSelectedIds([]);
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to mark selected notifications read.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleBulkRestore() {
    if (!selectedIds.length) return;
    setBusy("bulk-restore");
    setError("");
    try {
      await Promise.all(selectedIds.map((id) => restoreNotification(id)));
      setSelectedIds([]);
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to restore selected notifications.",
      );
    } finally {
      setBusy("");
    }
  }

  async function handleExport(format: ExportFormat, onlySelected = false) {
    setDownloadMenuOpen(false);
    setBulkDownloadOpen(false);
    setExporting(true);
    setError("");
    try {
      let rows: Notice[] = [];
      if (onlySelected) {
        rows = displayedItems.filter((item) => selectedIds.includes(item.id));
      } else {
        let cursor: string | null = null;
        do {
          const batch = await getNotifications({
            ...(cursor ? { cursor } : {}),
            sort,
            search,
            read,
            category,
            visibility,
          });
          rows.push(...batch.items);
          cursor = batch.nextCursor;
        } while (cursor);
      }

      await downloadTable(
        "Notifications",
        [
          {
            header: "Notification",
            values: rows.map((r) => r.subject.replaceAll("_", " ")),
          },
          {
            header: "Details",
            values: rows.map((r) => r.message),
          },
          {
            header: "Category",
            values: rows.map((r) => categoryLabel(r.category)),
          },
          {
            header: "Status",
            values: rows.map((r) =>
              r.deletedAt
                ? t("Removed")
                : r.userId
                  ? r.readAt
                    ? t("Read")
                    : t("Unread")
                  : t("General"),
            ),
          },
          {
            header: "Received",
            values: rows.map((r) =>
              new Intl.DateTimeFormat(`${locale}-IN`, {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(r.createdAt)),
            ),
          },
        ],
        format,
        onlySelected ? "selected" : "list",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to export notifications.",
      );
    } finally {
      setExporting(false);
    }
  }

  const allOnPageSelected =
    displayedItems.length > 0 &&
    displayedItems.every((item) => selectedIds.includes(item.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayedItems.map((item) => item.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const hasAdvancedFilters =
    sort !== "newest" ||
    visibility !== "active" ||
    Boolean(branchFilter) ||
    Boolean(employeeFilter);

  const hasAnyFilters =
    Boolean(search) ||
    read !== "all" ||
    Boolean(category) ||
    hasAdvancedFilters;

  const clearAllFilters = () => {
    setQuery("");
    setSearch("");
    setRead("all");
    setCategory("");
    setSort("newest");
    setVisibility("active");
    setBranchFilter("");
    setEmployeeFilter("");
    setPage(1);
    setSelectedIds([]);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startRange = totalCount === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endRange = Math.min(
    totalCount,
    (safePage - 1) * PAGE_SIZE + displayedItems.length,
  );
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  const activePillKey =
    read === "unread" && !category
      ? "unread"
      : read === "read" && !category
        ? "read"
        : category
          ? category
          : "all";

  return (
    <div className="notifications-hub">
      {/* Header */}
      <header className="notifications-header-row">
        <div className="notifications-title-group">
          <h1>{t("Notifications")}</h1>
          <p className="notifications-subtitle">
            {t("Search, view and remove")}
          </p>
        </div>
        <div className="notifications-header-actions">
          <Link
            href="/dashboard/notifications/settings"
            className="icon-action-btn is-lg"
            title={t("Settings")}
            aria-label={t("Settings")}
          >
            <Settings size={17} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="icon-action-btn is-lg is-soft-brand"
            disabled={busy === "mark-all" || unreadCount === 0}
            title={t("Mark all read")}
            aria-label={t("Mark all read")}
            onClick={() => void handleMarkAllRead()}
          >
            <Check size={17} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Search + Filter + Download Toolbar */}
      <div className="notifications-toolbar">
        <div className="notifications-search-box">
          <Search
            size={17}
            className="notifications-search-icon"
            aria-hidden="true"
          />
          <input
            type="search"
            className="notifications-search-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLoading(true);
            }}
            placeholder={t("Search notifications")}
            aria-label={t("Search notifications")}
          />
          {query && (
            <button
              type="button"
              className="notifications-search-clear"
              onClick={() => {
                setQuery("");
                setSearch("");
                setPage(1);
              }}
              aria-label={t("Clear filters")}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`icon-action-btn is-lg ${filtersOpen || hasAdvancedFilters ? "is-active" : ""}`}
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          title={t("Filter")}
          aria-label={t("Filter")}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>

        <div className="notifications-download-wrap" ref={downloadMenuRef}>
          <button
            type="button"
            className="icon-action-btn is-lg is-soft-brand"
            disabled={exporting}
            title={exporting ? t("Exporting…") : t("Download")}
            aria-label={exporting ? t("Exporting…") : t("Download")}
            onClick={() => setDownloadMenuOpen((open) => !open)}
          >
            <Download size={16} aria-hidden="true" />
          </button>
          {downloadMenuOpen && (
            <div className="notifications-download-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExport("csv")}
              >
                {t("CSV (.csv)")}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExport("xlsx")}
              >
                {t("Excel (.xlsx)")}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleExport("pdf")}
              >
                {t("PDF (.pdf)")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Category & Status Pills Row (Screenshot 1) */}
      <div
        className="notifications-pills-row"
        role="tablist"
        aria-label={t("Notifications")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "all"}
          className={`notifications-pill-btn${activePillKey === "all" ? " is-active" : ""}`}
          onClick={() => {
            setRead("all");
            setCategory("");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("All")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "unread"}
          className={`notifications-pill-btn${activePillKey === "unread" ? " is-active" : ""}`}
          onClick={() => {
            setRead("unread");
            setCategory("");
            setPage(1);
            setLoading(true);
          }}
        >
          <span>{t("Unread")}</span>
          {unreadCount > 0 && (
            <span className="notifications-pill-count">{unreadCount}</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "read"}
          className={`notifications-pill-btn${activePillKey === "read" ? " is-active" : ""}`}
          onClick={() => {
            setRead("read");
            setCategory("");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("Read")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "bookings"}
          className={`notifications-pill-btn${activePillKey === "bookings" ? " is-active" : ""}`}
          onClick={() => {
            setRead("all");
            setCategory("bookings");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("Bookings")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "payments"}
          className={`notifications-pill-btn${activePillKey === "payments" ? " is-active" : ""}`}
          onClick={() => {
            setRead("all");
            setCategory("payments");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("Payments")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "tourPackages"}
          className={`notifications-pill-btn${activePillKey === "tourPackages" ? " is-active" : ""}`}
          onClick={() => {
            setRead("all");
            setCategory("tourPackages");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("Tour packages")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePillKey === "team"}
          className={`notifications-pill-btn${activePillKey === "team" ? " is-active" : ""}`}
          onClick={() => {
            setRead("all");
            setCategory("team");
            setPage(1);
            setLoading(true);
          }}
        >
          {t("Team")}
        </button>
      </div>

      {/* Expandable Filter & Sort Strip (Consistent with Customers/Team/Branches) */}
      {(filtersOpen || hasAdvancedFilters) && (
        <div className="notifications-filter-panel">
          <CustomSelect
            className={`notifications-select${sort !== "newest" ? " is-active" : ""}`}
            aria-label={t("Sort")}
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SortOption);
              setPage(1);
              setLoading(true);
            }}
          >
            <option value="newest">
              {t("Sort")}: {t("Newest first")}
            </option>
            <option value="oldest">
              {t("Sort")}: {t("Oldest first")}
            </option>
            <option value="unread">
              {t("Sort")}: {t("Unread first")}
            </option>
          </CustomSelect>

          <CustomSelect
            className={`notifications-select${visibility !== "active" ? " is-active" : ""}`}
            aria-label={t("More")}
            value={visibility}
            onChange={(event) => {
              setVisibility(event.target.value as VisibilityOption);
              setSelectedIds([]);
              setPage(1);
              setLoading(true);
            }}
          >
            <option value="active">{t("Active")}</option>
            <option value="deleted">{t("Removed")}</option>
            <option value="all">{t("All records")}</option>
          </CustomSelect>

          {branches.length > 0 && (
            <CustomSelect
              className={`notifications-select${branchFilter ? " is-active" : ""}`}
              aria-label={t("All branches")}
              value={branchFilter}
              onChange={(event) => setBranchFilter(event.target.value)}
            >
              <option value="">{t("All branches")}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </CustomSelect>
          )}

          {employees.length > 0 && (
            <CustomSelect
              className={`notifications-select${employeeFilter ? " is-active" : ""}`}
              aria-label={t("Team")}
              value={employeeFilter}
              onChange={(event) => setEmployeeFilter(event.target.value)}
            >
              <option value="">
                {t("Team")}: {t("All")}
              </option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </CustomSelect>
          )}

          {hasAnyFilters && (
            <button
              type="button"
              className="notifications-clear-btn"
              onClick={clearAllFilters}
            >
              <X size={14} aria-hidden="true" />
              <span>{t("Clear filters")}</span>
            </button>
          )}
        </div>
      )}

      {/* Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div
          className="notifications-bulk-bar"
          role="region"
          aria-label={t("Select all")}
        >
          <label className="notifications-bulk-left">
            <input
              type="checkbox"
              className="notice-check-input"
              checked={allOnPageSelected}
              onChange={toggleSelectAll}
            />
            <span>{selectedIds.length} selected</span>
          </label>
          <div className="notifications-bulk-actions">
            {visibility !== "deleted" ? (
              <>
                <button
                  type="button"
                  className="icon-action-btn"
                  disabled={!!busy}
                  title={t("Mark read")}
                  aria-label={t("Mark read")}
                  onClick={() => void handleBulkRead()}
                >
                  <Check size={15} aria-hidden="true" />
                </button>
                <div
                  className="notifications-download-wrap"
                  ref={bulkDownloadRef}
                >
                  <button
                    type="button"
                    className="icon-action-btn"
                    disabled={exporting}
                    title={t("Download selected")}
                    aria-label={t("Download selected")}
                    onClick={() => setBulkDownloadOpen((open) => !open)}
                  >
                    <Download size={15} aria-hidden="true" />
                  </button>
                  {bulkDownloadOpen && (
                    <div className="notifications-download-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleExport("csv", true)}
                      >
                        {t("CSV (.csv)")}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleExport("xlsx", true)}
                      >
                        {t("Excel (.xlsx)")}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleExport("pdf", true)}
                      >
                        {t("PDF (.pdf)")}
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-action-btn is-danger"
                  disabled={!!busy}
                  title={t("Delete")}
                  aria-label={t("Delete")}
                  onClick={() =>
                    setConfirmDelete({ mode: "bulk", ids: [...selectedIds] })
                  }
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="icon-action-btn is-restore"
                disabled={!!busy}
                title={t("Restore")}
                aria-label={t("Restore")}
                onClick={() => void handleBulkRestore()}
              >
                <RotateCcw size={15} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="icon-action-btn"
              title={t("Clear selection")}
              aria-label={t("Clear selection")}
              onClick={() => setSelectedIds([])}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="notifications-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}

      {/* Notification Cards Stack */}
      <div className="notifications-list">
        {loading ? (
          Array.from({ length: 4 }, (_, index) => (
            <div
              className="notice-card"
              key={`skeleton-${index}`}
              aria-hidden="true"
            >
              <div className="notice-icon-tile is-general" />
              <div className="notice-card-body">
                <span className="notice-card-title">…</span>
                <span className="notice-card-message">…</span>
              </div>
            </div>
          ))
        ) : displayedItems.length === 0 ? (
          <div className="notice-empty-card">
            <Bell size={24} aria-hidden="true" />
            <strong>
              {read === "unread" && !search && !category
                ? "You're all caught up."
                : "No notifications match your search or filters."}
            </strong>
            {hasAnyFilters && (
              <button
                type="button"
                className="notifications-clear-btn"
                onClick={clearAllFilters}
              >
                {t("Clear filters")}
              </button>
            )}
          </div>
        ) : (
          displayedItems.map((item) => {
            const isUnread = Boolean(
              item.userId && !item.readAt && !item.deletedAt,
            );
            const isSelected = selectedIds.includes(item.id);
            const titleText = item.subject.replaceAll("_", " ");
            const href =
              item.targetPath ??
              (item.booking?.pnr
                ? `/dashboard/bookings/${encodeURIComponent(item.booking.pnr)}`
                : null);

            return (
              <article
                key={item.id}
                className={`notice-card${isUnread ? " is-unread" : ""}${isSelected ? " is-selected" : ""}`}
              >
                <label className="notice-check-wrap">
                  <input
                    type="checkbox"
                    className="notice-check-input"
                    checked={isSelected}
                    onChange={() => toggleSelectOne(item.id)}
                    aria-label={titleText}
                  />
                </label>

                <NoticeIcon category={item.category} />

                <div className="notice-card-body">
                  {href && !item.deletedAt ? (
                    <Link
                      href={href}
                      className="notice-card-title"
                      onClick={() => {
                        if (isUnread) void handleToggleRead(item);
                      }}
                    >
                      {titleText}
                    </Link>
                  ) : (
                    <p className="notice-card-title">{titleText}</p>
                  )}
                  <p className="notice-card-message">{item.message}</p>
                  <time dateTime={item.createdAt} className="notice-card-time">
                    {formatRelativeNoticeTime(
                      item.createdAt,
                      nowMs,
                      locale,
                      t("Just now"),
                      t("Yesterday"),
                    )}
                  </time>
                </div>

                <div className="notice-card-right">
                  {isUnread && (
                    <button
                      type="button"
                      className="notice-unread-dot"
                      disabled={busy === item.id}
                      onClick={() => void handleToggleRead(item)}
                      title={t("Mark read")}
                      aria-label={t("Mark read")}
                    />
                  )}
                  {item.deletedAt ? (
                    <button
                      type="button"
                      className="notice-restore-btn"
                      disabled={busy === item.id}
                      onClick={() => void handleRestore(item)}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>{t("Restore")}</span>
                    </button>
                  ) : (
                    item.userId && (
                      <button
                        type="button"
                        className="notice-trash-btn"
                        disabled={busy === item.id}
                        onClick={() =>
                          setConfirmDelete({ mode: "single", item })
                        }
                        aria-label={`${t("Delete")}: ${titleText}`}
                        title={t("Delete")}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Pagination Footer (1-6 / 24 + Page Numbers) */}
      {!loading && totalCount > 0 && (
        <div className="notifications-pagination">
          <span className="notifications-range-text">
            Showing {startRange}–{endRange} of {totalCount}
          </span>
          <div
            className="notifications-page-numbers"
            role="navigation"
            aria-label="Pagination"
          >
            {totalPages > 1 && (
              <button
                type="button"
                className="notifications-page-btn"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => {
                  if (safePage > 1) {
                    setPage(safePage - 1);
                    setLoading(true);
                  }
                }}
              >
                <ChevronLeft size={14} />
              </button>
            )}
            {pageNumbers.map((item, idx) =>
              item === "dots" ? (
                <span
                  key={`dots-${idx}`}
                  style={{ padding: "0 4px", color: "#9c8c89" }}
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`notifications-page-btn${item === safePage ? " is-active" : ""}`}
                  onClick={() => {
                    if (item !== safePage) {
                      setPage(item);
                      setLoading(true);
                    }
                  }}
                >
                  {item}
                </button>
              ),
            )}
            {totalPages > 1 && (
              <button
                type="button"
                className="notifications-page-btn"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => {
                  if (safePage < totalPages) {
                    setPage(safePage + 1);
                    setLoading(true);
                  }
                }}
              >
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Remove Notification Confirmation Dialog (Screenshot 2) */}
      {confirmDelete && (
        <div
          className="notice-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notice-remove-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && busy !== "delete") {
              setConfirmDelete(null);
            }
          }}
        >
          <div className="notice-modal-card">
            <div className="notice-modal-badge" aria-hidden="true">
              <AlertTriangle size={20} />
            </div>
            <h2 id="notice-remove-title" className="notice-modal-title">
              {t("Remove this notification?")}
            </h2>
            <p className="notice-modal-desc">
              {t(
                'It will move to "Removed". You can restore it within 30 days.',
              )}
            </p>
            <div className="notice-modal-actions">
              <button
                type="button"
                className="notice-modal-confirm-btn"
                disabled={busy === "delete"}
                onClick={() => void handleConfirmDelete()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{t("Yes, remove")}</span>
              </button>
              <button
                type="button"
                className="notice-modal-keep-btn"
                disabled={busy === "delete"}
                onClick={() => setConfirmDelete(null)}
                autoFocus
              >
                {t("Keep")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
