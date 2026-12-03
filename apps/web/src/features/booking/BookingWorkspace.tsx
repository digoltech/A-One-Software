"use client";
import { localizeText } from "../../i18n/errors";
import {
  useFormatDecimal,
  useFormattingLocale,
} from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/booking.css";

import { cn } from "../../lib/utils";
import Link from "next/link";
import { FormError } from "../../ui/FormError";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { UpcomingTrips } from "../management/UpcomingTrips";
import {
  BookingRecord,
  BookingTrip,
  type Trip,
  getBookingByPnr,
  getTourAvailability,
} from "../auth/services/api-client";
import "../../styles/booking-flow.css";
import { TicketView } from "./TicketView";
import { TicketExportMenu } from "./TicketExportMenu";
import { TourBookingFlow } from "./TourBookingFlow";
import { BookingHistory } from "./BookingHistory";
import { TourCatalog } from "./TourCatalog";
import "../../styles/booking-entry.css";
import "../../styles/record-page.css";

export function BookingWorkspace({
  hideHistory = false,
  tourId,
  pnr,
  draftId,
}: {
  hideHistory?: boolean;
  tourId?: string;
  pnr?: string;
  draftId?: string;
}) {
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [tourTrip, setTourTrip] = useState<BookingTrip | null>(null);
  const [flowActive, setFlowActive] = useState(Boolean(tourId || draftId));
  const [initialFlowStep, setInitialFlowStep] = useState<0 | 1 | 2 | 3>(0);
  const selectedTourIdRef = useRef<string | null>(null);
  const [tourPrefillLoading, setTourPrefillLoading] = useState(Boolean(tourId));
  const [error, setError] = useState("");

  useEffect(() => {
    selectedTourIdRef.current = tourTrip?.id ?? null;
  }, [tourTrip]);

  useEffect(() => {
    if (!pnr) return;
    void getBookingByPnr(pnr)
      .then(setBooking)
      .catch((cause) =>
        setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load booking"),
        ),
      );
  }, [pnr]);

  useEffect(() => {
    if (!tourId) return;
    if (selectedTourIdRef.current === tourId) {
      setTourPrefillLoading(false);
      return;
    }

    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return;
        setTourPrefillLoading(true);
        setError("");
        return getTourAvailability(tourId);
      })
      .then((res) => {
        if (!active || !res) return;
        const { trip, availablePlaces } = res;
        setTourTrip({ ...trip, availableSeats: availablePlaces });
        setFlowActive(true);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load tour package"),
          );
        }
      })
      .finally(() => {
        if (active) setTourPrefillLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tourId]);

  if (flowActive || tourTrip)
    return (
      <TourBookingFlow
        key={tourTrip?.id ?? "no-package"}
        selected={tourTrip}
        initialStep={initialFlowStep}
        draftId={draftId}
        onBack={() => {
          setFlowActive(false);
          setTourTrip(null);
        }}
      />
    );

  if (booking)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Ticket details"
          description="Review the tour package, travellers and current booking status."
          action={<TicketExportMenu booking={booking} />}
        />
        <TicketView booking={booking} />
        <Link className="button button-secondary" href="/dashboard/bookings">
          Back to bookings
        </Link>
      </>
    );

  return (
    <>
      <PageHeader
        eyebrow="BOOKING DESK"
        title="New booking"
        description="Browse upcoming tour packages and book travellers."
      />
      <FormError message={error} />
      {tourPrefillLoading ? (
        <Card className="booking-flow step-form-panel">
          Loading selected tour package…
        </Card>
      ) : (
        <TourCatalog
          onBook={(trip) => {
            setTourTrip(trip);
            setInitialFlowStep(0);
            setFlowActive(true);
          }}
          onSelectStep={(flowStep) => {
            setInitialFlowStep(flowStep);
            setFlowActive(true);
          }}
        />
      )}
      {!hideHistory && <BookingHistory />}
    </>
  );
}

export function AgentBookingsDashboard({
  summary,
  summaryError,
  trips,
  tripsError,
}: {
  summary: {
    todayBookings: number;
    todaySales: number;
    upcomingTrips: number;
  } | null;
  summaryError?: string;
  trips: Trip[];
  tripsError?: string;
}) {
  const formatDecimal = useFormatDecimal();
  const formattingLocale = useFormattingLocale();
  return (
    <>
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Employee dashboard"
        description="Find a scheduled tour package and create a confirmed traveller booking."
      />
      {summaryError && (
        <div className={cn("state-message state-error")} role="alert">
          {summaryError}
        </div>
      )}
      <div className={cn("metric-grid metric-grid-three")}>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Bookings today"} />
          </p>
          <strong>
            {summary?.todayBookings.toLocaleString(formattingLocale) ?? "—"}
          </strong>
          <span>
            <Translate text={"Confirmed traveller bookings"} />
          </span>
        </Card>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Sales today"} />
          </p>
          <strong>
            {summary ? `₹${formatDecimal(summary.todaySales)}` : "—"}
          </strong>
          <span>
            <Translate text={"Confirmed booking value"} />
          </span>
        </Card>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Upcoming tour packages"} />
          </p>
          <strong>
            {summary?.upcomingTrips.toLocaleString(formattingLocale) ?? "—"}
          </strong>
          <span>
            <Translate text={"Scheduled tour packages ahead"} />
          </span>
        </Card>
      </div>
      <UpcomingTrips initialTrips={trips} initialError={tripsError} />
      <div className={cn("dashboard-grid")}>
        <Card className={cn("setup-card")}>
          <SectionHeader
            eyebrow={<Translate text={"Booking desk"} />}
            title={<Translate text={"Ready to book a tour package?"} />}
            description={
              <Translate
                text={
                  "Browse upcoming tour packages, reserve places while you enter traveller details, and print the ticket with its PNR."
                }
              />
            }
            action={
              <Link
                className={cn("button button-primary")}
                href="/dashboard/bookings/new"
              >
                <Translate text={"Start booking"} /> <ArrowRight size={16} />
              </Link>
            }
          />
        </Card>
      </div>
      <BookingHistory compact />
    </>
  );
}
