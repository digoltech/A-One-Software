"use client";

import { useEffect, useId } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import "../styles/confirmation-modal.css";
import "../styles/delete-record.css";

/**
 * Shared deletion confirmation modal matching DeleteRecordButton's visual design.
 */
export function UnifiedDeleteModal({
  open,
  title,
  message,
  name,
  kind,
  eyebrow = "CONFIRM DELETION",
  confirmLabel = "Delete",
  busyLabel = "Deleting…",
  cancelLabel = "Cancel",
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  name?: string;
  kind?: string;
  eyebrow?: string;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="unified-delete-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(15, 23, 42, 0.52)",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        className="confirmation-modal delete-record-dialog"
        style={{
          display: "block",
          position: "relative",
          inset: "auto",
          margin: 0,
          width: "min(500px, calc(100vw - 32px))",
          maxWidth: "100%",
          background: "var(--surface, #ffffff)",
          color: "var(--ink, #141923)",
          borderRadius: 20,
          border: "1px solid var(--line, #e6dad7)",
          boxShadow: "0 24px 64px rgba(15, 23, 42, 0.24)",
          overflow: "hidden",
        }}
      >
        <div
          className="confirmation-modal-content delete-record-content"
          style={{
            position: "relative",
            padding: 24,
            background: "var(--surface, #ffffff)",
            color: "var(--ink, #141923)",
          }}
        >
          <button
            type="button"
            className="confirmation-modal-close"
            aria-label={t("Close")}
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
          <div className="delete-record-header">
            <span className="delete-record-icon">
              <AlertTriangle size={22} aria-hidden="true" />
            </span>
            <div className="delete-record-heading">
              <p className="delete-record-eyebrow">{t(eyebrow)}</p>
              <h2 id={titleId}>{t(title)}</h2>
            </div>
          </div>
          {name && (
            <div className="delete-record-name">
              <strong>{name}</strong>
              {kind && <span className="delete-record-kind">{t(kind)}</span>}
            </div>
          )}
          <p id={descriptionId} className="delete-record-message">
            {t(message)}
          </p>
          <div className="confirmation-modal-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={onClose}
            >
              {t(cancelLabel)}
            </button>
            <button
              type="button"
              className="button button-destructive"
              disabled={busy}
              onClick={onConfirm}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>{busy ? t(busyLabel) : t(confirmLabel)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
