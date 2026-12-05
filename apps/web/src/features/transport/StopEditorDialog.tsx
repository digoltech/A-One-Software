"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "../../ui/Button";
import { LocationInput } from "../../ui/LocationInput";
import type { Stop } from "../auth/services/api-client";
import "../../styles/route-stops.css";
import { CustomSelect } from "../../ui/CustomSelect";

export type StopDraft = {
  name: string;
  city: string;
  category: "STOP" | "HOTEL" | "REST_STOP";
  estimatedMinutesToDestination: number | null;
  estimatedMinutesFromOrigin?: number | null;
  status?: string;
};

export function StopEditorDialog({
  onClose,
  onSave,
  initialStop,
}: {
  onClose: () => void;
  onSave: (stop: StopDraft) => Promise<void> | void;
  initialStop?: Stop;
}) {
  const [name, setName] = useState(initialStop?.name ?? "");
  const [city, setCity] = useState(initialStop?.city ?? "");
  const [category, setCategory] = useState<"STOP" | "HOTEL" | "REST_STOP">(
    initialStop?.category ?? "STOP",
  );
  const [minutes, setMinutes] = useState(
    initialStop?.estimatedMinutesToDestination == null
      ? ""
      : String(initialStop.estimatedMinutesToDestination),
  );
  const [minutesFromOrigin, setMinutesFromOrigin] = useState(
    initialStop?.estimatedMinutesFromOrigin == null
      ? ""
      : String(initialStop.estimatedMinutesFromOrigin),
  );
  const [status, setStatus] = useState(initialStop?.status ?? "ACTIVE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!city.trim() || !name.trim()) {
      setError("Choose a city and enter a stop name.");
      return;
    }
    if (
      [minutes, minutesFromOrigin].some(
        (value) =>
          value !== "" &&
          (!Number.isInteger(Number(value)) || Number(value) < 0),
      )
    ) {
      setError("Enter a whole number of minutes, or leave the field empty.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        city: city.trim(),
        category,
        estimatedMinutesFromOrigin:
          minutesFromOrigin === "" ? null : Number(minutesFromOrigin),
        estimatedMinutesToDestination: minutes === "" ? null : Number(minutes),
        ...(initialStop
          ? {
              status,
            }
          : {}),
      });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to ${initialStop ? "update" : "add"} stop.`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="route-stop-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="route-stop-dialog route-stop-dialog-edit"
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-stop-title"
      >
        <header>
          <div>
            <span className="route-stop-eyebrow">Route stop</span>
            <h2 id="route-stop-title">
              {initialStop ? `Edit ${initialStop.name}` : "Add stop"}
            </h2>
            <p>
              {initialStop
                ? "Update the location, timings, and access for this stop."
                : "Choose where travellers can board, get off, or take a break."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            <X size={18} />
          </button>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          {error && (
            <p className="state-message state-error" role="alert">
              {error}
            </p>
          )}
          <div className="route-stop-form-section">Location</div>
          <label>
            <span>
              City <b aria-hidden="true">*</b>
            </span>
            <LocationInput
              autoFocus
              required
              kind="city"
              maxLength={160}
              value={city}
              onValueChange={setCity}
              placeholder="Search city, state, or pincode"
            />
          </label>
          <label>
            <span>
              Stop name <b aria-hidden="true">*</b>
            </span>
            <input
              required
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Central bus stand"
            />
          </label>
          <div className="route-stop-form-section">Stop type</div>
          <label>
            <span>
              Category <b aria-hidden="true">*</b>
            </span>
            <CustomSelect
              required
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as typeof category)
              }
            >
              <option value="STOP">Route stop</option>
              <option value="REST_STOP">Rest stop</option>
              <option value="HOTEL">Hotel</option>
            </CustomSelect>
          </label>
          {initialStop && (
            <label>
              <span>Status</span>
              <CustomSelect
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </CustomSelect>
            </label>
          )}
          <div className="route-stop-form-section">Timing</div>
          <label>
            <span>From origin (min)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={minutesFromOrigin}
              onChange={(event) => setMinutesFromOrigin(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label>
            <span>To destination (min)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <footer>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={busy}
              disabled={!city.trim() || !name.trim()}
            >
              {initialStop ? "Save changes" : "Add stop"}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}
