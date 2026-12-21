"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { downloadTable, type ExportFormat } from "./table-export";
import { useTranslations } from "../i18n/LocaleProvider";
import "../styles/data-table.css";

export type TableExportColumn<T> = {
  id: string;
  label: string;
  value: (row: T) => unknown;
};

type TableExportModalProps<T> = {
  open: boolean;
  title: string;
  fileName: string;
  columns: TableExportColumn<T>[];
  rows: T[];
  totalRecords?: number;
  selectedRows?: T[];
  fetchAllRows?: () => Promise<T[]>;
  defaultScope?: "all" | "page" | "selected";
  showColumns?: boolean;
  onClose: () => void;
};

function TableExportModalContent<T>({
  title,
  fileName,
  columns,
  rows,
  totalRecords,
  selectedRows = [],
  fetchAllRows,
  defaultScope,
  showColumns = false,
  onClose,
}: Omit<TableExportModalProps<T>, "open">) {
  const t = useTranslations();
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [scope, setScope] = useState<"all" | "page" | "selected">(
    defaultScope ??
      (selectedRows.length > 0 ? "selected" : fetchAllRows ? "all" : "page"),
  );
  const [selectedColumnIds, setSelectedColumnIds] = useState<string[]>(() =>
    columns.map((c) => c.id),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const headerCount =
    scope === "selected"
      ? selectedRows.length
      : scope === "all" && totalRecords != null
        ? totalRecords
        : rows.length;
  const activeColumns = columns.filter((col) =>
    selectedColumnIds.includes(col.id),
  );

  function toggleColumn(id: string) {
    setSelectedColumnIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  async function handleDownload() {
    if (!activeColumns.length) {
      setError(t("Select at least one column to download."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const activeRows =
        scope === "selected" && selectedRows.length > 0
          ? selectedRows
          : scope === "all" && fetchAllRows
            ? await fetchAllRows()
            : rows;
      if (!activeRows.length) {
        setError(t("No rows available to download."));
        return;
      }
      await downloadTable(
        t(title),
        activeColumns.map((col) => ({
          header: t(col.label),
          values: activeRows.map((row) => String(col.value(row) ?? "")),
        })),
        format,
        scope === "selected" ? "selected" : scope === "all" ? "all" : fileName,
      );
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("Unable to export data."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="data-table-export-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="data-table-export-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`${t("Download data")} — ${t(title)}`}
      >
        <div className="data-table-export-heading">
          <div className="data-table-export-title-wrap">
            <span className="data-table-export-icon" aria-hidden="true">
              <Download size={19} />
            </span>
            <div>
              <span className="data-table-export-eyebrow">
                {t("Export data")}
              </span>
              <h2>{t("Download data")}</h2>
              <p>
                {t(title)} · {headerCount.toLocaleString()} {t("records")}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("Close")}
            disabled={busy}
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>

        <fieldset className="data-table-export-options">
          <legend>{t("File format")}</legend>
          {(["csv", "xlsx", "pdf"] as const).map((item) => (
            <label key={item} className={format === item ? "active" : ""}>
              <input
                type="radio"
                name="export-modal-format"
                value={item}
                checked={format === item}
                onChange={() => setFormat(item)}
              />
              {item === "xlsx"
                ? "Excel (.xlsx)"
                : `${item.toUpperCase()} (.${item})`}
            </label>
          ))}
        </fieldset>

        <fieldset className="data-table-export-options scope-options">
          <legend>{t("Rows to download")}</legend>
          <label className={scope === "all" ? "active" : ""}>
            <input
              type="radio"
              name="export-modal-scope"
              checked={scope === "all"}
              onChange={() => setScope("all")}
            />
            {t("All data")}
          </label>
          <label className={scope === "page" ? "active" : ""}>
            <input
              type="radio"
              name="export-modal-scope"
              checked={scope === "page"}
              onChange={() => setScope("page")}
            />
            {t("Current page")}{" "}
            <small>
              {rows.length.toLocaleString()} {t("records")}
            </small>
          </label>
          {selectedRows.length > 0 && (
            <label className={scope === "selected" ? "active" : ""}>
              <input
                type="radio"
                name="export-modal-scope"
                checked={scope === "selected"}
                onChange={() => setScope("selected")}
              />
              {t("Selected rows")}{" "}
              <small>
                {selectedRows.length.toLocaleString()} {t("records")}
              </small>
            </label>
          )}
        </fieldset>

        {showColumns && (
          <fieldset className="data-table-export-options">
            <legend
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
                gap: 10,
              }}
            >
              <span>{t("Columns")}</span>
              <span style={{ display: "inline-flex", gap: 8, fontSize: 12 }}>
                <button
                  type="button"
                  onClick={() => setSelectedColumnIds(columns.map((c) => c.id))}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#c8102e",
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {t("Select all")}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedColumnIds([])}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#64748b",
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {t("Clear")}
                </button>
              </span>
            </legend>
            {columns.map((col) => {
              const checked = selectedColumnIds.includes(col.id);
              return (
                <label key={col.id} className={checked ? "active" : ""}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleColumn(col.id)}
                  />
                  {t(col.label)}
                </label>
              );
            })}
          </fieldset>
        )}

        {error && (
          <p className="data-table-export-error" role="alert">
            {error}
          </p>
        )}

        <div className="data-table-export-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            type="button"
            disabled={busy || !activeColumns.length}
            onClick={() => void handleDownload()}
          >
            <Download size={16} />{" "}
            {busy ? t("Preparing download…") : t("Download")}
          </button>
        </div>
      </section>
    </div>
  );
}

export function TableExportModal<T>(props: TableExportModalProps<T>) {
  if (!props.open) return null;
  return <TableExportModalContent {...props} />;
}
