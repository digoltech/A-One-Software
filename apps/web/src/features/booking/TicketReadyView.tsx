"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Download, Eye, FileText, Printer } from "lucide-react";
import { WhatsAppIcon } from "../../ui/WhatsAppIcon";
import { createTicketDocument } from "@traos/shared/ticket";
import type { BookingRecord } from "../auth/services/api-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { QrCode } from "../../ui/QrCode";
import { Translate } from "../../i18n/Translate";
import { createTripBrochurePdf } from "../transport/TripBrochure";
import {
  formatBookingWhatsAppMessage,
  getWhatsAppShareUrl,
} from "../../utils/whatsapp";
import { downloadTicketPdf, printTicket } from "./ticket-export";

function formatConfirmedDateRange(booking: BookingRecord) {
  const trip = booking.trip;
  const startRaw = trip.departureTime ?? trip.travelDate;
  const startDate = new Date(startRaw);
  const tz = trip.departureTime ? "Asia/Kolkata" : "UTC";
  const endRaw = trip.returnDate ?? trip.arrivalTime;
  const durationDays = trip.durationDays ?? null;
  const endDate = endRaw
    ? new Date(endRaw)
    : durationDays && durationDays > 1
      ? new Date(startDate.getTime() + (durationDays - 1) * 86400000)
      : null;

  const year = new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    timeZone: tz,
  }).format(startDate);
  const sParts = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: tz,
  }).formatToParts(startDate);
  const sDay = sParts.find((p) => p.type === "day")?.value ?? "";
  const sMon = sParts.find((p) => p.type === "month")?.value ?? "";

  if (!endDate || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
    return `${sDay} ${sMon} ${year}`.trim();
  }
  const eParts = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: tz,
  }).formatToParts(endDate);
  const eDay = eParts.find((p) => p.type === "day")?.value ?? "";
  const eMon = eParts.find((p) => p.type === "month")?.value ?? "";
  if (sMon && sMon === eMon) {
    return sDay === eDay
      ? `${sDay} ${sMon} ${year}`
      : `${sDay}–${eDay} ${sMon} ${year}`;
  }
  return `${sDay} ${sMon} – ${eDay} ${eMon} ${year}`;
}

function shortCategory(label?: string | null) {
  if (!label) return "Standard";
  return (
    label
      .replace(/\s*\([^)]*\)\s*/g, "")
      .replace(/\s+years$/i, "")
      .trim() || label
  );
}

/**
 * Displays the confirmed booking ticket with QR code, passenger roster,
 * PDF/brochure exports, print, and WhatsApp sharing actions.
 */
export function TicketReadyView({
  booking,
  pickupPoint,
  fallbackCategoryLabels,
  onBack,
}: {
  booking: BookingRecord;
  pickupPoint?: string;
  fallbackCategoryLabels?: string[];
  onBack?: () => void;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const [busyAction, setBusyAction] = useState<
    "ticket" | "brochure" | "print" | null
  >(null);
  const [actionError, setActionError] = useState("");
  const qrValue =
    typeof window !== "undefined"
      ? `${window.location.origin}/pub-ticket/pub-${booking.pnr}?share=true`
      : `PNR:${booking.pnr}`;

  const totalNum = Number(booking.totalAmount ?? 0);
  const paymentsSum = (booking.payments ?? []).reduce(
    (sum, item) => sum + Number(item.amount ?? 0),
    0,
  );
  const paidNum =
    booking.paidAmount != null ? Number(booking.paidAmount) : paymentsSum;
  const dueNum =
    booking.dueAmount != null
      ? Number(booking.dueAmount)
      : Math.max(0, totalNum - paidNum);

  const paymentStatusText =
    dueNum <= 0 && totalNum > 0
      ? "Paid in full"
      : paidNum > 0
        ? "Advance paid"
        : "Pay later";

  const packageTitle =
    booking.trip.route?.name?.trim() ||
    `${booking.trip.route?.source ?? ""} → ${booking.trip.route?.destination ?? ""}`.trim() ||
    booking.trip.tripCode;
  const dateRangeText = formatConfirmedDateRange(booking);
  const primaryPhone = booking.passengers[0]?.phone || "—";
  const busNumber = booking.trip.bus?.busNumber || "Assigned before departure";
  const resolvedPickup =
    pickupPoint?.trim() || booking.trip.route?.source || "Main pickup point";

  const whatsappUrl = getWhatsAppShareUrl({
    phone: booking.passengers[0]?.phone,
    message: formatBookingWhatsAppMessage(booking),
  });

  async function handleDownloadTicket() {
    if (busyAction) return;
    setBusyAction("ticket");
    setActionError("");
    try {
      await downloadTicketPdf(
        createTicketDocument(booking),
        "standard",
        locale,
        t,
      );
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to download ticket",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadBrochure() {
    if (busyAction) return;
    setBusyAction("brochure");
    setActionError("");
    try {
      const pdf = await createTripBrochurePdf({
        type: "TOUR",
        agencyName: booking.agency?.name || "A-One Tourism",
        contact: booking.agency?.phone || undefined,
        agencyAddress: booking.agency?.address || undefined,
        tripCode: booking.trip.tripCode,
        routeName: packageTitle,
        source: booking.trip.route?.source || "",
        destination: booking.trip.route?.destination || "",
        travelDate: booking.trip.travelDate,
        returnDate: booking.trip.returnDate || undefined,
        durationDays: booking.trip.durationDays ?? undefined,
        capacity: booking.trip.capacity ?? undefined,
        prices: booking.trip.prices,
        itinerary: (booking.trip.itinerary ?? []).map((stop) => ({
          kind: stop.kind ?? undefined,
          title: stop.title ?? undefined,
          city: stop.city ?? undefined,
          place: stop.place ?? undefined,
          dayNumber: stop.dayNumber ?? undefined,
          visitDate: stop.visitDate ?? undefined,
          arrivalTime: stop.arrivalTime ?? undefined,
          departureTime: stop.departureTime ?? undefined,
          overnight: stop.overnight ?? undefined,
          notes: stop.notes ?? undefined,
        })),
      });
      pdf.save(`${booking.trip.tripCode || "tour-package"}-info.pdf`);
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to download tour package info",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePrint() {
    if (busyAction) return;
    setBusyAction("print");
    setActionError("");
    try {
      await printTicket(createTicketDocument(booking), "standard", locale, t);
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to print ticket",
      );
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section
      className="new-booking-page ticket-ready-page"
      aria-labelledby="ticket-ready-heading"
    >
      <header className="ticket-ready-header">
        <div className="new-booking-title-group">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="new-booking-back-btn"
              aria-label="Back to booking details"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          ) : (
            <Link
              href="/dashboard/bookings"
              className="new-booking-back-btn"
              aria-label="Back to bookings"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </Link>
          )}
          <div>
            <h1 id="ticket-ready-heading">
              <Translate text="Ticket ready" />
            </h1>
            <p className="new-booking-subtitle">
              <Translate text="Booking confirmed" />
            </p>
          </div>
        </div>

        <span
          className={
            booking.status === "CANCELLED"
              ? "ticket-status-pill is-cancelled"
              : "ticket-status-pill is-confirmed"
          }
        >
          <Translate
            text={booking.status === "CANCELLED" ? "Cancelled" : "Confirmed"}
          />
        </span>
      </header>

      {actionError && (
        <p className="state-message state-error" role="alert">
          {actionError}
        </p>
      )}

      <div className="places-step-layout">
        <article className="ticket-ready-card" aria-label="Booking ticket">
          <div className="ticket-ready-brand-row">
            <div className="ticket-ready-brand">
              <Image
                src="/aone-logo.png"
                alt="A-One Tourism — All India Tour Organisers"
                width={136}
                height={60}
                className="ticket-ready-logo-img"
                priority
              />
            </div>

            <div className="ticket-ready-pnr">
              <span>PNR</span>
              <strong>{booking.pnr}</strong>
            </div>
          </div>

          <dl className="review-package-grid ticket-ready-meta-grid">
            <div>
              <dt>Tour package</dt>
              <dd>{packageTitle}</dd>
            </div>
            <div>
              <dt>Dates</dt>
              <dd>{dateRangeText}</dd>
            </div>
            <div>
              <dt>Pickup</dt>
              <dd>{resolvedPickup}</dd>
            </div>
            <div>
              <dt>Bus number</dt>
              <dd>{busNumber}</dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>{primaryPhone}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>
                ₹{totalNum.toLocaleString("en-IN")} ({paymentStatusText})
              </dd>
            </div>
          </dl>

          <div className="review-table-scroll">
            <table className="review-travellers-table ticket-ready-table">
              <thead>
                <tr>
                  <th scope="col">Traveller</th>
                  <th scope="col">Age</th>
                  <th scope="col">Gender</th>
                  <th scope="col">Category</th>
                </tr>
              </thead>
              <tbody>
                {booking.passengers.map((p, index) => {
                  const fullName =
                    [p.firstName, p.lastName].filter(Boolean).join(" ") ||
                    `Traveller ${index + 1}`;
                  const catText = shortCategory(
                    p.tourCategoryLabel ?? fallbackCategoryLabels?.[index],
                  );
                  return (
                    <tr key={p.id ?? index}>
                      <td className="review-cell-name">{fullName}</td>
                      <td data-label="Age">
                        {Number.isInteger(p.age) ? p.age : "—"}
                      </td>
                      <td data-label="Gender">{p.gender || "Other"}</td>
                      <td data-label="Category">{catText}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ticket-ready-qr-box">
            <QrCode
              value={qrValue}
              size={62}
              color="#1f2937"
              bgColor="#ffffff"
            />
            <span>QR code (scan at boarding)</span>
          </div>
        </article>

        <aside
          className="places-summary-card ticket-ready-actions-card"
          aria-label="Download and share options"
        >
          <h2>Download &amp; share</h2>

          <div className="ticket-ready-actions">
            <button
              type="button"
              className="places-next-cta"
              disabled={Boolean(busyAction)}
              onClick={() => void handleDownloadTicket()}
            >
              <Download size={16} aria-hidden="true" />
              <span>
                {busyAction === "ticket"
                  ? "Preparing PDF…"
                  : "Download ticket PDF"}
              </span>
            </button>

            <button
              type="button"
              className="ticket-action-blush"
              disabled={Boolean(busyAction)}
              onClick={() => void handleDownloadBrochure()}
            >
              <FileText size={16} aria-hidden="true" />
              <span>
                {busyAction === "brochure"
                  ? "Preparing PDF…"
                  : "Tour package info (PDF)"}
              </span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="payment-confirm-cta ticket-whatsapp-cta"
            >
              <WhatsAppIcon size={17} />
              <span>Send on WhatsApp</span>
            </a>

            <button
              type="button"
              className="places-back-cta"
              disabled={Boolean(busyAction)}
              onClick={() => void handlePrint()}
            >
              <Printer size={15} aria-hidden="true" />
              <span>{busyAction === "print" ? "Opening…" : "Print"}</span>
            </button>

            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="places-back-cta"
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back to booking</span>
              </button>
            ) : (
              <Link
                href={`/dashboard/bookings/${encodeURIComponent(booking.pnr)}`}
                className="places-back-cta"
              >
                <Eye size={15} aria-hidden="true" />
                <span>View booking</span>
              </Link>
            )}

            <Link href="/dashboard/bookings" className="places-back-cta">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>View bookings</span>
            </Link>
          </div>

          <p className="ticket-ready-readonly-note">
            Ticket is read-only and cannot be edited
          </p>
        </aside>
      </div>
    </section>
  );
}
