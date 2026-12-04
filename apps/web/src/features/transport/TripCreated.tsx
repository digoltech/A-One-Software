"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Download, Eye } from "lucide-react";
import type { PreviewStop } from "./itinerary-preview";
import type { TripPrice } from "../auth/services/api-client";
import { createTripBrochurePdf } from "./TripBrochure";
import "../../styles/tour-package-wizard.css";

export type TripCreationResult = {
  type: "TOUR" | "TRANSPORT";
  tripId: string;
  tripCode: string;
  count: number;
  departure?: string;
  skipped: { date: string; reason: string }[];
  travelDate?: string;
  returnDate?: string;
  durationDays?: string;
  capacity?: string;
  stops?: PreviewStop[];
  prices?: TripPrice[];
};

export function TripCreated({
  result,
  source,
  destination,
  routeName,
  departure,
  agencyName = "Travel Agency",
  contact = "",
}: {
  result: TripCreationResult;
  source: string;
  destination: string;
  routeName: string;
  departure: string;
  agencyName?: string;
  contact?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");

  async function downloadBrochure() {
    if (brochureBusy) return;
    setBrochureBusy(true);
    setBrochureError("");
    try {
      const pdf = await createTripBrochurePdf({
        type: "TOUR",
        agencyName,
        contact,
        tripCode: result.tripCode,
        routeName,
        source,
        destination,
        travelDate: result.travelDate || departure,
        returnDate: result.returnDate,
        durationDays: result.durationDays,
        capacity: result.capacity,
        itinerary: result.stops,
        prices: result.prices,
      });
      pdf.save(`${result.tripCode}-brochure.pdf`);
    } catch (cause) {
      setBrochureError(
        cause instanceof Error
          ? cause.message
          : "Unable to prepare the brochure.",
      );
    } finally {
      setBrochureBusy(false);
    }
  }

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, []);

  return (
    <div className="twiz-page twiz-created-wrap">
      <div className="twiz-created-check" aria-hidden="true">
        <Check size={28} strokeWidth={2.5} />
      </div>

      <h1 id="trip-created-heading" ref={heading} tabIndex={-1}>
        {result.count === 1
          ? "Tour package created"
          : `${result.count} tour packages created`}
      </h1>

      <p className="twiz-created-meta">
        {result.tripCode} · {routeName}
        {result.count > 1 ? ` · ${result.count} dates created` : ""}
      </p>

      <div className="twiz-created-actions">
        <Link
          prefetch={false}
          href={`/dashboard/trips/${encodeURIComponent(result.tripId)}`}
          className="twiz-created-cta is-red"
        >
          <Eye size={17} aria-hidden="true" />
          <span>View package</span>
        </Link>

        {result.tripId && (
          <button
            type="button"
            className="twiz-created-cta is-blush"
            disabled={brochureBusy}
            onClick={() => void downloadBrochure()}
          >
            <Download size={17} aria-hidden="true" />
            <span>{brochureBusy ? "Preparing PDF…" : "Download PDF"}</span>
          </button>
        )}

        <Link
          prefetch={false}
          href="/dashboard/trips"
          className="twiz-created-cta is-white"
        >
          <ArrowLeft size={17} aria-hidden="true" />
          <span>Back to list</span>
        </Link>
      </div>

      {brochureError && (
        <div className="state-message state-error" role="alert">
          {brochureError}
        </div>
      )}

      {result.skipped.length > 0 && (
        <details className="twiz-card">
          <summary>
            {result.skipped.length}{" "}
            {result.skipped.length === 1
              ? "departure was skipped"
              : "departures were skipped"}
          </summary>
          <ul>
            {result.skipped.map((row, index) => (
              <li key={`${row.date}-${index}`}>
                {row.date} · {row.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
