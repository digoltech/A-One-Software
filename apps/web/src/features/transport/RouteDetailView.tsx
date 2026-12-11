"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, Pencil } from "lucide-react";
import {
  getRoute,
  getRouteStops,
  type Route,
  type Stop,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { Translate } from "../../i18n/Translate";
import { parseRouteMeta } from "./route-formatters";
import "../../styles/route-detail.css";

export function RouteDetailView({ id }: { id: string }) {
  const { user } = useAuth();
  const [route, setRoute] = useState<Route | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.allSettled([getRoute(id), getRouteStops(id)]).then(
      ([routeRes, stopsRes]) => {
        if (!active) return;
        if (routeRes.status === "fulfilled") {
          setRoute(routeRes.value);
        } else {
          setError(
            routeRes.reason instanceof Error
              ? routeRes.reason.message
              : "Unable to load route details",
          );
        }
        if (stopsRes.status === "fulfilled") {
          const list = Array.isArray(stopsRes.value)
            ? stopsRes.value
            : ((stopsRes.value as { data?: Stop[] })?.data ?? []);
          setStops(list);
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [id]);

  const canEdit =
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("route:update") ||
    user?.permissions.includes("fleet:write");

  const meta = parseRouteMeta(route?.description);
  const distanceValue =
    route?.distanceKm != null
      ? `${route.distanceKm} km`
      : meta.distanceKm
        ? `${meta.distanceKm} km`
        : "—";
  const durationValue = meta.durationHours ? `${meta.durationHours} hrs` : "—";
  const stopCount = stops.length || route?._count?.stops || 0;

  return (
    <section className="route-detail-page" aria-labelledby="route-detail-title">
      <header className="route-detail-header">
        <div className="route-detail-title-wrap">
          <Link
            href="/dashboard/routes"
            className="route-detail-back"
            aria-label="Back to routes"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div className="route-detail-title-copy">
            <div className="route-detail-title-row">
              <h1 id="route-detail-title">
                {route
                  ? route.name || `${route.source} → ${route.destination}`
                  : loading
                    ? "Loading route…"
                    : "Route profile"}
              </h1>
              {route && (
                <span
                  className={`route-detail-status ${
                    route.status === "ACTIVE" ? "is-active" : "is-inactive"
                  }`}
                >
                  {route.status}
                </span>
              )}
            </div>
            <p>
              {route
                ? [route.code, `${route.source} → ${route.destination}`]
                    .filter(Boolean)
                    .join(" · ")
                : "Route overview and scheduled stops"}
            </p>
          </div>
        </div>

        {canEdit && (
          <Link
            href={`/dashboard/routes/${id}/edit`}
            className="route-detail-edit-btn"
          >
            <Pencil size={14} aria-hidden="true" />
            <span>
              <Translate text="Edit" />
            </span>
          </Link>
        )}
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      {route && (
        <>
          <div className="route-detail-stats">
            <div className="route-detail-stat-card">
              <span>Source</span>
              <strong>{route.source || "—"}</strong>
            </div>
            <div className="route-detail-stat-card">
              <span>Destination</span>
              <strong>{route.destination || "—"}</strong>
            </div>
            <div className="route-detail-stat-card">
              <span>Stops</span>
              <strong>{stopCount}</strong>
            </div>
            <div className="route-detail-stat-card">
              <span>Distance</span>
              <strong>{distanceValue}</strong>
            </div>
          </div>

          <div className="route-detail-grid">
            <article className="route-detail-card">
              <div className="route-detail-card-head">
                <h2>Overview</h2>
              </div>
              <div className="route-detail-kv-list">
                <div className="route-detail-kv">
                  <span>Route name</span>
                  <strong>
                    {route.name || `${route.source} → ${route.destination}`}
                  </strong>
                </div>
                <div className="route-detail-kv">
                  <span>Code</span>
                  <strong>{route.code || "—"}</strong>
                </div>
                <div className="route-detail-kv">
                  <span>Source</span>
                  <strong>{route.source || "—"}</strong>
                </div>
                <div className="route-detail-kv">
                  <span>Destination</span>
                  <strong>{route.destination || "—"}</strong>
                </div>
                <div className="route-detail-kv">
                  <span>Distance</span>
                  <strong>{distanceValue}</strong>
                </div>
                <div className="route-detail-kv">
                  <span>Duration</span>
                  <strong>{durationValue}</strong>
                </div>
                <div className="route-detail-kv">
                  <span>Boarding point</span>
                  <strong>{meta.boardingPoint || "—"}</strong>
                </div>
                {meta.notes && (
                  <div className="route-detail-kv">
                    <span>Notes</span>
                    <strong>{meta.notes}</strong>
                  </div>
                )}
              </div>
            </article>

            <article className="route-detail-card">
              <div className="route-detail-card-head">
                <h2>Stops ({stops.length})</h2>
                {canEdit && (
                  <Link
                    href={`/dashboard/routes/${id}/edit`}
                    className="route-detail-link"
                  >
                    Manage stops
                  </Link>
                )}
              </div>
              {stops.length ? (
                <div className="route-detail-stops">
                  {stops
                    .slice()
                    .sort((a, b) => a.sequence - b.sequence)
                    .map((stop, index) => (
                      <div key={stop.id} className="route-detail-stop-item">
                        <span className="route-detail-stop-seq">
                          {stop.sequence ?? index + 1}
                        </span>
                        <span className="route-detail-stop-copy">
                          <strong>{stop.name}</strong>
                          <small>
                            {[stop.city, stop.address]
                              .filter(Boolean)
                              .join(" · ") || "Scheduled stop"}
                          </small>
                        </span>
                        <span
                          className="route-detail-stop-icon"
                          aria-hidden="true"
                        >
                          <MapPin size={14} />
                        </span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="route-detail-empty">
                  No stops added to this route yet.
                </p>
              )}
            </article>
          </div>
        </>
      )}
    </section>
  );
}
