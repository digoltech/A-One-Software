"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, MapPin, Plus, Trash2 } from "lucide-react";
import {
  createRoute,
  createStop,
  getRoute,
  getRoutes,
  updateRoute,
  updateStop,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { generateRouteCode } from "./route-code";
import { packRouteMeta, parseRouteMeta } from "./route-formatters";
import "../../styles/routes-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { LocationInput } from "../../ui/LocationInput";
import { RequiredMark } from "../../ui/RequiredMark";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";

type StopDraft = {
  id?: string;
  city: string;
  location: string;
};

function parseStopRow(stop: {
  id: string;
  name: string;
  city?: string | null;
  address?: string | null;
}): StopDraft {
  const city = stop.city?.trim() || stop.name.split("—")[0]?.trim() || "";
  const fallbackLocation = stop.name.includes("—")
    ? stop.name.split("—").slice(1).join("—").trim()
    : "";
  return {
    id: stop.id,
    city,
    location: stop.address?.trim() || fallbackLocation,
  };
}

export function FleetRouteForm({
  routeId,
  returnTo,
  onCreated,
  onCancel,
}: {
  routeId?: string;
  returnTo?: string;
  onCreated?: (route: {
    id: string;
    name: string;
    source: string;
    destination?: string | null;
    code: string;
  }) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const savedRef = useRef(false);
  const t = useTranslations();
  const { user } = useAuth();
  const initialDraft =
    !routeId && !onCancel && draftId
      ? getEntityDraft<{
          source?: string;
          destination?: string;
          distanceKm?: string;
          durationHours?: string;
          stops?: StopDraft[];
          boardingPoint?: string;
        }>("routes", draftId)?.data
      : undefined;

  const [source, setSource] = useState(initialDraft?.source ?? "");
  const [destination, setDestination] = useState(
    initialDraft?.destination ?? "",
  );
  const [distanceKm, setDistanceKm] = useState(initialDraft?.distanceKm ?? "");
  const [durationHours, setDurationHours] = useState(
    initialDraft?.durationHours ?? "",
  );
  const [stops, setStops] = useState<StopDraft[]>(
    Array.isArray(initialDraft?.stops) ? initialDraft.stops : [],
  );
  const [boardingPoint, setBoardingPoint] = useState(
    initialDraft?.boardingPoint ?? "",
  );
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [existingCodes, setExistingCodes] = useState<string[]>([]);
  const [existingStops, setExistingStops] = useState<StopDraft[]>([]);
  const [existingBranchId, setExistingBranchId] = useState("");
  const [existingNotes, setExistingNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  useAutoSaveEntityDraft({
    resource: "routes",
    draftId,
    enabled: !routeId && !onCancel,
    savedRef,
    getDraft: () => {
      if (
        !source.trim() &&
        !destination.trim() &&
        !distanceKm.trim() &&
        !durationHours.trim() &&
        !boardingPoint.trim() &&
        stops.length === 0
      ) {
        return null;
      }
      const routeTitle =
        source.trim() && destination.trim()
          ? `${source.trim()} → ${destination.trim()}`
          : source.trim() || destination.trim() || "Untitled route";
      return {
        title: routeTitle,
        subtitle: distanceKm.trim() ? `${distanceKm.trim()} km` : undefined,
        data: {
          source,
          destination,
          distanceKm,
          durationHours,
          stops,
          boardingPoint,
        },
      };
    },
  });

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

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
        const parsedStops = route.stops.map(parseStopRow);
        setExistingStops(parsedStops);
        setStops(parsedStops);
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

    const validStops = stops
      .map((item) => ({
        id: item.id,
        city: item.city.trim(),
        location: item.location.trim(),
      }))
      .filter((item) => Boolean(item.city));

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
        const keptIds = new Set(
          validStops.map((item) => item.id).filter(Boolean) as string[],
        );
        for (const prev of existingStops) {
          if (prev.id && !keptIds.has(prev.id)) {
            await updateStop(prev.id, { status: "INACTIVE" });
          }
        }
        for (const stop of validStops) {
          const stopName = stop.location
            ? `${stop.city} — ${stop.location}`
            : stop.city;
          if (stop.id) {
            const prev = existingStops.find((item) => item.id === stop.id);
            if (
              !prev ||
              prev.city !== stop.city ||
              prev.location !== stop.location
            ) {
              await updateStop(stop.id, {
                name: stopName,
                city: stop.city,
                address: stop.location || null,
              });
            }
          } else {
            await createStop(routeId, {
              name: stopName,
              city: stop.city,
              address: stop.location || undefined,
              category: "STOP",
            });
          }
        }
        if (onCreated) {
          onCreated(updated);
          return;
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
          stops: validStops.map((stop) => ({
            name: stop.location ? `${stop.city} — ${stop.location}` : stop.city,
            city: stop.city,
            address: stop.location || undefined,
            category: "STOP",
          })),
        });
        savedRef.current = true;
        deleteEntityDraft("routes", draftId);
        if (onCreated) {
          onCreated(created);
          return;
        }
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
      {!onCancel && (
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
      )}

      <form onSubmit={submit} className="routes-editor-card">
        {error && (
          <div
            ref={errorRef}
            className="state-message state-error"
            role="alert"
          >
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
              <LocationInput
                kind="city"
                value={source}
                onValueChange={setSource}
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
              <LocationInput
                kind="city"
                value={destination}
                onValueChange={setDestination}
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

          <div className="routes-editor-field is-full">
            <div className="routes-stops-header">
              <span className="routes-field-caption">
                {t("Stops in between")} ({t("optional")})
              </span>
              <button
                type="button"
                className="routes-add-stop-btn"
                onClick={() =>
                  setStops((prev) => [...prev, { city: "", location: "" }])
                }
              >
                <Plus size={15} aria-hidden="true" />
                <span>{t("Add stop")}</span>
              </button>
            </div>
            {stops.length > 0 && (
              <div className="routes-stops-list">
                {stops.map((stop, index) => (
                  <div
                    className="routes-stop-row"
                    key={stop.id ?? `new-${index}`}
                  >
                    <div className="routes-input-shell">
                      <MapPin size={16} aria-hidden="true" />
                      <LocationInput
                        kind="city"
                        value={stop.city}
                        onValueChange={(nextCity) => {
                          setStops((prev) =>
                            prev.map((item, idx) =>
                              idx === index
                                ? { ...item, city: nextCity }
                                : item,
                            ),
                          );
                        }}
                        placeholder={t("Type city (e.g. Vadodara)")}
                        aria-label={`${t("Stop")} ${index + 1} ${t("city")}`}
                      />
                    </div>
                    <div className="routes-input-shell">
                      <MapPin size={16} aria-hidden="true" />
                      <input
                        type="text"
                        value={stop.location}
                        onChange={(event) => {
                          const nextLocation = event.target.value;
                          setStops((prev) =>
                            prev.map((item, idx) =>
                              idx === index
                                ? { ...item, location: nextLocation }
                                : item,
                            ),
                          );
                        }}
                        placeholder={t(
                          "Proper location (e.g. Central Bus Stand)",
                        )}
                        aria-label={`${t("Stop")} ${index + 1} ${t("location")}`}
                      />
                    </div>
                    <button
                      type="button"
                      className="routes-remove-stop-btn"
                      onClick={() =>
                        setStops((prev) =>
                          prev.filter((_, idx) => idx !== index),
                        )
                      }
                      aria-label={t("Remove stop")}
                      title={t("Remove stop")}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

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
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="routes-cancel-pill"
            >
              {t("Cancel")}
            </button>
          ) : (
            <Link href={backHref} className="routes-cancel-pill">
              {t("Cancel")}
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}
