"use client";

import type { ReactNode } from "react";
import { Calendar, Clock, Compass, Tag, Users } from "lucide-react";
import { ENGLISH_TOUR_RULES } from "@traos/shared/ticket";
import type { Trip } from "../auth/services/api-client";

export function PublicBrochureCard({
  trip,
  locale = "en-IN",
  actions,
}: {
  trip: Trip;
  locale?: string;
  actions?: ReactNode;
}) {
  const tripCode = trip.tripCode;
  const isTour = true;
  const title = trip.route?.name || "Tour Package";
  const source = trip.route?.source || "Origin";
  const destination = trip.route?.destination || "Destination";

  return (
    <article className="public-share-card">
      {/* Header Banner */}
      <div className="public-card-header">
        <div className="public-card-header-left">
          <img
            src="/aone-logo.png"
            alt="A-One Tourism"
            style={{
              height: 36,
              width: "auto",
              objectFit: "contain",
              background: "#ffffff",
              padding: "4px 10px",
              borderRadius: 8,
              marginBottom: 8,
              alignSelf: "flex-start",
            }}
          />
          <span className="public-card-subtitle">
            {isTour ? "Official Tour Package" : "Scheduled Trip Service"}
          </span>
          <h1 className="public-card-title">{title}</h1>
          <span className="public-card-subtitle">Trip Code: {tripCode}</span>
        </div>
        <div className="public-card-header-right">
          <span className="public-status-badge">
            <Tag size={14} /> ₹{Number(trip.fare || 0).toLocaleString("en-IN")}
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 400,
                opacity: 0.85,
              }}
            >
              {" "}
              / seat
            </span>
          </span>
        </div>
      </div>

      {/* Journey Stations */}
      <div className="public-journey-bar">
        <div className="public-journey-station">
          <span className="label">Origin</span>
          <span className="city">{source}</span>
          <span className="sub">
            {new Date(trip.travelDate).toLocaleDateString(locale, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>

        <div className="public-journey-arrow">
          <span>➔</span>
          {trip.departureTime && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                marginTop: 4,
              }}
            >
              <Clock size={12} />
              {new Date(trip.departureTime).toLocaleTimeString(locale, {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              })}
            </span>
          )}
        </div>

        <div className="public-journey-station" style={{ textAlign: "right" }}>
          <span className="label">Destination</span>
          <span className="city">{destination}</span>
          <span className="sub">
            {trip.returnDate
              ? `Return: ${new Date(trip.returnDate).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}`
              : trip.durationDays
                ? `${trip.durationDays} Days Duration`
                : "Scheduled Service"}
          </span>
        </div>
      </div>

      {/* Overview Highlights */}
      <div className="public-tour-highlights">
        <div className="public-highlight-box">
          <Calendar size={18} className="public-highlight-icon" />
          <div>
            <div className="label">Travel Dates</div>
            <div className="value">
              {new Date(trip.travelDate).toLocaleDateString(locale, {
                month: "short",
                day: "numeric",
              })}
              {trip.returnDate
                ? ` – ${new Date(trip.returnDate).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}`
                : ""}
            </div>
          </div>
        </div>

        <div className="public-highlight-box">
          <Compass size={18} className="public-highlight-icon" />
          <div>
            <div className="label">Trip Type</div>
            <div className="value">
              {isTour ? "Guided Tour Package" : "Intercity Express"}
            </div>
          </div>
        </div>

        <div className="public-highlight-box">
          <Users size={18} className="public-highlight-icon" />
          <div>
            <div className="label">Coach / Capacity</div>
            <div className="value">
              {trip.bus?.busType?.replaceAll("_", " ") ||
                (trip.capacity ? `${trip.capacity} Seats` : "Available")}
            </div>
          </div>
        </div>
      </div>

      {/* Itinerary Timeline */}
      {trip.itinerary && trip.itinerary.length > 0 && (
        <section className="public-section">
          <h2 className="public-section-title">
            <Compass size={18} /> Tour Itinerary ({trip.itinerary.length} Stops)
          </h2>
          <div className="public-itinerary-timeline">
            {trip.itinerary.map((stop, index) => (
              <div key={stop.id || index} className="public-itinerary-item">
                <div className="public-itinerary-badge">
                  Day {stop.dayNumber || index + 1}
                </div>
                <div className="public-itinerary-content">
                  <div className="public-itinerary-title">
                    {stop.title || stop.place || "Scheduled Stop"}
                  </div>
                  {stop.place && (
                    <div className="public-itinerary-place">{stop.place}</div>
                  )}
                  {(stop.arrivalTime || stop.departureTime) && (
                    <div className="public-itinerary-times">
                      {stop.arrivalTime && (
                        <span>
                          Arrive:{" "}
                          {new Date(stop.arrivalTime).toLocaleTimeString(
                            locale,
                            { hour: "numeric", minute: "2-digit" },
                          )}
                        </span>
                      )}
                      {stop.departureTime && (
                        <span>
                          Depart:{" "}
                          {new Date(stop.departureTime).toLocaleTimeString(
                            locale,
                            { hour: "numeric", minute: "2-digit" },
                          )}
                        </span>
                      )}
                    </div>
                  )}
                  {stop.overnight && (
                    <div className="public-itinerary-overnight">
                      Overnight stay: {stop.overnight}
                    </div>
                  )}
                  {stop.notes && (
                    <p className="public-itinerary-notes">{stop.notes}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pricing Options */}
      {trip.prices && trip.prices.length > 0 && (
        <section className="public-section">
          <h2 className="public-section-title">
            <Tag size={18} /> Pricing &amp; Package Options
          </h2>
          <div className="public-prices-grid">
            {trip.prices.map((p, idx) => (
              <div key={p.id || idx} className="public-price-card">
                <div className="public-price-card-label">{p.label}</div>
                <div className="public-price-card-amount">
                  ₹{Number(p.amount).toLocaleString("en-IN")}
                </div>
                {p.basis && (
                  <div className="public-price-card-basis">{p.basis}</div>
                )}
                {p.details && (
                  <div className="public-price-card-details">{p.details}</div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Coach & Amenities */}
      {trip.bus && (
        <section className="public-section">
          <h2 className="public-section-title">Coach Specifications</h2>
          <div className="public-details-grid">
            <div className="public-detail-item">
              <span className="label">Bus Model</span>
              <span className="value">
                {[trip.bus.make, trip.bus.model].filter(Boolean).join(" ") ||
                  "Deluxe Coach"}
              </span>
            </div>
            <div className="public-detail-item">
              <span className="label">Category</span>
              <span className="value">
                {trip.bus.busType?.replaceAll("_", " ") || "Standard"}
              </span>
            </div>
            <div className="public-detail-item">
              <span className="label">Climate Comfort</span>
              <span className="value">
                {trip.bus.climate === "AC" ? "Air Conditioned (AC)" : "Non-AC"}
              </span>
            </div>
            <div className="public-detail-item">
              <span className="label">Total Seats</span>
              <span className="value">
                {trip.bus.totalSeats || trip.capacity || "—"} Seats
              </span>
            </div>
          </div>
        </section>
      )}

      {actions}

      <section
        className="public-section brochure-rules-preview"
        aria-label="Tour rules"
        style={{ display: "grid", gap: 16, marginTop: 18 }}
      >
        <img
          src="/rules-gujarati.jpg"
          alt="નિયમો"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: 10,
            border: "1px solid #e5e7eb",
          }}
        />
        <div
          style={{
            border: "2px solid #111827",
            borderRadius: 10,
            padding: "18px 22px",
            background: "#ffffff",
            color: "#111827",
          }}
        >
          <h2
            style={{
              textAlign: "center",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.4px",
              margin: "0 0 12px",
              paddingBottom: 8,
              borderBottom: "1.5px solid #111827",
            }}
          >
            -::: RULES :::-
          </h2>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12,
              lineHeight: 1.48,
            }}
            role="presentation"
          >
            <tbody>
              {ENGLISH_TOUR_RULES.map((rule, idx) => {
                const bold = idx === 24 || idx === 25;
                return (
                  <tr key={idx}>
                    <td
                      style={{
                        width: 28,
                        textAlign: "right",
                        padding: "0 8px 6px 0",
                        verticalAlign: "top",
                        whiteSpace: "nowrap",
                        fontWeight: bold ? 700 : 600,
                      }}
                    >
                      {idx + 1}.
                    </td>
                    <td
                      style={{
                        verticalAlign: "top",
                        padding: "0 0 6px",
                        fontWeight: bold ? 700 : 400,
                      }}
                    >
                      {rule}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
