"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useTranslations } from "../../i18n/LocaleProvider";
import { FleetRouteForm } from "./FleetRouteForm";
import { FleetBusForm } from "./FleetBusForm";
import { FleetDriverForm } from "./FleetDriverForm";
import "../../styles/fleet-hub.css";

export type QuickCreateFleetKind = "route" | "bus" | "driver";

/**
 * Opens Route, Bus, or Driver creation inside an in-page modal popup so dropdown
 * "+ Add new ..." actions never redirect away from the active form.
 */
export function QuickCreateFleetModal({
  kind,
  onClose,
  onRouteCreated,
  onBusCreated,
  onDriverCreated,
}: {
  kind: QuickCreateFleetKind;
  onClose: () => void;
  onRouteCreated?: (route: {
    id: string;
    name: string;
    source: string;
    destination?: string | null;
    code: string;
  }) => void;
  onBusCreated?: (bus: {
    id: string;
    busNumber: string;
    registrationNumber?: string | null;
  }) => void;
  onDriverCreated?: (driver: {
    id: string;
    firstName: string;
    lastName: string;
  }) => void;
}) {
  const t = useTranslations();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const title =
    kind === "route"
      ? t("New route")
      : kind === "bus"
        ? t("New bus")
        : t("New driver");

  const subtitle =
    kind === "route" ? t("From where to where") : t("Fill in details");

  return (
    <div
      className="modal-backdrop quick-create-fleet-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card quick-create-fleet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-create-fleet-title"
      >
        <div className="quick-create-fleet-head">
          <div>
            <h2 id="quick-create-fleet-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label={t("Close")}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="quick-create-fleet-body">
          {kind === "route" && (
            <FleetRouteForm
              onCancel={onClose}
              onCreated={(created) => {
                onRouteCreated?.(created);
                onClose();
              }}
            />
          )}
          {kind === "bus" && (
            <FleetBusForm
              onCancel={onClose}
              onCreated={(created) => {
                onBusCreated?.(created);
                onClose();
              }}
            />
          )}
          {kind === "driver" && (
            <FleetDriverForm
              onCancel={onClose}
              onCreated={(created) => {
                onDriverCreated?.(created);
                onClose();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
