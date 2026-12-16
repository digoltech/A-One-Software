"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Printer,
  X,
  FileText,
  Ticket,
  Receipt,
} from "lucide-react";
import {
  createTicketDocument,
  renderTicketMarkup,
  ticketFormats,
  type TicketFormat,
} from "@traos/shared/ticket";
import type { BookingRecord } from "../auth/services/api-client";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import { languageNames, locales, type Locale } from "../../i18n/dictionaries";
import { useFormattingLocale } from "../../i18n/format-client";
import { Button } from "../../ui/Button";
import { useConfirmation } from "../../ui/ConfirmationModal";
import {
  downloadTicketHtml,
  downloadTicketPdf,
  printTicket,
} from "./ticket-export";
import "../../styles/ticket.css";
export function TicketExportMenu({
  booking,
  autoOpenOnConfirm = false,
}: {
  booking: BookingRecord;
  autoOpenOnConfirm?: boolean;
}) {
  const t = useTranslations();
  const appLocale = useLocale();
  const confirm = useConfirmation();
  const locale = useFormattingLocale();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelled =
    booking.status === "CANCELLED" || booking.trip.status === "CANCELLED";
  const [open, setOpen] = useState(autoOpenOnConfirm && !cancelled);
  const [celebrating, setCelebrating] = useState(
    autoOpenOnConfirm && !cancelled,
  );
  const [format, setFormat] = useState<TicketFormat>("receipt");
  const [selectedLang, setSelectedLang] = useState<Locale | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ticket = createTicketDocument(booking);
  const exportLang = selectedLang ?? appLocale;
  const exportLocale = format === "receipt" ? `${exportLang}-IN` : locale;
  function close() {
    setOpen(false);
    setCelebrating(false);
  }
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
  async function exportTicket(action: "print" | "pdf" | "html") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (action === "print")
        await printTicket(ticket, format, exportLocale, t);
      else if (action === "pdf")
        await downloadTicketPdf(ticket, format, exportLocale, t);
      else downloadTicketHtml(ticket, format, exportLocale, t);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to export ticket",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="secondary"
        onClick={async () => {
          if (
            cancelled &&
            !(await confirm({
              title: "Cancelled ticket",
              description: `This journey is cancelled. Ticket ${booking.pnr} is not valid for travel. Continue only if you want a copy for your records.`,
              confirmLabel: "Continue to print / download",
              destructive: false,
            }))
          )
            return;
          setError("");
          setCelebrating(false);
          setOpen(true);
        }}
      >
        <Printer size={16} />
        {t("Print / download")}
      </Button>
      {open && (
        <dialog
          ref={dialog}
          className={`ticket-export-modal${celebrating ? " ticket-export-modal-confirmed" : ""}`}
          aria-labelledby={id}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) close();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) close();
          }}
        >
          <header className="ticket-export-heading">
            <div>
              {celebrating && (
                <span className="ticket-export-celebration" role="status">
                  <CheckCircle2 size={20} aria-hidden="true" />{" "}
                  {t(
                    booking.passengers.length === 1
                      ? "Ticket booked!"
                      : "Tickets booked!",
                  )}
                </span>
              )}
              <p>
                {t(celebrating ? "BOOKING CONFIRMED" : "TICKET EXPORT")} ·{" "}
                {booking.pnr}
              </p>
              <h2 id={id}>
                {t(
                  celebrating
                    ? "Your ticket is ready"
                    : "Print or save your ticket",
                )}
              </h2>
              <span>
                {t(
                  celebrating
                    ? "Review your ticket, then print or download a copy."
                    : "Choose a layout, preview it, then print or download.",
                )}
              </span>
            </div>
            <button
              type="button"
              className="ticket-export-close"
              aria-label={t("Close print options")}
              disabled={busy}
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          <div className="ticket-export-body">
            {!celebrating && (
              <fieldset className="ticket-formats">
                <legend>{t("Ticket format")}</legend>
                {(["receipt", "standard", "ticket", "thermal"] as const).map(
                  (value) => {
                    const Icon =
                      value === "receipt" || value === "standard"
                        ? FileText
                        : value === "ticket"
                          ? Ticket
                          : Receipt;
                    const spec = ticketFormats[value];
                    return (
                      <label
                        key={value}
                        className={`ticket-format ${format === value ? "ticket-format-selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name={`${id}-format`}
                          value={value}
                          checked={format === value}
                          disabled={busy}
                          onChange={() => setFormat(value)}
                        />
                        <Icon size={23} />
                        <strong>{t(spec.label)}</strong>
                        <small>
                          {value === "thermal"
                            ? "80 mm"
                            : `${spec.widthMm} × ${spec.heightMm} mm`}
                        </small>
                        <span>{t(spec.description)}</span>
                      </label>
                    );
                  },
                )}
              </fieldset>
            )}
            {format === "receipt" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  flexWrap: "wrap",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid var(--border, #dce5e8)",
                  marginBottom: "12px",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 600 }}>
                  {t("Receipt / PDF language")}
                </span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {locales.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={busy}
                      onClick={() => setSelectedLang(lang)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: busy ? "not-allowed" : "pointer",
                        border:
                          exportLang === lang
                            ? "1.5px solid #c62828"
                            : "1px solid var(--border, #cbd5e1)",
                        background:
                          exportLang === lang ? "#c62828" : "transparent",
                        color: exportLang === lang ? "#fff" : "inherit",
                      }}
                    >
                      {languageNames[lang]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="ticket-preview-label">
              {t("Preview")}
              <span>{t("Journey times are shown in IST.")}</span>
            </div>
            <div className="ticket-preview-scroll">
              <div
                className={`ticket-preview ticket-preview-${format === "receipt" ? "standard" : format}`}
                dangerouslySetInnerHTML={{
                  __html: renderTicketMarkup(
                    ticket,
                    format,
                    exportLocale,
                    t,
                    format === "standard" || format === "receipt",
                    format === "receipt",
                  ),
                }}
              />
            </div>
            {error && (
              <p className="state-message state-error" role="alert">
                {t(error)}
              </p>
            )}
          </div>
          <footer className="ticket-export-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void exportTicket("html")}
            >
              <FileText size={16} />
              {t("Download HTML")}
            </Button>
            <div>
              <Button
                variant="secondary"
                loading={busy}
                disabled={busy}
                onClick={() => void exportTicket("pdf")}
              >
                <Download size={16} />
                {t("Download PDF")}
              </Button>
              <Button
                disabled={busy}
                onClick={() => void exportTicket("print")}
              >
                <Printer size={16} />
                {t("Print ticket")}
              </Button>
            </div>
          </footer>
        </dialog>
      )}
    </>
  );
}
