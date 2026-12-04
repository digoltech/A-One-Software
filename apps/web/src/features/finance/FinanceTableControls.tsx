"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, X } from "lucide-react";
import { Translate } from "../../i18n/Translate";
import type { ExportFormat } from "../../ui/table-export";
import type { SortDirection } from "./finance-format";

export function FinanceSortButton<K extends string>({
  label,
  columnKey,
  sortKey,
  sortDir,
  onToggle,
}: {
  label: string;
  columnKey: K;
  sortKey: K | null;
  sortDir: SortDirection;
  onToggle: (key: K) => void;
}) {
  const isActive = sortKey === columnKey;
  return (
    <button
      type="button"
      className={`finance-sort-btn ${isActive ? "is-active" : ""}`}
      onClick={() => onToggle(columnKey)}
    >
      <span>
        <Translate text={label} />
      </span>
      {!isActive ? (
        <ArrowUpDown size={13} aria-hidden="true" />
      ) : sortDir === "asc" ? (
        <ArrowUp size={13} aria-hidden="true" />
      ) : (
        <ArrowDown size={13} aria-hidden="true" />
      )}
    </button>
  );
}

export function FinanceSelectionBar({
  selectedCount,
  exporting,
  onExportSelected,
  onClearSelection,
}: {
  selectedCount: number;
  exporting: boolean;
  onExportSelected: (format: ExportFormat) => void;
  onClearSelection: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <div
      className="finance-selection-bar"
      role="region"
      aria-label="Selection actions"
    >
      <span className="finance-selection-count">
        {selectedCount} <Translate text="selected" />
      </span>
      <div className="finance-bulk-actions">
        <div className="finance-bulk-wrap" ref={menuRef}>
          <button
            type="button"
            className="finance-bulk-btn"
            disabled={selectedCount === 0 || exporting}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((curr) => !curr)}
          >
            <Download size={14} aria-hidden="true" />
            <span>
              <Translate text="Download selected" />
            </span>
          </button>
          {menuOpen && (
            <div className="finance-download-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onExportSelected("csv");
                }}
              >
                CSV (.csv)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onExportSelected("xlsx");
                }}
              >
                Excel (.xlsx)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onExportSelected("pdf");
                }}
              >
                PDF (.pdf)
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="finance-bulk-btn"
          disabled={selectedCount === 0}
          onClick={onClearSelection}
        >
          <X size={14} aria-hidden="true" />
          <span>
            <Translate text="Clear selection" />
          </span>
        </button>
      </div>
    </div>
  );
}
