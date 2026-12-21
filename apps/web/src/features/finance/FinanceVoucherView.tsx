"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Printer, Ticket } from "lucide-react";
import { WhatsAppIcon } from "../../ui/WhatsAppIcon";
import { Translate } from "../../i18n/Translate";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useFormattingLocale } from "../../i18n/format-client";
import {
  getFinanceVoucher,
  resolveAssetUrl,
  type FinanceVoucher,
} from "../auth/services/api-client";
import {
  getWhatsAppShareUrl,
  sanitizePhoneForWhatsApp,
} from "../../utils/whatsapp";
import {
  formatInr,
  formatLongDate,
  formatPaymentMethodLabel,
} from "./finance-format";
import "../../styles/finance-hub.css";

export function FinanceVoucherView({
  id,
  backHref = "/dashboard/finance?tab=payments",
}: {
  id: string;
  backHref?: string;
}) {
  const locale = useFormattingLocale();
  const [voucher, setVoucher] = useState<FinanceVoucher | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setLoading(true);
      setError("");
      void getFinanceVoucher(id)
        .then((data) => {
          if (active) setVoucher(data);
        })
        .catch((cause) => {
          if (active) {
            setError(
              cause instanceof Error ? cause.message : "Unable to load voucher",
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id]);

  async function handleDownloadPdf() {
    if (!voucher || !cardRef.current || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const targetWidth = pageWidth - 24;
      const targetHeight = (canvas.height * targetWidth) / canvas.width;
      pdf.addImage(imgData, "PNG", 12, 16, targetWidth, targetHeight);
      pdf.save(`${voucher.voucherCode}.pdf`);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const whatsappUrl = voucher
    ? getWhatsAppShareUrl({
        phone: sanitizePhoneForWhatsApp(voucher.customerPhone),
        message: [
          `${voucher.agency.name} - Voucher ${voucher.voucherCode}`,
          voucher.pnr ? `Booking: ${voucher.pnr}` : null,
          `Customer: ${voucher.customerName}`,
          `Date: ${formatLongDate(voucher.date, locale)}`,
          `Method: ${formatPaymentMethodLabel(voucher.method)}`,
          voucher.reference ? `Reference: ${voucher.reference}` : null,
          `Amount: ${formatInr(voucher.amount)}`,
        ]
          .filter(Boolean)
          .join("\n"),
      })
    : "#";

  return (
    <section className="finance-hub" aria-labelledby="voucher-view-title">
      <header className="finance-hub-header">
        <div className="finance-hub-header-left">
          <Link
            prefetch={false}
            href={backHref}
            className="finance-back-circle"
            aria-label="Back"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 id="voucher-view-title" className="finance-hub-title">
              <Translate text="Voucher" />
            </h1>
            <p className="finance-hub-subtitle">
              <Translate text="Read-only preview" />
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          <strong>{error}</strong>
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        voucher && (
          <div className="finance-voucher-layout">
            <div className="finance-voucher-card" ref={cardRef}>
              <div className="finance-voucher-head">
                <div className="finance-voucher-brand">
                  <img
                    src={
                      resolveAssetUrl(voucher.agency.logoUrl) ||
                      "/aone-logo.png"
                    }
                    alt={voucher.agency.name}
                    onError={(event) => {
                      const img = event.currentTarget;
                      if (!img.dataset.fallbackApplied) {
                        img.dataset.fallbackApplied = "1";
                        img.src = "/aone-logo.png";
                      }
                    }}
                  />
                </div>
                <div className="finance-voucher-code-box">
                  <span>
                    <Translate text="Voucher" />
                  </span>
                  <strong>{voucher.voucherCode}</strong>
                </div>
              </div>

              <dl className="finance-voucher-grid">
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Booking" />
                  </dt>
                  <dd>{voucher.pnr || voucher.branchName}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Customer" />
                  </dt>
                  <dd>{voucher.customerName}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Date" />
                  </dt>
                  <dd>{formatLongDate(voucher.date, locale)}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Method" />
                  </dt>
                  <dd>{formatPaymentMethodLabel(voucher.method)}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Reference" />
                  </dt>
                  <dd>{voucher.reference || "—"}</dd>
                </div>
                <div className="finance-voucher-field">
                  <dt>
                    <Translate text="Amount" />
                  </dt>
                  <dd>{formatInr(voucher.amount)}</dd>
                </div>
              </dl>

              <div className="finance-voucher-footer-note">
                <Translate text="Computer generated voucher. Signature not required." />
              </div>
            </div>

            <div className="finance-voucher-actions-card">
              <div
                className="icon-actions-group"
                style={{ justifyContent: "flex-start" }}
              >
                <button
                  type="button"
                  className="icon-action-btn is-lg is-soft-brand"
                  disabled={downloadingPdf}
                  title={downloadingPdf ? "Preparing PDF…" : "Download PDF"}
                  aria-label={
                    downloadingPdf ? "Preparing PDF…" : "Download PDF"
                  }
                  onClick={() => void handleDownloadPdf()}
                >
                  <Download size={17} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="icon-action-btn is-lg"
                  title="Print"
                  aria-label="Print"
                  onClick={() => window.print()}
                >
                  <Printer size={17} aria-hidden="true" />
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="icon-action-btn is-lg is-whatsapp"
                  title="Send on WhatsApp"
                  aria-label="Send on WhatsApp"
                >
                  <WhatsAppIcon size={18} />
                </a>

                {voucher.pnr ? (
                  <Link
                    prefetch={false}
                    href={`/dashboard/bookings/${encodeURIComponent(voucher.pnr)}`}
                    className="icon-action-btn is-lg is-view"
                    title="Open booking"
                    aria-label="Open booking"
                  >
                    <Ticket size={17} aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    prefetch={false}
                    href="/dashboard/finance?tab=ledger"
                    className="icon-action-btn is-lg is-view"
                    title="Back to ledger"
                    aria-label="Back to ledger"
                  >
                    <Ticket size={17} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </section>
  );
}
