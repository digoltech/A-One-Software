"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Trash2 } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";

export type DraftTableRow = {
  id: string;
  title: string;
  subtitle?: string;
  updatedAt: string;
  resumeHref: string;
};

/**
 * Shared Drafts table with row selection, bulk permanent delete,
 * Resume link, and single-row Discard button across all workspace hubs.
 */
export function DraftsTable({
  rows,
  columns,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  tableClassName = "tickets-table",
  scrollClassName = "tickets-table-wrap",
  emptyClassName = "tickets-empty",
  onDeleteDrafts,
}: {
  rows: DraftTableRow[];
  columns: { primary: string; secondary: string };
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon: ReactNode;
  tableClassName?: string;
  scrollClassName?: string;
  emptyClassName?: string;
  onDeleteDrafts: (ids: string[]) => Promise<void> | void;
}) {
  const t = useTranslations();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const visibleSelected = selectedIds.filter((id) =>
    rows.some((row) => row.id === id),
  );
  const allSelected = rows.length > 0 && visibleSelected.length === rows.length;

  function toggleAll() {
    setSelectedIds(allSelected ? [] : rows.map((r) => r.id));
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handlePermanentDelete(ids: string[]) {
    if (!ids.length || busy) return;
    setBusy(true);
    try {
      await onDeleteDrafts(ids);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } finally {
      setBusy(false);
    }
  }

  if (rows.length === 0) {
    return (
      <div className={emptyClassName}>
        {emptyIcon}
        <strong>{t(emptyTitle)}</strong>
        <p>{t(emptyDescription)}</p>
      </div>
    );
  }

  return (
    <div>
      {visibleSelected.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "10px 14px",
            borderBottom: "1px solid var(--line, #ece4e2)",
            background: "var(--surface-subtle, #faf6f5)",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {visibleSelected.length} {t("selected")}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="settings-photo-btn"
              disabled={busy}
              onClick={() => void handlePermanentDelete(visibleSelected)}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>
                {busy
                  ? t("Deleting…")
                  : `${t("Delete permanently")} (${visibleSelected.length})`}
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSelectedIds([])}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 34,
                padding: "0 14px",
                borderRadius: 999,
                border: "1px solid var(--line, #e6dad7)",
                background: "var(--surface, #ffffff)",
                color: "var(--ink, #181414)",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t("Clear")}
            </button>
          </div>
        </div>
      )}

      <div className={scrollClassName}>
        <table className={tableClassName}>
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label={t("Select all drafts")}
                />
              </th>
              <th>{t(columns.primary)}</th>
              <th>{t(columns.secondary)}</th>
              <th>{t("Updated")}</th>
              <th style={{ textAlign: "right" }}>{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((draft) => {
              const checked = visibleSelected.includes(draft.id);
              return (
                <tr
                  key={draft.id}
                  className={checked ? "is-selected-row" : undefined}
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(draft.id)}
                      aria-label={`${t("Select")} ${draft.title}`}
                    />
                  </td>
                  <td>
                    <Link
                      prefetch={false}
                      href={draft.resumeHref}
                      style={{ fontWeight: 700, color: "inherit" }}
                    >
                      {draft.title}
                    </Link>
                  </td>
                  <td>{draft.subtitle || "—"}</td>
                  <td>
                    {draft.updatedAt ? draft.updatedAt.slice(0, 10) : "—"}
                  </td>
                  <td>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: 8,
                      }}
                    >
                      <Link
                        prefetch={false}
                        href={draft.resumeHref}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          minHeight: 34,
                          padding: "0 14px",
                          borderRadius: 999,
                          border: "1px solid var(--line, #e6dad7)",
                          background: "var(--surface, #ffffff)",
                          color: "var(--ink, #181414)",
                          fontSize: 12.5,
                          fontWeight: 600,
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span>{t("Resume")}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        className="icon-action-btn is-danger"
                        disabled={busy}
                        title={t("Delete permanently")}
                        aria-label={`${t("Delete permanently")} ${draft.title}`}
                        onClick={() => void handlePermanentDelete([draft.id])}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
