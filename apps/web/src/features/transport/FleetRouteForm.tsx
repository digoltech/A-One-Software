"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, MapPin } from "lucide-react";
import {
  createRoute,
  createStop,
  getRoute,
  getRoutes,
  updateRoute,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { generateRouteCode } from "./route-code";
import { packRouteMeta, parseRouteMeta } from "./route-formatters";
import "../../styles/routes-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { RequiredMark } from "../../ui/RequiredMark";

export function FleetRouteForm({
  routeId,
  returnTo,
}: {
  routeId?: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();

  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [distanceKm, setDistanceKm] = useState("");
  const [durationHours, setDurationHours] = useState("");
  const [stopsInput, setStopsInput] = useState("");
  const [boardingPoint, setBoardingPoint] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [existingCodes, setExistingCodes] = useState<string[]>([]);
  const [existingStopNames, setExistingStopNames] = useState<string[]>([]);
  const [existingBranchId, setExistingBranchId] = useState("");
  const [existingNotes, setExistingNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getRoutes({ limit: "100", visibility: "all" })
      .then((res) => {
        if (active) setExistingCodes(res.data.map((r) => r.code));
      })
      .catch(() => {
        // Non-fatal.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!routeId) return;
    let active = true;
    void getRoute(routeId)
      .then((route) => {
        if (!active) return;
        setSource(route.source);
        setDestination(route.destination);
        const meta = parseRouteMeta(route.description);
        setDistanceKm(meta.distanceKm);
        setDurationHours(meta.durationHours);
        setBoardingPoint(meta.boardingPoint);
        setExistingBranchId(meta.branchId);
        setExistingNotes(meta.notes);
        const stopNames = route.stops.map((s) => s.name);
        setExistingStopNames(stopNames);
        setStopsInput(stopNames.join(", "));
        setStatus(route.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load route",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [routeId]);

  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "";
  const backHref =
    safeReturnTo ||
    (routeId
      ? `/dashboard/routes/${encodeURIComponent(routeId)}`
      : "/dashboard/routes");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const from = source.trim();
    const to = destination.trim();
    if (!from || !to) {
      setError(t("Enter both starting city and destination."));
      return;
    }

    const parsedStops = stopsInput
      .split(/[,\n]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    const packedDescription = packRouteMeta({
      distanceKm: distanceKm.trim(),
      durationHours: durationHours.trim(),
      boardingPoint: boardingPoint.trim(),
      branchId: existingBranchId || user?.branchId || "",
      notes: existingNotes,
    });

    setBusy(true);
    setError("");
    try {
      if (routeId) {
        const updated = await updateRoute(routeId, {
          name: `${from} → ${to}`,
          source: from,
          destination: to,
          description: packedDescription || null,
          status,
        });
        const existingLower = new Set(
          existingStopNames.map((item) => item.toLowerCase()),
        );
        for (const stopName of parsedStops) {
          if (!existingLower.has(stopName.toLowerCase())) {
            await createStop(routeId, {
              name: stopName,
              city: stopName,
              category: "STOP",
            });
          }
        }
        router.push(`/dashboard/routes/${encodeURIComponent(updated.id)}`);
      } else {
        const generatedCode =
          generateRouteCode(from, to, false, existingCodes) ||
          `${from.slice(0, 3).toUpperCase()}-${to.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-3)}`;

        const created = await createRoute({
          name: `${from} → ${to}`,
          code: generatedCode,
          source: from,
          destination: to,
          description: packedDescription || undefined,
          stops: parsedStops.map((stopName) => ({
            name: stopName,
            city: stopName,
            category: "STOP",
          })),
        });
        if (safeReturnTo) {
          try {
            sessionStorage.setItem(
              "aone_trip_wizard_created_route",
              created.id,
            );
          } catch {
            // Ignore storage errors
          }
          router.push(safeReturnTo);
        } else {
          router.push(`/dashboard/routes/${encodeURIComponent(created.id)}`);
        }
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save route");
      setBusy(false);
    }
  }

  return (
    <div className="routes-editor-shell">
      <div className="routes-header-row">
        <div className="routes-title-wrap">
          <Link
            href={backHref}
            className="routes-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="routes-title-group">
            <h1>{routeId ? t("Edit route") : t("New route")}</h1>
            <p className="routes-subtitle">{t("From where to where")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="routes-editor-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="routes-editor-grid">
          <label className="routes-editor-field">
            <span className="routes-field-caption">
              {t("From")}
              <RequiredMark required />
            </span>
            <div className="routes-input-shell">
              <MapPin size={16} aria-hidden="true" />
              <input
                type="text"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                required
                placeholder="Anand"
              />
            </div>
          </label>

          <label className="routes-editor-field">
            <span className="routes-field-caption">
              {t("To")}
              <RequiredMark required />
            </span>
            <div className="routes-input-shell">
              <MapPin size={16} aria-hidden="true" />
              <input
                type="text"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                required
                placeholder="Goa"
              />
            </div>
          </label>

          <label className="routes-editor-field">
            <span className="routes-field-caption">
              {t("Distance (km)")} ({t("optional")})
            </span>
            <div className="routes-input-shell">
              <input
                type="number"
                min={0}
                step="1"
                value={distanceKm}
                onChange={(event) => setDistanceKm(event.target.value)}
                placeholder="860"
              />
            </div>
          </label>

          <label className="routes-editor-field">
            <span className="routes-field-caption">
              {t("Duration (hours)")} ({t("optional")})
            </span>
            <div className="routes-input-shell">
              <input
                type="number"
                min={0}
                step="0.5"
                value={durationHours}
                onChange={(event) => setDurationHours(event.target.value)}
                placeholder="16"
              />
            </div>
          </label>

          <label className="routes-editor-field is-full">
            <span className="routes-field-caption">
              {t("Stops in between")} ({t("optional")})
            </span>
            <textarea
              className="routes-editor-textarea"
              value={stopsInput}
              onChange={(event) => setStopsInput(event.target.value)}
              placeholder="Vadodara, Surat, Vapi"
            />
          </label>

          <label className="routes-editor-field is-full">
            <span className="routes-field-caption">
              {t("Boarding point")} ({t("optional")})
            </span>
            <textarea
              className="routes-editor-textarea"
              value={boardingPoint}
              onChange={(event) => setBoardingPoint(event.target.value)}
              placeholder="Anand Chokdi · 06:00"
            />
          </label>

          {routeId && (
            <label className="routes-editor-field is-full">
              <span className="routes-field-caption">{t("Status")}</span>
              <CustomSelect
                className="routes-editor-select"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "ACTIVE" | "INACTIVE")
                }
              >
                <option value="ACTIVE">{t("Active")}</option>
                <option value="INACTIVE">{t("Inactive")}</option>
              </CustomSelect>
            </label>
          )}
        </div>

        <div className="routes-editor-actions">
          <button type="submit" className="routes-primary-pill" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save route")}</span>
          </button>
          <Link href={backHref} className="routes-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
