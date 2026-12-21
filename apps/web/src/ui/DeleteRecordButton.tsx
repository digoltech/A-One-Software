"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Archive, RefreshCw, Trash2, X } from "lucide-react";
import { Button } from "./Button";
import {
  getDeletionPreview,
  deleteTransportRecord,
  updateTrip,
  type DeletionPreview,
  type DeletionResource,
} from "../features/auth/services/api-client";
import "../styles/confirmation-modal.css";
import "../styles/delete-record.css";

export function DeleteRecordButton({
  resource,
  id,
  returnHref,
  onDeleted,
  triggerClassName,
  triggerAriaLabel,
  triggerIconOnly = false,
}: {
  resource: DeletionResource;
  id: string;
  returnHref?: string;
  onDeleted?: () => void | Promise<void>;
  triggerClassName?: string;
  triggerAriaLabel?: string;
  triggerIconOnly?: boolean;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<DeletionPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "delete" | "cancel" | null>(
    null,
  );
  const [statusChanged, setStatusChanged] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const open = Boolean(plan);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    if (element && !element.open) element.showModal();
    closeButton.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus();
    };
  }, [open]);
  function close() {
    if (busy) return;
    const changed = statusChanged;
    setPlan(null);
    setError("");
    setStatusChanged(false);
    if (changed) {
      if (onDeleted) void onDeleted();
      else router.refresh();
    }
  }
  async function cancelScheduledTripAndRefresh() {
    if (!plan || busy || resource !== "trips") return;
    setBusy("cancel");
    setError("");
    try {
      await updateTrip(id, { status: "CANCELLED" });
      setStatusChanged(true);
      setAcknowledged(false);
      setPlan(await getDeletionPreview(resource, id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to cancel this trip",
      );
    } finally {
      setBusy(null);
    }
  }
  async function preview() {
    setBusy("preview");
    setError("");
    setStatusChanged(false);
    setAcknowledged(false);
    try {
      setPlan(await getDeletionPreview(resource, id));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to check related records",
      );
    } finally {
      setBusy(null);
    }
  }
  async function remove() {
    if (
      !plan ||
      busy ||
      plan.mode === "blocked" ||
      (plan.associations.length && !acknowledged)
    )
      return;
    setBusy("delete");
    setError("");
    try {
      await deleteTransportRecord(resource, id, plan.version);
      setPlan(null);
      if (onDeleted) {
        await onDeleted();
      } else if (returnHref) {
        router.replace(returnHref);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete this record",
      );
    } finally {
      setBusy(null);
    }
  }
  const action = plan?.mode === "archive" ? "Archive" : "Delete";
  return (
    <div className="delete-record-control">
      {triggerClassName ? (
        <button
          type="button"
          className={triggerClassName}
          aria-label={triggerAriaLabel}
          title={triggerAriaLabel}
          disabled={busy === "preview" && !plan}
          onClick={() => void preview()}
        >
          {triggerIconOnly ? (
            busy === "preview" && !plan ? (
              <RefreshCw size={14} aria-hidden="true" />
            ) : (
              <Trash2 size={15} aria-hidden="true" />
            )
          ) : busy === "preview" && !plan ? (
            "Checking…"
          ) : (
            "Delete"
          )}
        </button>
      ) : (
        <Button
          variant="destructive"
          loading={busy === "preview" && !plan}
          loadingLabel="Checking links…"
          onClick={() => void preview()}
        >
          <Trash2 size={16} aria-hidden="true" /> Delete
        </Button>
      )}
      {!plan && error && (
        <p role="alert" className="delete-record-error">
          {error}
        </p>
      )}
      {plan && (
        <dialog
          ref={dialog}
          className="confirmation-modal delete-record-dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          aria-modal="true"
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="confirmation-modal-content delete-record-content">
            <button
              type="button"
              className="confirmation-modal-close"
              ref={closeButton}
              aria-label="Close deletion confirmation"
              disabled={Boolean(busy)}
              onClick={close}
            >
              <X size={18} />
            </button>
            <div className="delete-record-header">
              <span className="delete-record-icon">
                <AlertTriangle size={22} aria-hidden="true" />
              </span>
              <div className="delete-record-heading">
                <p className="delete-record-eyebrow">
                  {plan.mode === "delete"
                    ? "PERMANENT DELETION"
                    : "LINKED RECORDS FOUND"}
                </p>
                <h2 id={titleId}>
                  {plan.mode === "delete"
                    ? `Delete ${plan.kind}?`
                    : plan.mode === "archive"
                      ? `Archive ${plan.kind} instead?`
                      : `This ${plan.kind} cannot be deleted`}
                </h2>
              </div>
            </div>
            <div className="delete-record-name">
              <strong>{plan.name}</strong>
              <span className="delete-record-kind">{plan.kind}</span>
            </div>
            <p id={descriptionId} className="delete-record-message">
              {plan.message}
            </p>
            {plan.warnings.length > 0 && (
              <ul className="delete-record-warnings">
                {plan.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}
            {plan.associations.length > 0 ? (
              <section
                className="delete-record-impact"
                aria-label="Impact on related records"
              >
                <h3>Related records</h3>
                <ul>
                  {plan.associations.map((association) => (
                    <li key={association.label}>
                      <span>
                        <strong>{association.label}</strong>
                        <small>{association.effect}</small>
                      </span>
                      <b>{association.count}</b>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p className="delete-record-unlinked">
                No linked records will be affected.
              </p>
            )}
            {plan.mode !== "blocked" && plan.associations.length > 0 && (
              <label className="delete-record-acknowledgement">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  disabled={Boolean(busy)}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />
                <span>
                  I have reviewed the linked records and agree to the changes
                  listed above.
                </span>
              </label>
            )}
            {error && (
              <div className="delete-record-error" role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void preview()}
                >
                  <RefreshCw size={14} /> Review updated links
                </button>
              </div>
            )}
            <div className="confirmation-modal-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={Boolean(busy)}
                onClick={close}
              >
                {plan.mode === "blocked" ? "Close" : "Keep record"}
              </button>
              {plan.mode === "blocked" && resource === "trips" && (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      close();
                      router.push(`/dashboard/tours/${encodeURIComponent(id)}`);
                    }}
                  >
                    View trip &amp; bookings
                  </button>
                  {!plan.warnings.some(
                    (warning) =>
                      warning.includes("in progress") ||
                      warning.includes("active tour hold"),
                  ) && (
                    <Button
                      variant="primary"
                      disabled={Boolean(busy)}
                      loading={busy === "cancel"}
                      loadingLabel="Cancelling trip…"
                      onClick={() => void cancelScheduledTripAndRefresh()}
                    >
                      Cancel scheduled trip
                    </Button>
                  )}
                </>
              )}
              {plan.mode !== "blocked" && (
                <Button
                  variant="destructive"
                  disabled={
                    Boolean(busy) ||
                    Boolean(plan.associations.length && !acknowledged)
                  }
                  loading={Boolean(busy)}
                  loadingLabel={
                    busy === "preview"
                      ? "Checking links…"
                      : `${action === "Archive" ? "Archiving" : "Deleting"}…`
                  }
                  onClick={() => void remove()}
                >
                  {plan.mode === "archive" ? (
                    <Archive size={16} aria-hidden="true" />
                  ) : (
                    <Trash2 size={16} aria-hidden="true" />
                  )}
                  {action} {plan.kind}
                </Button>
              )}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
