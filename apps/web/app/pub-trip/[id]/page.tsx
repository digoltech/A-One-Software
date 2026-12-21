"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Share2,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { WhatsAppIcon } from "../../../src/ui/WhatsAppIcon";
import {
  getPublicTrip,
  type Trip,
} from "../../../src/features/auth/services/api-client";
import { exportBrochureElementToPdf } from "../../../src/features/transport/brochure-export";
import { PublicBrochureCard } from "../../../src/features/transport/PublicBrochureCard";
import { QrCode } from "../../../src/ui/QrCode";
import { useFormattingLocale } from "../../../src/i18n/format-client";
import { getWhatsAppShareUrl } from "../../../src/utils/whatsapp";
import { PublicSecurityFooter } from "../../../src/features/public/PublicSecurityFooter";
import "../../../src/styles/public-share.css";
import "../../../src/styles/share-modal.css";

export default function PublicTripSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useFormattingLocale();
  const cleanTripCode = id.replace(/^pub-/i, "");

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return;
        setLoading(true);
        return getPublicTrip(id);
      })
      .then((res) => {
        if (!active || !res) return;
        setTrip(res);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load trip brochure",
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
      <div className="public-share-wrapper public-trip-share">
        <div
          className="public-share-container"
          style={{ textAlign: "center", padding: "4rem 1rem" }}
        >
          <div
            style={{ fontSize: "1.2rem", fontWeight: 600, color: "#64748b" }}
          >
            Loading tour & trip details...
          </div>
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="public-share-wrapper public-trip-share">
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
              Trip Not Found
            </h2>
            <p style={{ color: "#64748b", margin: "0 0 1.5rem" }}>
              {error ||
                "The requested trip or tour package could not be found."}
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

  const tripCode = trip.tripCode || cleanTripCode;
  const isTour = true;
  const agencyName = trip.agency?.name || "AOne Holidays & Transport";
  const title = trip.route?.name || "Tour Package";
  const source = trip.route?.source || "Origin";
  const destination = trip.route?.destination || "Destination";
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pub-trip/pub-${tripCode}?share=true`
      : `https://aone.in/pub-trip/pub-${tripCode}?share=true`;

  const shareText = `🌟 *${title}*\n${agencyName}\n*Route:* ${source} ➔ ${destination}\n*Depart:* ${new Date(trip.travelDate).toLocaleDateString(locale)}${trip.returnDate ? ` · *Return:* ${new Date(trip.returnDate).toLocaleDateString(locale)}` : ""}\n*Starting Fare:* ₹${Number(trip.fare || 0).toLocaleString("en-IN")}\n*View Brochure & Itinerary:* ${publicUrl}`;
  const whatsappUrl = getWhatsAppShareUrl({ message: shareText });

  const handleDownloadBrochure = async () => {
    if (brochureBusy || !trip) return;
    setBrochureBusy(true);
    try {
      const card = document.querySelector<HTMLElement>(".public-share-card");
      if (!card) throw new Error("Brochure content is not ready.");
      await exportBrochureElementToPdf(card, tripCode);
    } catch (cause) {
      console.error("Brochure PDF generation error:", cause);
    } finally {
      setBrochureBusy(false);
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

  const handleShareBrochure = async () => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title,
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
    <div className="public-share-wrapper public-trip-share">
      <div className="public-share-container">
        {/* Brand Bar */}
        <div className="public-brand-bar">
          <div
            className="public-brand-title"
            style={{ display: "flex", alignItems: "center", gap: 10 }}
          >
            <img
              src="/aone-logo.png"
              alt="A-One Tourism"
              style={{ height: 30, width: "auto", objectFit: "contain" }}
            />
            <span>{agencyName}</span>
          </div>
          <span className="public-brand-badge">
            <ShieldCheck size={14} /> Official Verified{" "}
            {isTour ? "Tour Brochure" : "Trip"}
          </span>
        </div>

        {/* Main Brochure Card */}
        <PublicBrochureCard
          trip={trip}
          locale={locale}
          actions={
            <div className="public-action-bar">
              <button
                type="button"
                className="public-btn public-btn-primary"
                onClick={handleDownloadBrochure}
                disabled={brochureBusy}
              >
                <Download size={16} />
                {brochureBusy ? "Generating PDF..." : "Download PDF Brochure"}
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="public-btn public-btn-whatsapp"
              >
                <WhatsAppIcon size={17} /> Share on WhatsApp
              </a>

              <button
                type="button"
                className="public-btn public-btn-secondary"
                onClick={handleShareBrochure}
              >
                <Share2 size={16} /> Share Brochure
              </button>
            </div>
          }
        />

        {/* Share Modal Dialog */}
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
                  <h3>Share Brochure — {tripCode}</h3>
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
                              title,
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
                      Scan with any smartphone camera to open and share this
                      brochure instantly.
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
          agencyPhone={trip.agency?.phone}
          agencyEmail={trip.agency?.email}
          documentType="trip"
        />
      </div>
    </div>
  );
}
