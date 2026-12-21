"use client";

import { useState } from "react";
import { LoaderCircle, RotateCcw } from "lucide-react";
import "../styles/restore-button.css";

export function RestoreRecordButton({
  deletedAt,
  purgeAt,
  showMeta = false,
  onRestore,
}: {
  deletedAt?: string | null;
  purgeAt?: string | null;
  showMeta?: boolean;
  onRestore: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="table-restore-control">
      {showMeta && deletedAt && (
        <small>Deleted {new Date(deletedAt).toLocaleDateString()}</small>
      )}
      {showMeta && purgeAt && (
        <small>Auto deleted {new Date(purgeAt).toLocaleDateString()}</small>
      )}
      <button
        type="button"
        className="table-restore-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await onRestore();
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Unable to restore record",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? (
          <LoaderCircle size={13} className="spin" aria-hidden="true" />
        ) : (
          <RotateCcw size={13} aria-hidden="true" />
        )}
        <span>{busy ? "Restoring…" : "Restore"}</span>
      </button>
      {error && (
        <small className="table-restore-error" role="alert">
          {error}
        </small>
      )}
    </span>
  );
}
