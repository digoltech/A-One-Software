"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Printer,
  Receipt,
  Share2,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { WhatsAppIcon } from "../../../src/ui/WhatsAppIcon";
import {
  getPublicTicket,
  type BookingRecord,
} from "../../../src/features/auth/services/api-client";
import { QrCode } from "../../../src/ui/QrCode";
import { createTicketDocument, renderTicketMarkup } from "@traos/shared/ticket";
import {
  downloadTicketPdf,
  printTicket,
} from "../../../src/features/booking/ticket-export";
import { useFormattingLocale } from "../../../src/i18n/format-client";
import {
  formatBookingWhatsAppMessage,
  getWhatsAppShareUrl,
} from "../../../src/utils/whatsapp";
import { PublicSecurityFooter } from "../../../src/features/public/PublicSecurityFooter";
import "../../../src/styles/public-share.css";
import "../../../src/styles/share-modal.css";
import "../../../src/styles/ticket.css";

export default function PublicTicketSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useFormattingLocale();
  const cleanPnr = id.replace(/^pub-/i, "").toUpperCase();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return;
        setLoading(true);
        return getPublicTicket(id);
      })
      .then((res) => {
        if (!active || !res) return;
        setBooking(res);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof Error ? cause.message : "Unable to load ticket",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="public-share-wrapper">
        <div
          className="public-share-container"
          style={{ textAlign: "center", padding: "4rem 1rem" }}
        >
          <div
            style={{ fontSize: "1.2rem", fontWeight: 600, color: "#64748b" }}
          >
            Loading verified e-ticket...
          </div>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="public-share-wrapper">
        <div
          className="public-share-container"
          style={{ textAlign: "center", padding: "4rem 1rem" }}
        >
          <div className="public-share-card" style={{ padding: "3rem 1.5rem" }}>
            <XCircle
              size={48}
              color="#dc2626"
              style={{ margin: "0 auto 1rem" }}
            />
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: 700,
                margin: "0 0 0.5rem",
              }}
            >
              Ticket Not Found
            </h2>
            <p style={{ color: "#64748b", margin: "0 0 1.5rem" }}>
              {error || "The requested PNR could not be found or has expired."}
            </p>
            <Link
              href="/"
              className="public-btn public-btn-primary"
              style={{ display: "inline-flex" }}
            >
              Back to Home
            </Link>
          </div>
          <PublicSecurityFooter />
        </div>
      </div>
    );
  }

  const pnr = booking.pnr || cleanPnr;
  const agencyName = booking.agency?.name || "AOne Transport";
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pub-ticket/pub-${pnr}?share=true`
      : `https://aone.in/pub-ticket/pub-${pnr}?share=true`;
  const brochureUrl = booking.trip?.tripCode
    ? `/pub-trip/pub-${encodeURIComponent(booking.trip.tripCode)}?share=true`
    : "";

  const shareText = formatBookingWhatsAppMessage(booking);
  const whatsappUrl = getWhatsAppShareUrl({ message: shareText });

  const handleDownloadPdf = async () => {
    if (downloading || !booking) return;
    setDownloading(true);
    try {
      const ticket = createTicketDocument(booking);
      await downloadTicketPdf(ticket, "receipt", locale, (k: string) => k);
    } catch {
      // Fallback
    } finally {
      setDownloading(false);
    }
  };

  const handleThermalPrint = async () => {
    if (!booking) return;
    try {
      const ticket = createTicketDocument(booking);
      await printTicket(ticket, "thermal", locale, (k: string) => k);
    } catch {
      // Fallback
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleShareTicket = async () => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: `E-Ticket: ${pnr}`,
          text: shareText,
          url: publicUrl,
        });
        return;
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError") return;
      }
    }
    setShareModalOpen(true);
  };

  return (
    <div className="public-share-wrapper">
      <div className="public-share-container">
        {/* Brand Bar */}
        <div className="public-brand-bar">
          <div className="public-brand-title">
            <span>{agencyName}</span>
          </div>
          <span className="public-brand-badge">
            <ShieldCheck size={14} /> Official Verified E-Ticket
          </span>
        </div>

        {/* E-Ticket Card — Exact same format as downloaded PDF ticket */}
        <article className="public-share-card">
          <div
            className="ticket-document"
            style={{ margin: 0, maxWidth: "100%", borderRadius: 0 }}
            dangerouslySetInnerHTML={{
              __html: renderTicketMarkup(
                createTicketDocument(booking),
                "receipt",
                locale,
                (k: string) => k,
                false,
                true,
              ),
            }}
          />

          {/* Action Toolbar */}
          <div className="public-action-bar">
            <button
              type="button"
              className="public-btn public-btn-primary"
              onClick={handleDownloadPdf}
              disabled={downloading}
            >
              <Download size={16} />
              {downloading ? "Preparing PDF..." : "Download PDF"}
            </button>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={handleThermalPrint}
              title="Print 80mm thermal receipt"
            >
              <Receipt size={16} /> Thermal Receipt
            </button>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={() => window.print()}
            >
              <Printer size={16} /> Print
            </button>

            {brochureUrl && (
              <Link
                href={brochureUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="public-btn public-btn-secondary"
              >
                Tour Brochure
              </Link>
            )}

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="public-btn public-btn-whatsapp"
            >
              <WhatsAppIcon size={17} /> WhatsApp
            </a>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={handleShareTicket}
            >
              <Share2 size={16} /> Share Ticket
            </button>
          </div>
        </article>

        {/* Share Ticket Modal */}
        {shareModalOpen && (
          <div
            className="share-dialog-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareModalOpen(false);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="share-dialog-card" style={{ maxWidth: 480 }}>
              <header className="share-dialog-header">
                <div className="share-dialog-title-wrap">
                  <Share2 size={18} color="#15803d" />
                  <h3>Share E-Ticket — {pnr}</h3>
                </div>
                <button
                  type="button"
                  className="share-dialog-close"
                  onClick={() => setShareModalOpen(false)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </header>

              <div
                style={{
                  padding: "1.25rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: "0.8rem",
                      color: "#64748b",
                      fontWeight: 600,
                      textTransform: "uppercase",
                    }}
                  >
                    Public Shareable Link
                  </span>
                  <div className="share-public-box" style={{ marginTop: 6 }}>
                    <input
                      type="text"
                      readOnly
                      value={publicUrl}
                      className="share-public-input"
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                    />
                    <button
                      type="button"
                      className="share-btn-copy"
                      onClick={handleCopyLink}
                    >
                      {copied ? (
                        <Check size={14} color="#16a34a" />
                      ) : (
                        <Copy size={14} />
                      )}
                      {copied ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>

                {/* Direct Share Options */}
                <div
                  style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}
                >
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="public-btn public-btn-whatsapp"
                    style={{ flex: "1 1 180px", justifyContent: "center" }}
                  >
                    <WhatsAppIcon size={17} /> WhatsApp
                  </a>

                  {typeof navigator !== "undefined" &&
                    typeof navigator.share === "function" && (
                      <button
                        type="button"
                        className="public-btn public-btn-primary"
                        style={{ flex: "1 1 180px", justifyContent: "center" }}
                        onClick={async () => {
                          try {
                            await navigator.share({
                              title: `E-Ticket: ${pnr}`,
                              text: shareText,
                              url: publicUrl,
                            });
                          } catch {
                            // ignore
                          }
                        }}
                      >
                        <Share2 size={16} /> More Apps...
                      </button>
                    )}
                </div>

                {/* Instant Mobile QR section */}
                <div
                  style={{
                    padding: "0.9rem",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <div
                    style={{
                      padding: 6,
                      background: "#ffffff",
                      borderRadius: 8,
                      border: "1px solid #e2e8f0",
                      flexShrink: 0,
                    }}
                  >
                    <QrCode value={publicUrl} size={88} />
                  </div>
                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "0.9rem",
                        color: "#0f172a",
                      }}
                    >
                      Instant Mobile QR
                    </div>
                    <div
                      style={{
                        fontSize: "0.8rem",
                        color: "#64748b",
                        marginTop: 2,
                        lineHeight: 1.4,
                      }}
                    >
                      Scan with any smartphone camera to open and save this
                      ticket immediately.
                    </div>
                  </div>
                </div>
              </div>

              <footer
                style={{
                  padding: "0.75rem 1.25rem",
                  borderTop: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  display: "flex",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  className="public-btn public-btn-secondary"
                  onClick={() => setShareModalOpen(false)}
                >
                  Close
                </button>
              </footer>
            </div>
          </div>
        )}

        {/* Security, Trust & Compliance Footer */}
        <PublicSecurityFooter
          agencyName={agencyName}
          agencyPhone={booking.agency?.phone}
          agencyEmail={booking.agency?.email}
          documentType="ticket"
        />
      </div>
    </div>
  );
}
