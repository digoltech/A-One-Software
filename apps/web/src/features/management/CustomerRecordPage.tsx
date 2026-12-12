"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  LoaderCircle,
  Pencil,
  Search,
  Ticket,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  deleteCustomer,
  getCustomer,
  getCustomerBookings,
  getFinancePayments,
  recordBookingPayment,
  type CustomerBooking,
  type CustomerRecord,
  type FinanceMethod,
  type FinancePaymentRow,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import { WhatsAppIcon } from "../../ui/WhatsAppIcon";
import { CustomSelect } from "../../ui/CustomSelect";
import { downloadTable, type ExportFormat } from "../../ui/table-export";
import {
  formatCompactRupees,
  formatExactRupees,
  formatPhoneDisplay,
  fullNameOf,
  getCityLabel,
  toWhatsAppDigits,
} from "./customer-formatters";
import "../../styles/customers-hub.css";

export function CustomerRecordPage({ id }: { id: string }) {
  let customerId = id;
  if (id.includes("%")) {
    try {
      customerId = decodeURIComponent(id);
    } catch {
      // Keep literal ID.
    }
  }

  const router = useRouter();
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();
  const canManage = Boolean(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("booking:create"),
  );
  const canCollectPayment = Boolean(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:payment"),
  );

  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [bookingsTotal, setBookingsTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [bookingSearchOpen, setBookingSearchOpen] = useState(false);
  const [bookingSearch, setBookingSearch] = useState("");
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [collectOpen, setCollectOpen] = useState(false);
  const [dueBookings, setDueBookings] = useState<FinancePaymentRow[]>([]);
  const [selectedDueId, setSelectedDueId] = useState("");
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMethod, setCollectMethod] = useState<FinanceMethod>("CASH");
  const [collectRef, setCollectRef] = useState("");
  const [collectLoading, setCollectLoading] = useState(false);
  const [collectSaving, setCollectSaving] = useState(false);
  const [collectError, setCollectError] = useState("");

  const downloadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        downloadMenuOpen &&
        downloadRef.current &&
        !downloadRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [downloadMenuOpen]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCustomer(customerId),
      getCustomerBookings(customerId, { page: 1, limit: 50 }),
    ])
      .then(([customerRes, bookingsRes]) => {
        if (!active) return;
        setCustomer(customerRes);
        setBookings(bookingsRes.data);
        setBookingsTotal(bookingsRes.meta.total);
        setError("");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load customer",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((row) => {
      const route = `${row.trip.route.source} ${row.trip.route.destination} ${row.trip.tripCode}`;
      return (
        row.pnr.toLowerCase().includes(q) || route.toLowerCase().includes(q)
      );
    });
  }, [bookings, bookingSearch]);

  async function handleExportBookings(format: ExportFormat) {
    setDownloadMenuOpen(false);
    if (!customer) return;
    setExporting(true);
    try {
      await downloadTable(
        `${fullNameOf(customer)} Bookings`,
        [
          { header: "PNR", values: filteredBookings.map((b) => b.pnr) },
          {
            header: "Tour package",
            values: filteredBookings.map(
              (b) => `${b.trip.route.source} → ${b.trip.route.destination}`,
            ),
          },
          {
            header: "Travel date",
            values: filteredBookings.map((b) => b.trip.travelDate.slice(0, 10)),
          },
          { header: "Status", values: filteredBookings.map((b) => b.status) },
          {
            header: "Amount",
            values: filteredBookings.map((b) =>
              formatExactRupees(b.totalAmount),
            ),
          },
        ],
        format,
        customer.id.slice(0, 12),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to export bookings",
      );
    } finally {
      setExporting(false);
    }
  }

  async function openCollectDue() {
    if (!customer) return;
    setCollectOpen(true);
    setCollectLoading(true);
    setCollectError("");
    try {
      const bookingIds = new Set(bookings.map((b) => b.id));
      const res = await getFinancePayments({
        search: customer.phone || bookings[0]?.pnr || "",
        dueStatus: "due",
        limit: 50,
      });
      const matched = res.data.filter(
        (row) =>
          row.balance > 0 &&
          (bookingIds.size === 0 || bookingIds.has(row.bookingId)),
      );
      setDueBookings(matched);
      const first = matched[0];
      if (first) {
        setSelectedDueId(first.bookingId);
        setCollectAmount(String(first.balance));
      } else {
        setSelectedDueId("");
        setCollectAmount(String(customer.dueAmount ?? 0));
      }
      setCollectRef("");
    } catch (cause) {
      setCollectError(
        cause instanceof Error
          ? cause.message
          : "Unable to load pending bookings",
      );
    } finally {
      setCollectLoading(false);
    }
  }

  async function submitCollectDue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDueId || collectSaving) return;
    const amountNum = Number(collectAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setCollectError(t("Enter a valid payment amount."));
      return;
    }
    setCollectSaving(true);
    setCollectError("");
    try {
      await recordBookingPayment(selectedDueId, {
        amount: amountNum,
        method: collectMethod,
        reference: collectRef.trim() || undefined,
      });
      const [customerRes, bookingsRes] = await Promise.all([
        getCustomer(customerId),
        getCustomerBookings(customerId, { page: 1, limit: 50 }),
      ]);
      setCustomer(customerRes);
      setBookings(bookingsRes.data);
      setBookingsTotal(bookingsRes.meta.total);
      setCollectOpen(false);
    } catch (cause) {
      setCollectError(
        cause instanceof Error ? cause.message : "Unable to record payment",
      );
    } finally {
      setCollectSaving(false);
    }
  }

  async function confirmRemove() {
    if (!customer || deleting) return;
    setDeleting(true);
    try {
      await deleteCustomer(customer.id);
      router.push("/dashboard/customers");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove customer",
      );
      setDeleting(false);
      setConfirmRemoveOpen(false);
    }
  }

  const displayName = customer ? fullNameOf(customer) : t("Customers");
  const cityLabel = customer ? getCityLabel(customer) : "—";
  const sinceYear = customer?.createdAt
    ? new Date(customer.createdAt).getFullYear()
    : null;
  const statusLabel = !customer
    ? ""
    : customer.bookings > 1
      ? t("Repeat customer")
      : customer.bookings === 1
        ? t("Active customer")
        : t("New enquiry");

  const waDigits = customer ? toWhatsAppDigits(customer.phone) : null;
  const waHref = waDigits ? `https://wa.me/${waDigits}` : undefined;

  return (
    <div className="customers-shell">
      <div className="customer-back-header">
        <div className="customer-back-left">
          <Link
            href="/dashboard/customers"
            className="customer-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="customer-back-titles">
            <h1>{displayName}</h1>
            <p>
              {cityLabel !== "—" ? `${cityLabel}` : ""}
              {cityLabel !== "—" && sinceYear ? " · " : ""}
              {sinceYear
                ? locale === "hi"
                  ? `${t("Customer since")} ${sinceYear} ${t("since")}`
                  : `${t("Customer since")} ${sinceYear}`
                : ""}
            </p>
          </div>
        </div>

        {customer && (
          <span className="customer-status-badge">{statusLabel}</span>
        )}
      </div>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="customers-loading" role="status">
          <LoaderCircle size={18} className="spin" aria-hidden="true" />
          <span>{t("Loading…")}</span>
        </div>
      ) : (
        customer && (
          <div className="customer-detail-grid">
            <div className="customer-detail-main">
              <div className="customer-detail-card">
                <div className="customer-summary-grid">
                  <div className="customer-summary-item">
                    <span className="customer-summary-label">{t("Phone")}</span>
                    {customer.phone ? (
                      <a
                        href={`tel:${customer.phone}`}
                        className="customer-summary-value"
                      >
                        {formatPhoneDisplay(customer.phone)}
                      </a>
                    ) : (
                      <span className="customer-summary-value">—</span>
                    )}
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">{t("Email")}</span>
                    {customer.email ? (
                      <a
                        href={`mailto:${customer.email}`}
                        className="customer-summary-value"
                      >
                        {customer.email}
                      </a>
                    ) : (
                      <span className="customer-summary-value">—</span>
                    )}
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">
                      {t("Address")}
                    </span>
                    <span className="customer-summary-value">{cityLabel}</span>
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">
                      {t("Total bookings")}
                    </span>
                    <span className="customer-summary-value">
                      {customer.bookings}
                    </span>
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">
                      {t("Total travelers")}
                    </span>
                    <span className="customer-summary-value">
                      {bookings.reduce(
                        (sum, b) => sum + b.passengers.length,
                        0,
                      )}
                    </span>
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">
                      {t("Total amount")}
                    </span>
                    <span className="customer-summary-value">
                      {formatCompactRupees(customer.totalSpent ?? 0, locale)}
                    </span>
                  </div>

                  <div className="customer-summary-item">
                    <span className="customer-summary-label">{t("Due")}</span>
                    <span className="customer-summary-value">
                      {formatExactRupees(customer.dueAmount ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="customer-detail-card">
                <div className="customer-past-header">
                  <h2>
                    {t("Past bookings")}
                    {bookingsTotal > 0 ? ` (${bookingsTotal})` : ""}
                  </h2>
                  <div className="customer-past-actions">
                    <button
                      type="button"
                      className={`customer-icon-circle ${bookingSearchOpen ? "is-active" : ""}`}
                      aria-label={t("Search")}
                      onClick={() => setBookingSearchOpen((open) => !open)}
                    >
                      <Search size={15} aria-hidden="true" />
                    </button>

                    <div className="customers-download-wrap" ref={downloadRef}>
                      <button
                        type="button"
                        className="customer-small-download"
                        disabled={exporting || filteredBookings.length === 0}
                        aria-expanded={downloadMenuOpen}
                        onClick={() => setDownloadMenuOpen((open) => !open)}
                      >
                        {exporting ? (
                          <LoaderCircle
                            size={14}
                            className="spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Download size={14} aria-hidden="true" />
                        )}
                        <span>{t("Download")}</span>
                      </button>
                      {downloadMenuOpen && (
                        <div className="customers-download-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExportBookings("csv")}
                          >
                            CSV (.csv)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExportBookings("xlsx")}
                          >
                            Excel (.xlsx)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExportBookings("pdf")}
                          >
                            PDF (.pdf)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {bookingSearchOpen && (
                  <div className="customer-past-search-row">
                    <input
                      type="search"
                      value={bookingSearch}
                      onChange={(event) => setBookingSearch(event.target.value)}
                      placeholder={t("Search PNR or package")}
                      aria-label={t("Search PNR or package")}
                    />
                  </div>
                )}

                {filteredBookings.length === 0 ? (
                  <p className="customers-subtitle">
                    {t("No past bookings yet")}
                  </p>
                ) : (
                  <table className="customer-past-table">
                    <thead>
                      <tr>
                        <th>{t("PNR")}</th>
                        <th>{t("Tour package")}</th>
                        <th>{t("Travelers")}</th>
                        <th>{t("Amount")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBookings.map((booking) => (
                        <tr key={booking.id}>
                          <td>
                            <Link
                              href={`/dashboard/bookings/${encodeURIComponent(booking.pnr)}`}
                              className="customer-pnr-link"
                            >
                              {booking.pnr}
                            </Link>
                          </td>
                          <td data-label={t("Tour package")}>
                            {booking.trip.route.source} →{" "}
                            {booking.trip.route.destination}
                          </td>
                          <td data-label={t("Travelers")}>
                            <div style={{ display: "grid", gap: "2px" }}>
                              <strong>
                                {booking.passengers.length}{" "}
                                {booking.passengers.length === 1
                                  ? t("traveler")
                                  : t("travelers")}
                              </strong>
                              {booking.passengers.length > 0 && (
                                <span
                                  style={{
                                    fontSize: "12px",
                                    color: "var(--muted, #6b7280)",
                                  }}
                                >
                                  {booking.passengers
                                    .map((p) => {
                                      const full =
                                        `${p.firstName} ${p.lastName}`.trim();
                                      const meta = [
                                        p.age != null ? `${p.age}` : "",
                                        p.gender || "",
                                      ]
                                        .filter(Boolean)
                                        .join(", ");
                                      return meta ? `${full} (${meta})` : full;
                                    })
                                    .join(" · ")}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            data-label={t("Amount")}
                            className="customers-amount-cell"
                          >
                            {formatExactRupees(booking.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <aside className="customer-actions-card">
              <h2>{t("What's next?")}</h2>

              {(customer.dueAmount ?? 0) > 0 && canCollectPayment && (
                <button
                  type="button"
                  className="customer-action-pill is-primary"
                  onClick={() => void openCollectDue()}
                >
                  <Wallet size={16} aria-hidden="true" />
                  <span>
                    {t("Collect due")} (
                    {formatExactRupees(customer.dueAmount ?? 0)})
                  </span>
                </button>
              )}

              {canManage && (
                <Link
                  href="/dashboard/bookings/new"
                  className={`customer-action-pill ${(customer.dueAmount ?? 0) > 0 && canCollectPayment ? "" : "is-primary"}`}
                >
                  <Ticket size={16} aria-hidden="true" />
                  <span>{t("New booking")}</span>
                </Link>
              )}

              <div className="icon-actions-group">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!waHref}
                  className="icon-action-btn is-lg is-whatsapp"
                  title={t("Send WhatsApp")}
                  aria-label={t("Send WhatsApp")}
                >
                  <WhatsAppIcon size={17} />
                </a>

                {canManage && (
                  <>
                    <Link
                      href={`/dashboard/customers/${encodeURIComponent(customer.id)}/edit`}
                      className="icon-action-btn is-lg is-edit"
                      title={t("Edit details")}
                      aria-label={t("Edit details")}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </Link>

                    <button
                      type="button"
                      className="icon-action-btn is-lg is-danger"
                      disabled={deleting}
                      title={t("Remove customer")}
                      aria-label={t("Remove customer")}
                      onClick={() => setConfirmRemoveOpen(true)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </aside>
          </div>
        )
      )}

      {collectOpen && customer && (
        <div
          className="customer-delete-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="collect-due-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !collectSaving) {
              setCollectOpen(false);
            }
          }}
        >
          <form
            className="customer-delete-dialog"
            style={{ textAlign: "left", maxWidth: "420px", width: "100%" }}
            onSubmit={(e) => void submitCollectDue(e)}
          >
            <div>
              <h3 id="collect-due-title">{t("Collect remaining payment")}</h3>
              <p>
                {t("Total due")}:{" "}
                <strong>{formatExactRupees(customer.dueAmount ?? 0)}</strong>
              </p>
            </div>

            {collectError && (
              <div className="state-message state-error" role="alert">
                {collectError}
              </div>
            )}

            {collectLoading ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "13px",
                }}
              >
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
                <span>{t("Loading…")}</span>
              </div>
            ) : dueBookings.length === 0 ? (
              <p className="customers-subtitle">
                {t("No pending due bookings found.")}
              </p>
            ) : (
              <div style={{ display: "grid", gap: "12px", width: "100%" }}>
                <label className="customer-editor-field">
                  <span className="customer-field-caption">{t("Booking")}</span>
                  <CustomSelect
                    value={selectedDueId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedDueId(nextId);
                      const picked = dueBookings.find(
                        (row) => row.bookingId === nextId,
                      );
                      if (picked) setCollectAmount(String(picked.balance));
                    }}
                  >
                    {dueBookings.map((row) => (
                      <option key={row.bookingId} value={row.bookingId}>
                        {row.pnr} · {formatExactRupees(row.balance)} due
                      </option>
                    ))}
                  </CustomSelect>
                </label>

                <label className="customer-editor-field">
                  <span className="customer-field-caption">
                    {t("Amount (₹)")}
                  </span>
                  <div className="customer-input-shell">
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={collectAmount}
                      onChange={(e) => setCollectAmount(e.target.value)}
                    />
                  </div>
                </label>

                <label className="customer-editor-field">
                  <span className="customer-field-caption">
                    {t("Payment method")}
                  </span>
                  <CustomSelect
                    value={collectMethod}
                    onChange={(e) =>
                      setCollectMethod(e.target.value as FinanceMethod)
                    }
                  >
                    <option value="CASH">{t("Cash")}</option>
                    <option value="UPI">{t("UPI")}</option>
                    <option value="BANK_TRANSFER">{t("Bank transfer")}</option>
                    <option value="CARD">{t("Card")}</option>
                    <option value="OTHER">{t("Other")}</option>
                  </CustomSelect>
                </label>

                <label className="customer-editor-field">
                  <span className="customer-field-caption">
                    {t("Reference")} ({t("optional")})
                  </span>
                  <div className="customer-input-shell">
                    <input
                      type="text"
                      maxLength={200}
                      placeholder={t("UPI / receipt reference")}
                      value={collectRef}
                      onChange={(e) => setCollectRef(e.target.value)}
                    />
                  </div>
                </label>
              </div>
            )}

            <div className="customer-delete-actions">
              {dueBookings.length > 0 && !collectLoading && (
                <button
                  type="submit"
                  className="customers-primary-btn"
                  disabled={collectSaving || !selectedDueId}
                >
                  <Wallet size={15} aria-hidden="true" />
                  <span>
                    {collectSaving ? t("Loading…") : t("Record payment")}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="customer-delete-keep-btn"
                disabled={collectSaving}
                onClick={() => setCollectOpen(false)}
              >
                {t("Cancel")}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmRemoveOpen && (
        <div
          className="customer-delete-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-customer-title"
        >
          <div className="customer-delete-dialog">
            <div className="customer-delete-icon">
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 id="remove-customer-title">{t("Remove this customer?")}</h3>
              <p>
                {t(
                  "Booking records will stay intact. Only removed from customer list.",
                )}
              </p>
            </div>
            <div className="customer-delete-actions">
              <button
                type="button"
                className="customer-delete-confirm-btn"
                disabled={deleting}
                onClick={() => void confirmRemove()}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{deleting ? t("Loading…") : t("Yes, remove")}</span>
              </button>
              <button
                type="button"
                className="customer-delete-keep-btn"
                disabled={deleting}
                onClick={() => setConfirmRemoveOpen(false)}
              >
                {t("Keep")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
