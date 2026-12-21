"use client";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { CustomSelect } from "../../ui/CustomSelect";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CircleHelp,
  Download,
  Info,
  ReceiptText,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Ticket,
  Undo2,
  UsersRound,
  X,
} from "lucide-react";
import type { FinanceMethod } from "@traos/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getBookingByPnr,
  requestBookingCancellation,
  cancelBookingFinance,
  getCancellationQuote,
  recordBookingPayment,
  recordBookingRefund,
  type BookingRecord,
  type CancellationQuote,
} from "../auth/services/api-client";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { RecordSkeleton } from "../../ui/Skeleton";
import { TicketReadyView } from "./TicketReadyView";
import { BookingShareModal } from "./BookingShareModal";
import { PaymentMethodLogo } from "./PaymentMethodLogo";
import {
  EditRecordLink,
  RecordFields,
  RecordPage,
  RecordSection,
} from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import "../../styles/booking-cancellation.css";
import "../../styles/booking-record-details.css";
import "../../styles/booking-entry.css";

function formatShortTripDate(booking: BookingRecord) {
  const raw = booking.trip.departureTime ?? booking.trip.travelDate;
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: booking.trip.departureTime ? "Asia/Kolkata" : "UTC",
  }).format(date);
}

function formatPickupSummary(booking: BookingRecord) {
  const source = booking.trip.route?.source?.trim() || "Main pickup point";
  if (!booking.trip.departureTime) return source;
  const dep = new Date(booking.trip.departureTime);
  if (Number.isNaN(dep.getTime())) return source;
  const time = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(dep);
  return `${source} · ${time}`;
}

function formatDisplayPhone(phone?: string | null) {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith("91")) {
    return `${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return phone.trim();
}

function formatGenderLabel(gender?: string | null) {
  if (!gender) return "—";
  const upper = gender.trim().toUpperCase();
  if (upper === "M" || upper === "MALE") return "Male";
  if (upper === "F" || upper === "FEMALE") return "Female";
  if (upper === "O" || upper === "OTHER") return "Other";
  return gender.trim();
}

function shortCategoryLabel(label?: string | null) {
  if (!label) return "Standard";
  return (
    label
      .replace(/\s*\([^)]*\)\s*/g, "")
      .replace(/\s+years$/i, "")
      .trim() || label
  );
}

function formatIdProof(type?: string | null, reference?: string | null) {
  const cleanType = type?.trim();
  const cleanRef = reference?.trim();
  if (cleanType && cleanRef) return `${cleanType} · ${cleanRef}`;
  return cleanType || cleanRef || "—";
}

function formatHistoryTimestamp(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function formatMethod(value?: string | null) {
  return value?.replaceAll("_", " ") ?? "Not recorded";
}

const CANCELLATION_REASONS = [
  "Customer health issue",
  "Change in travel plans",
  "Family emergency",
  "Schedule conflict",
  "Booked by mistake",
  "Other reason",
] as const;

function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatInrWhole(value: number) {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function escapeCsvCell(value: unknown) {
  const str = String(value ?? "");
  return `"${str.replaceAll('"', '""')}"`;
}

function downloadTravellersCsv(
  booking: BookingRecord,
  passengers: BookingRecord["passengers"],
) {
  const headers = [
    "Name",
    "Age",
    "Gender",
    "Category",
    "Phone",
    "ID Proof Type",
    "ID Proof Reference",
  ];
  const lines = passengers.map((p, index) => {
    const fullName =
      [p.firstName, p.lastName].filter(Boolean).join(" ") ||
      `Traveller ${index + 1}`;
    return [
      fullName,
      Number.isInteger(p.age) ? p.age : "",
      formatGenderLabel(p.gender),
      shortCategoryLabel(p.tourCategoryLabel ?? booking.tourCategoryLabel),
      p.phone ?? "",
      p.documentType ?? "",
      p.documentReference ?? "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });
  const csv = [headers.map(escapeCsvCell).join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${booking.pnr}-travellers.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const refundMethods: { id: FinanceMethod; label: string; icon?: string }[] = [
  {
    id: "BANK_TRANSFER",
    label: "Bank transfer",
    icon: "/icons/payment/bank.svg",
  },
  { id: "UPI", label: "UPI", icon: "/icons/payment/upi.svg" },
  { id: "CARD", label: "Card", icon: "/icons/payment/card.svg" },
  { id: "CASH", label: "Cash" },
  { id: "OTHER", label: "Other", icon: "/icons/payment/other.svg" },
];

function BookingCancellationDetails({
  booking,
  locale,
  formatMoney,
}: {
  booking: BookingRecord;
  locale: string;
  formatMoney: (value: number) => string;
}) {
  const formatDate = (value?: string | null) =>
    value ? new Date(value).toLocaleString(locale) : "Not recorded";
  const payments = booking.payments ?? [];
  const refunds = booking.refunds ?? [];
  const paid = payments.reduce((sum, item) => sum + Number(item.amount), 0);
  const refunded = refunds.reduce((sum, item) => sum + Number(item.amount), 0);
  const cancellation = booking.cancellation;
  const request = booking.cancellationRequest;
  return (
    <>
      <section className="booking-detail-section booking-cancel-overview">
        <h3>Cancellation</h3>
        <div className="booking-cancel-facts">
          <div>
            <span>Cancelled at</span>
            <strong>{formatDate(cancellation?.cancelledAt)}</strong>
          </div>
          <div>
            <span>Cancelled by</span>
            <strong>{booking.cancelledByName || "Not recorded"}</strong>
          </div>
          <div>
            <span>Reason</span>
            <strong>
              {cancellation?.reason || request?.reason || "No reason provided"}
            </strong>
          </div>
          <div>
            <span>Booking branch</span>
            <strong>{booking.branchName || booking.branchId}</strong>
          </div>
          <div>
            <span>Booked by</span>
            <strong>
              {booking.bookedByName || booking.addedBy || "Not recorded"}
            </strong>
          </div>
          <div>
            <span>Booked at</span>
            <strong>{formatDate(booking.createdAt)}</strong>
          </div>
        </div>
      </section>
      {request && (
        <section className="booking-detail-section">
          <h3>Request and review</h3>
          <div className="booking-cancel-facts">
            <div>
              <span>Request status</span>
              <strong>{request.status}</strong>
            </div>
            <div>
              <span>Requested by</span>
              <strong>{booking.requestedByName || "Not recorded"}</strong>
            </div>
            <div>
              <span>Requested at</span>
              <strong>{formatDate(request.createdAt)}</strong>
            </div>
            <div>
              <span>Request reason</span>
              <strong>{request.reason || "No reason provided"}</strong>
            </div>
            {request.reviewedAt && (
              <>
                <div>
                  <span>Reviewed by</span>
                  <strong>{booking.reviewedByName || "Not recorded"}</strong>
                </div>
                <div>
                  <span>Reviewed at</span>
                  <strong>{formatDate(request.reviewedAt)}</strong>
                </div>
              </>
            )}
            {request.reviewNote && (
              <div className="booking-cancel-fact-wide">
                <span>Review note</span>
                <strong>{request.reviewNote}</strong>
              </div>
            )}
          </div>
        </section>
      )}
      <section className="booking-detail-section booking-detail-settlement">
        <h3>Payment and refund summary</h3>
        <div className="booking-detail-totals">
          <div>
            <span>Booking total</span>
            <strong>{formatMoney(Number(booking.totalAmount))}</strong>
          </div>
          <div>
            <span>Payments recorded</span>
            <strong>{formatMoney(paid)}</strong>
          </div>
          <div>
            <span>Cancellation fee</span>
            <strong>
              {formatMoney(
                Number(cancellation?.feeAmount ?? booking.cancellationFee ?? 0),
              )}
            </strong>
          </div>
          <div>
            <span>Refund eligible</span>
            <strong>
              {cancellation
                ? formatMoney(Number(cancellation.eligibleRefund))
                : "Not recorded"}
            </strong>
          </div>
          <div>
            <span>Refunds recorded</span>
            <strong>{formatMoney(refunded)}</strong>
          </div>
          {cancellation && (
            <div>
              <span>Eligible refund remaining</span>
              <strong>
                {formatMoney(
                  Math.max(0, Number(cancellation.eligibleRefund) - refunded),
                )}
              </strong>
            </div>
          )}
        </div>
      </section>
      <section className="booking-detail-section">
        <h3>Payment records</h3>
        <div className="booking-cancel-transactions">
          {payments.length ? (
            payments.map((payment, index) => (
              <div key={payment.id ?? index}>
                <div>
                  <strong>{formatMoney(Number(payment.amount))}</strong>
                  <span>
                    {formatMethod(payment.method)} ·{" "}
                    {formatDate(payment.receivedAt)}
                  </span>
                </div>
                <small>
                  Recorded by {payment.recordedByName || "Not recorded"}
                  {payment.reference ? ` · Ref ${payment.reference}` : ""}
                </small>
              </div>
            ))
          ) : (
            <p>No payments recorded.</p>
          )}
        </div>
      </section>
      <section className="booking-detail-section">
        <h3>Refund records</h3>
        <div className="booking-cancel-transactions">
          {refunds.length ? (
            refunds.map((refund, index) => (
              <div key={refund.id ?? index}>
                <div>
                  <strong>{formatMoney(Number(refund.amount))}</strong>
                  <span>
                    {formatMethod(refund.method)} ·{" "}
                    {formatDate(refund.refundedAt)}
                  </span>
                </div>
                <small>
                  Recorded by {refund.recordedByName || "Not recorded"}
                  {refund.reference ? ` · Ref ${refund.reference}` : ""}
                </small>
              </div>
            ))
          ) : (
            <p>No refunds recorded.</p>
          )}
        </div>
      </section>
      <section className="booking-detail-section">
        <h3>Booking and journey</h3>
        <div className="booking-cancel-facts">
          <div>
            <span>Booking number</span>
            <strong>{booking.pnr}</strong>
          </div>
          <div>
            <span>Tour code</span>
            <strong>{booking.trip.tripCode}</strong>
          </div>
          <div>
            <span>Route</span>
            <strong>
              {booking.trip.route.source} → {booking.trip.route.destination}
            </strong>
          </div>
          <div>
            <span>Travel date</span>
            <strong>
              {new Date(booking.trip.travelDate).toLocaleDateString(locale, {
                timeZone: "UTC",
              })}
            </strong>
          </div>
          <div>
            <span>Customer / lead passenger</span>
            <strong>
              {booking.passengers[0]
                ? `${booking.passengers[0].firstName} ${booking.passengers[0].lastName}`
                : "Not recorded"}
            </strong>
          </div>
          <div>
            <span>Customer phone</span>
            <strong>{booking.passengers[0]?.phone || "Not recorded"}</strong>
          </div>
        </div>
      </section>
    </>
  );
}

export function BookingRecordPage({
  pnr,
  mode = "detail",
  confirmed = false,
}: {
  pnr: string;
  confirmed?: boolean;
  mode?: "detail" | "edit";
}) {
  const t = useTranslations();
  const confirm = useConfirmation();
  const locale = useFormattingLocale();
  const router = useRouter();
  const { user } = useAuth();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<FinanceMethod>("CASH");
  const [reference, setReference] = useState("");
  const [cancelStep, setCancelStep] = useState<0 | 1 | 2>(0);
  const [cancelQuote, setCancelQuote] = useState<CancellationQuote | null>(
    null,
  );
  const [cancelFee, setCancelFee] = useState("");
  const [policyFeePercent, setPolicyFeePercent] = useState(0);
  const [cancelError, setCancelError] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [detailModal, setDetailModal] = useState<
    "price" | "passengers" | "cancellation" | null
  >(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [detailSubView, setDetailSubView] = useState<
    "overview" | "ticket" | "payment" | "cancel-request"
  >(confirmed ? "ticket" : "overview");
  const [travellerSearchOpen, setTravellerSearchOpen] = useState(false);
  const [travellerSearch, setTravellerSearch] = useState("");
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentModalMethod, setPaymentModalMethod] =
    useState<FinanceMethod>("CASH");
  const [paymentModalAmount, setPaymentModalAmount] = useState("");
  const [paymentModalDate, setPaymentModalDate] = useState(() =>
    todayIsoDate(),
  );
  const [paymentModalReference, setPaymentModalReference] = useState("");
  const [paymentModalError, setPaymentModalError] = useState("");
  const [cancelReasonPreset, setCancelReasonPreset] = useState<string>(
    CANCELLATION_REASONS[0],
  );
  const [cancelDetails, setCancelDetails] = useState("");
  const [cancelRefundMethod, setCancelRefundMethod] = useState<
    "CASH" | "UPI" | "BANK_TRANSFER"
  >("UPI");
  const [cancelCustomDeduction, setCancelCustomDeduction] = useState("");
  const [cancelPolicyPercent, setCancelPolicyPercent] = useState<number | null>(
    null,
  );
  const [cancelPolicyFeeAmount, setCancelPolicyFeeAmount] = useState<
    number | null
  >(null);
  const [cancelPolicyLoading, setCancelPolicyLoading] = useState(false);
  const [cancelRequestError, setCancelRequestError] = useState("");
  const [openedAt] = useState(() => Date.now());
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const detailDialog = useRef<HTMLDialogElement>(null);
  const paymentDialog = useRef<HTMLDialogElement>(null);
  const can = (permission: string) =>
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes(permission));
  const refundableRemaining =
    booking?.status === "CANCELLED"
      ? Math.max(
          0,
          (booking.payments ?? []).reduce(
            (sum, payment) => sum + Number(payment.amount),
            0,
          ) -
            Number(booking.cancellationFee ?? 0) -
            (booking.refunds ?? []).reduce(
              (sum, refund) => sum + Number(refund.amount),
              0,
            ),
        )
      : 0;
  const href = `/dashboard/bookings/${encodeURIComponent(pnr)}`;
  const departureAt = booking
    ? (booking.trip.departureTime ??
      new Date(
        new Date(booking.trip.travelDate).getTime() + 24 * 60 * 60 * 1000,
      ).toISOString())
    : undefined;
  const departurePassed = departureAt
    ? new Date(departureAt).getTime() <= openedAt
    : true;
  const ticketCancelled =
    booking?.status === "CANCELLED" || booking?.trip.status === "CANCELLED";
  const currencyAmount = (value: number) =>
    `${booking?.currency ?? "INR"} ${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const feeValue = Number(cancelFee);
  const feeError =
    !cancelFee.trim() ||
    !Number.isFinite(feeValue) ||
    feeValue < 0 ||
    Math.abs(feeValue * 100 - Math.round(feeValue * 100)) > 0.000001 ||
    (cancelQuote !== null && feeValue > cancelQuote.totalAmount)
      ? "Enter a fee from 0 up to the total booking amount, with at most two decimal places."
      : "";
  const previewRefund =
    cancelQuote && !feeError
      ? Math.round(Math.max(0, cancelQuote.paidAmount - feeValue) * 100) / 100
      : null;
  const bookingMoney = (value: number) =>
    `${booking?.currency === "INR" ? "₹" : `${booking?.currency ?? "INR"} `}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const baseFare = Number(booking?.baseFare ?? 0);
  const totalDiscount = Number(booking?.discountAmount ?? 0);
  const tourDiscount = Math.min(
    totalDiscount,
    Number(booking?.tourDiscountAmount ?? 0),
  );
  const paidAmount = (booking?.payments ?? []).reduce(
    (sum, payment) => sum + Number(payment.amount),
    0,
  );
  const refundedAmount = (booking?.refunds ?? []).reduce(
    (sum, refund) => sum + Number(refund.amount),
    0,
  );
  const fareRows =
    booking?.passengers.map((passenger) => ({
      name: `${passenger.firstName} ${passenger.lastName}`.trim(),
      category:
        passenger.tourCategoryLabel ??
        booking.tourCategoryLabel ??
        "Tour package",
      fare:
        passenger.tourCategoryFare == null
          ? null
          : Number(passenger.tourCategoryFare),
    })) ?? [];
  const fareRowsMatchBooking =
    fareRows.length > 0 &&
    fareRows.every((row) => row.fare !== null) &&
    Math.abs(
      fareRows.reduce((sum, row) => sum + (row.fare ?? 0), 0) - baseFare,
    ) < 0.01;
  useEffect(() => {
    let active = true;
    void getBookingByPnr(pnr)
      .then((value) => {
        if (active) setBooking(value);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load booking",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pnr]);
  useEffect(() => {
    const dialog = cancelDialog.current;
    if (!dialog) return;
    if (cancelStep && !dialog.open) dialog.showModal();
    if (!cancelStep && dialog.open) dialog.close();
  }, [cancelStep]);
  useEffect(() => {
    const dialog = detailDialog.current;
    if (!dialog) return;
    if (detailModal && !dialog.open) dialog.showModal();
    if (!detailModal && dialog.open) dialog.close();
  }, [detailModal]);
  useEffect(() => {
    const dialog = paymentDialog.current;
    if (!dialog) return;
    if (paymentModalOpen && !dialog.open) dialog.showModal();
    if (!paymentModalOpen && dialog.open) dialog.close();
  }, [paymentModalOpen]);
  async function openCancellation() {
    if (!booking || departurePassed || !can("finance:cancel")) return;
    setCancelLoading(true);
    setMethod("BANK_TRANSFER");
    setError("");
    setCancelError("");
    try {
      const quote = await getCancellationQuote(booking.id);
      setCancelQuote(quote);
      setCancelFee(quote.feeAmount.toFixed(2));
      setPolicyFeePercent(quote.feePercent);
      setCancelStep(1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to calculate cancellation details",
      );
    } finally {
      setCancelLoading(false);
    }
  }
  async function continueCancellation() {
    if (!booking || feeError || cancelLoading) return;
    setCancelLoading(true);
    setCancelError("");
    try {
      const quote = await getCancellationQuote(booking.id, {
        mode: "FIXED",
        amount: feeValue,
      });
      setCancelQuote(quote);
      setCancelStep(2);
    } catch (cause) {
      setCancelError(
        cause instanceof Error
          ? cause.message
          : "Unable to calculate the updated refund",
      );
    } finally {
      setCancelLoading(false);
    }
  }
  async function finishCancellation() {
    if (!booking || !cancelQuote || feeError || saving) return;
    setSaving(true);
    setCancelError("");
    try {
      await cancelBookingFinance(
        booking.id,
        undefined,
        { mode: "FIXED", amount: feeValue },
        {
          method,
          reference: reference.trim() || undefined,
        },
      );
      const updated = await getBookingByPnr(pnr);
      setBooking(updated);
      setCancelStep(0);
      setCancelQuote(null);
      setCancelFee("");
      setReference("");
      router.refresh();
    } catch (cause) {
      setCancelError(
        cause instanceof Error ? cause.message : "Unable to cancel booking",
      );
    } finally {
      setSaving(false);
    }
  }
  async function act(
    operation: () => Promise<unknown>,
    confirmation: ConfirmationOptions,
  ) {
    if (saving || !(await confirm(confirmation))) return;
    setSaving(true);
    setError("");
    try {
      await operation();
      router.push(href);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update booking",
      );
      setSaving(false);
    }
  }
  function transaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking || !Number.isFinite(Number(amount)) || Number(amount) <= 0)
      return;
    void act(
      () =>
        booking.status === "CANCELLED"
          ? recordBookingRefund(booking.id, {
              amount: Number(amount),
              method,
              reference,
            })
          : recordBookingPayment(booking.id, {
              amount: Number(amount),
              method,
              reference,
            }),
      {
        title:
          booking.status === "CANCELLED" ? "Record refund?" : "Record payment?",
        description: `${booking.pnr} · ${booking.currency} ${Number(amount).toLocaleString(locale)} · ${method.replaceAll("_", " ")}. Confirm to record this transaction.`,
        confirmLabel:
          booking.status === "CANCELLED" ? "Record refund" : "Record payment",
        destructive: false,
      },
    );
  }

  const totalAmountNum = Number(booking?.totalAmount ?? 0);
  const balanceDue = Math.max(0, totalAmountNum - paidAmount);
  const isRefundMode = booking?.status === "CANCELLED";
  const maxModalAmount = isRefundMode ? refundableRemaining : balanceDue;

  function openBalancePaymentView() {
    if (!booking) return;
    setPaymentModalError("");
    setPaymentModalMethod("CASH");
    setPaymentModalDate(todayIsoDate());
    setPaymentModalReference("");
    setPaymentModalAmount(
      balanceDue > 0 ? String(Math.round(balanceDue * 100) / 100) : "",
    );
    setDetailSubView("payment");
  }

  function openRefundModal() {
    if (!booking) return;
    setPaymentModalError("");
    setPaymentModalMethod("CASH");
    setPaymentModalReference("");
    setPaymentModalAmount(
      refundableRemaining > 0
        ? String(Math.round(refundableRemaining * 100) / 100)
        : "",
    );
    setPaymentModalOpen(true);
  }

  async function submitPaymentModal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking || saving) return;
    const numericAmount = Number(paymentModalAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPaymentModalError("Enter an amount greater than 0.");
      return;
    }
    if (numericAmount > maxModalAmount + 0.009) {
      setPaymentModalError(
        `Amount cannot exceed ${formatInrWhole(maxModalAmount)}.`,
      );
      return;
    }
    setSaving(true);
    setPaymentModalError("");
    try {
      const combinedRef = [
        paymentModalReference.trim(),
        !isRefundMode && paymentModalDate ? `Date: ${paymentModalDate}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      if (isRefundMode) {
        await recordBookingRefund(booking.id, {
          amount: numericAmount,
          method: paymentModalMethod,
          reference: combinedRef || undefined,
        });
      } else {
        await recordBookingPayment(booking.id, {
          amount: numericAmount,
          method: paymentModalMethod,
          reference: combinedRef || undefined,
        });
      }
      const updated = await getBookingByPnr(pnr);
      setBooking(updated);
      setPaymentModalOpen(false);
      setDetailSubView("overview");
      router.refresh();
    } catch (cause) {
      setPaymentModalError(
        cause instanceof Error ? cause.message : "Unable to record transaction",
      );
    } finally {
      setSaving(false);
    }
  }

  function openCancelRequestView() {
    if (!booking) return;
    setCancelRequestError("");
    setCancelReasonPreset(CANCELLATION_REASONS[0]);
    setCancelDetails("");
    setCancelRefundMethod("UPI");
    setCancelCustomDeduction("");
    setCancelPolicyPercent(null);
    setCancelPolicyFeeAmount(null);
    setDetailSubView("cancel-request");
    if (can("finance:cancel")) {
      setCancelPolicyLoading(true);
      void getCancellationQuote(booking.id)
        .then((quote) => {
          if (Number.isFinite(quote.feePercent)) {
            setCancelPolicyPercent(quote.feePercent);
          }
          if (Number.isFinite(quote.feeAmount)) {
            setCancelPolicyFeeAmount(quote.feeAmount);
          }
        })
        .catch(() => {
          setCancelPolicyPercent(null);
          setCancelPolicyFeeAmount(null);
        })
        .finally(() => {
          setCancelPolicyLoading(false);
        });
    }
  }

  async function submitCancelRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking || saving) return;
    const customTrimmed = cancelCustomDeduction.trim();
    const customNum = Number(customTrimmed);
    if (
      customTrimmed !== "" &&
      (!Number.isFinite(customNum) || customNum < 0 || customNum > paidAmount)
    ) {
      setCancelRequestError(
        `Deduction amount must be between ₹0 and ${formatInrWhole(paidAmount)}.`,
      );
      return;
    }
    const effectiveDeduction =
      customTrimmed !== ""
        ? customNum
        : cancelPolicyFeeAmount != null
          ? cancelPolicyFeeAmount
          : 0;
    const methodLabel =
      cancelRefundMethod === "BANK_TRANSFER"
        ? "Bank transfer"
        : cancelRefundMethod === "UPI"
          ? "UPI"
          : "Cash";
    const fullReason = [
      cancelReasonPreset,
      cancelDetails.trim(),
      `Refund method: ${methodLabel}`,
      `Requested deduction: ${formatInrWhole(effectiveDeduction)}`,
    ]
      .filter(Boolean)
      .join(" · ");
    setSaving(true);
    setCancelRequestError("");
    try {
      await requestBookingCancellation(booking.id, fullReason);
      const updated = await getBookingByPnr(pnr);
      setBooking(updated);
      setDetailSubView("overview");
      setCancelDetails("");
      router.refresh();
    } catch (cause) {
      setCancelRequestError(
        cause instanceof Error
          ? cause.message
          : "Unable to send cancellation request",
      );
    } finally {
      setSaving(false);
    }
  }

  const sharedDialogs = (
    <>
      {shareOpen && booking && (
        <BookingShareModal
          booking={booking}
          onClose={() => setShareOpen(false)}
        />
      )}
      <dialog
        ref={paymentDialog}
        className="booking-view-modal"
        aria-labelledby="booking-payment-modal-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!saving) setPaymentModalOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !saving)
            setPaymentModalOpen(false);
        }}
      >
        {booking && (
          <form
            className="booking-view-modal-body"
            onSubmit={(event) => void submitPaymentModal(event)}
          >
            <header className="booking-view-modal-head">
              <div>
                <h2 id="booking-payment-modal-title">
                  {isRefundMode ? "Record refund" : "Record balance payment"}
                </h2>
                <p>
                  {booking.pnr} · Remaining {formatInrWhole(maxModalAmount)}
                </p>
              </div>
              <button
                type="button"
                className="booking-detail-close"
                aria-label="Close"
                disabled={saving}
                onClick={() => setPaymentModalOpen(false)}
              >
                <X size={18} />
              </button>
            </header>

            <div className="booking-view-modal-methods">
              {(
                [
                  { id: "CASH", label: "Cash" },
                  { id: "UPI", label: "UPI" },
                  { id: "CARD", label: "Card" },
                  { id: "BANK_TRANSFER", label: "Bank transfer" },
                ] as const
              ).map(({ id: methodId, label }) => {
                const selectedMethod = paymentModalMethod === methodId;
                return (
                  <button
                    key={methodId}
                    type="button"
                    aria-pressed={selectedMethod}
                    className={`payment-method-tile${selectedMethod ? " is-selected" : ""}`}
                    onClick={() => setPaymentModalMethod(methodId)}
                  >
                    <PaymentMethodLogo method={methodId} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="booking-view-modal-fields">
              <div className="traveller-field-group">
                <label htmlFor="view-booking-pay-amount">
                  Amount ({booking.currency === "INR" ? "₹" : booking.currency})
                </label>
                <input
                  id="view-booking-pay-amount"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  max={maxModalAmount}
                  step="0.01"
                  required
                  value={paymentModalAmount}
                  onChange={(event) => {
                    setPaymentModalAmount(event.target.value);
                    setPaymentModalError("");
                  }}
                />
              </div>
              <div className="traveller-field-group">
                <label htmlFor="view-booking-pay-ref">
                  Reference <span>(optional)</span>
                </label>
                <input
                  id="view-booking-pay-ref"
                  type="text"
                  maxLength={200}
                  placeholder="UTR / receipt / ref no."
                  value={paymentModalReference}
                  onChange={(event) =>
                    setPaymentModalReference(event.target.value)
                  }
                />
              </div>
            </div>

            {paymentModalError && (
              <p className="booking-view-modal-error" role="alert">
                {paymentModalError}
              </p>
            )}

            <footer className="booking-view-modal-actions">
              <button
                type="button"
                className="places-back-cta"
                disabled={saving}
                onClick={() => setPaymentModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="payment-confirm-cta"
                disabled={saving}
              >
                <Check size={16} aria-hidden="true" />
                <span>
                  {saving
                    ? "Saving…"
                    : isRefundMode
                      ? "Save refund"
                      : "Save payment"}
                </span>
              </button>
            </footer>
          </form>
        )}
      </dialog>
      <dialog
        ref={cancelDialog}
        className="booking-cancellation-dialog"
        aria-labelledby="booking-cancel-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!saving) setCancelStep(0);
        }}
      >
        {cancelQuote && booking && (
          <div className="booking-cancellation-content">
            <header className="booking-cancellation-header">
              <div>
                <span className="booking-cancellation-eyebrow">
                  Booking cancellation · Step {cancelStep} of 2
                </span>
                <h2 id="booking-cancel-title">
                  {cancelStep === 1 ? "Review cancellation" : "Refund details"}
                </h2>
                <p>
                  {booking.pnr} · {booking.trip.route.source} →{" "}
                  {booking.trip.route.destination} ·{" "}
                  {new Date(booking.trip.travelDate).toLocaleDateString(
                    locale,
                    { timeZone: "UTC" },
                  )}
                  {booking.trip.departureTime
                    ? ` · ${new Date(booking.trip.departureTime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                className="booking-cancellation-close"
                aria-label="Close"
                disabled={saving}
                onClick={() => setCancelStep(0)}
              >
                <X size={19} />
              </button>
            </header>
            <div
              className="booking-cancellation-progress"
              aria-label={`Step ${cancelStep} of 2`}
            >
              <span className={cancelStep >= 1 ? "active" : ""} />
              <span className={cancelStep >= 2 ? "active" : ""} />
            </div>
            {cancelError && (
              <p className="booking-cancellation-error" role="alert">
                {cancelError}
              </p>
            )}
            {cancelStep === 1 ? (
              <>
                <div className="booking-cancellation-alert">
                  <AlertTriangle size={18} />
                  <span>
                    Canceling releases the seats and permanently changes this
                    booking to cancelled.
                  </span>
                </div>
                <div className="booking-cancellation-breakdown">
                  <div>
                    <span>Total booking amount</span>
                    <strong>{currencyAmount(cancelQuote.totalAmount)}</strong>
                  </div>
                  <div>
                    <span>Amount paid</span>
                    <strong>{currencyAmount(cancelQuote.paidAmount)}</strong>
                  </div>
                  <div>
                    <span>Unpaid balance (not collected)</span>
                    <strong>
                      {currencyAmount(cancelQuote.pendingPayment)}
                    </strong>
                  </div>
                  <div className="booking-cancellation-fee-row">
                    <label htmlFor="booking-cancellation-fee">
                      Cancellation fee (default {policyFeePercent}%)
                    </label>
                    <div className="booking-cancellation-fee-control">
                      <span>{booking.currency}</span>
                      <input
                        id="booking-cancellation-fee"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={cancelQuote.totalAmount}
                        step="0.01"
                        value={cancelFee}
                        onChange={(event) => {
                          setCancelFee(event.target.value);
                          setCancelError("");
                        }}
                        aria-invalid={Boolean(feeError)}
                        aria-describedby="booking-cancellation-fee-help"
                      />
                    </div>
                  </div>
                  <div className="refund-total">
                    <span>Eligible refund</span>
                    <strong>
                      {previewRefund === null
                        ? "—"
                        : currencyAmount(previewRefund)}
                    </strong>
                  </div>
                </div>
                <p
                  id="booking-cancellation-fee-help"
                  className={
                    feeError
                      ? "booking-cancellation-fee-error"
                      : "booking-cancellation-note"
                  }
                >
                  {feeError ||
                    "The agency policy sets the starting fee. Enter 0 for no fee or change the amount before continuing."}
                </p>
                <footer className="booking-cancellation-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCancelStep(0)}
                  >
                    {t("Keep booking")}
                  </Button>
                  <Button
                    type="button"
                    loading={cancelLoading}
                    disabled={Boolean(feeError)}
                    onClick={() => void continueCancellation()}
                  >
                    {t("Continue to refund")} <ArrowRight size={16} />
                  </Button>
                </footer>
              </>
            ) : (
              <>
                <div className="booking-cancellation-refund-amount">
                  <span>Refund to record</span>
                  <strong>{currencyAmount(cancelQuote.eligibleRefund)}</strong>
                  <small>
                    This exact amount will be added to the booking’s refund and
                    finance records.
                  </small>
                </div>
                {cancelQuote.eligibleRefund > 0 ? (
                  <div className="booking-cancellation-fields">
                    <fieldset className="booking-cancellation-methods">
                      <legend>{t("Transfer method")}</legend>
                      <div className="booking-cancellation-method-grid">
                        {refundMethods.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            className={`booking-cancellation-method${method === option.id ? " is-selected" : ""}`}
                            aria-pressed={method === option.id}
                            onClick={() => setMethod(option.id)}
                          >
                            <span
                              className={`booking-cancellation-method-icon booking-cancellation-method-icon-${option.id.toLowerCase()}`}
                              aria-hidden="true"
                            >
                              {option.icon ? (
                                <Image
                                  src={option.icon}
                                  alt=""
                                  width={30}
                                  height={30}
                                />
                              ) : (
                                <Banknote size={26} strokeWidth={1.8} />
                              )}
                            </span>
                            <span>{option.label}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <label>
                      <span>
                        {t("Transfer / transaction reference")}{" "}
                        <small className="booking-cancellation-optional">
                          (Optional)
                        </small>
                      </span>
                      <input
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        maxLength={200}
                        placeholder={t("Enter reference if available")}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="booking-cancellation-alert">
                    <Check size={18} />
                    <span>
                      No refund is due. The booking will still be cancelled and
                      its financial records adjusted.
                    </span>
                  </div>
                )}
                <p className="booking-cancellation-note">
                  This records the refund method and reference for your records.
                  It does not initiate an electronic transfer; complete the
                  transfer through your bank, UPI, card provider, or cash
                  process.
                </p>
                <footer className="booking-cancellation-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => setCancelStep(1)}
                  >
                    <ArrowLeft size={16} /> {t("Back")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    loading={saving}
                    onClick={() => void finishCancellation()}
                  >
                    {t("Cancel booking and record refund")}
                  </Button>
                </footer>
              </>
            )}
          </div>
        )}
      </dialog>
      <dialog
        ref={detailDialog}
        className="booking-detail-dialog"
        aria-labelledby="booking-detail-title"
        onCancel={(event) => {
          event.preventDefault();
          setDetailModal(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setDetailModal(null);
        }}
      >
        {detailModal && booking && (
          <div className="booking-detail-content">
            <header className="booking-detail-header">
              <div>
                <span className="booking-detail-eyebrow">
                  {detailModal === "price"
                    ? "BOOKING FARE"
                    : detailModal === "passengers"
                      ? "TRAVELLERS"
                      : "CANCELLATION RECORD"}{" "}
                  · {booking.pnr}
                </span>
                <h2 id="booking-detail-title">
                  {detailModal === "price"
                    ? "Pricing breakdown"
                    : detailModal === "passengers"
                      ? "Passenger details"
                      : "Cancellation details"}
                </h2>
                <p>
                  {booking.trip.route.source} → {booking.trip.route.destination}{" "}
                  ·{" "}
                  {new Date(booking.trip.travelDate).toLocaleDateString(
                    locale,
                    { timeZone: "UTC" },
                  )}
                </p>
              </div>
              <button
                type="button"
                className="booking-detail-close"
                aria-label="Close details"
                onClick={() => setDetailModal(null)}
              >
                <X size={19} />
              </button>
            </header>
            {detailModal === "cancellation" ? (
              <BookingCancellationDetails
                booking={booking}
                locale={locale}
                formatMoney={bookingMoney}
              />
            ) : detailModal === "price" ? (
              <>
                <section className="booking-detail-section">
                  <div className="booking-detail-section-heading">
                    <h3>Fare by traveller</h3>
                    <span>
                      {booking.passengers.length}{" "}
                      {booking.passengers.length === 1
                        ? "passenger"
                        : "passengers"}
                    </span>
                  </div>
                  <div className="booking-detail-fare-list">
                    {fareRows.map((row, index) => (
                      <div key={booking.passengers[index]?.id ?? index}>
                        <div>
                          <strong>{row.name}</strong>
                          <small>{row.category}</small>
                        </div>
                        <strong>
                          {fareRowsMatchBooking && row.fare !== null
                            ? bookingMoney(row.fare)
                            : "Included in base fare"}
                        </strong>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="booking-detail-section">
                  <h3>Fare calculation</h3>
                  <div className="booking-detail-totals">
                    <div>
                      <span>Base fare</span>
                      <strong>{bookingMoney(baseFare)}</strong>
                    </div>
                    {tourDiscount > 0 && (
                      <div>
                        <span>Tour package discounts</span>
                        <strong>−{bookingMoney(tourDiscount)}</strong>
                      </div>
                    )}
                    {totalDiscount - tourDiscount > 0 && (
                      <div>
                        <span>
                          Booking discount
                          {booking.discountType &&
                          Number(booking.discountValue) > 0 ? (
                            <small>
                              Selected{" "}
                              {booking.discountType === "PERCENTAGE"
                                ? `${booking.discountValue}%`
                                : bookingMoney(
                                    Number(booking.discountValue),
                                  )}{" "}
                              discount
                            </small>
                          ) : null}
                        </span>
                        <strong>
                          −{bookingMoney(totalDiscount - tourDiscount)}
                        </strong>
                      </div>
                    )}
                    {totalDiscount === 0 && (
                      <div>
                        <span>Discounts</span>
                        <strong>{bookingMoney(0)}</strong>
                      </div>
                    )}
                    <div>
                      <span>
                        GST{" "}
                        {Number(booking.taxRate) > 0
                          ? `(${Number(booking.taxRate)}%)`
                          : "(not applied)"}
                      </span>
                      <strong>
                        {bookingMoney(Number(booking.taxAmount ?? 0))}
                      </strong>
                    </div>
                    <div className="booking-detail-grand-total">
                      <span>Total booking amount</span>
                      <strong>
                        {bookingMoney(Number(booking.totalAmount))}
                      </strong>
                    </div>
                  </div>
                </section>
                <section className="booking-detail-section booking-detail-settlement">
                  <h3>Payment status</h3>
                  <div className="booking-detail-totals">
                    <div>
                      <span>Amount paid</span>
                      <strong>{bookingMoney(paidAmount)}</strong>
                    </div>
                    {booking.status === "CANCELLED" ? (
                      <>
                        <div>
                          <span>Cancellation fee</span>
                          <strong>
                            {bookingMoney(Number(booking.cancellationFee ?? 0))}
                          </strong>
                        </div>
                        <div>
                          <span>Refunds recorded</span>
                          <strong>{bookingMoney(refundedAmount)}</strong>
                        </div>
                      </>
                    ) : (
                      <div>
                        <span>Balance to collect</span>
                        <strong>
                          {bookingMoney(
                            Math.max(
                              0,
                              Number(booking.totalAmount) - paidAmount,
                            ),
                          )}
                        </strong>
                      </div>
                    )}
                  </div>
                </section>
              </>
            ) : (
              <div className="booking-detail-passenger-list">
                {booking.passengers.map((passenger, index) => (
                  <section
                    className="booking-detail-passenger"
                    key={passenger.id ?? index}
                  >
                    <header>
                      <span>{index + 1}</span>
                      <div>
                        <h3>
                          {passenger.firstName} {passenger.lastName}
                        </h3>
                        <p>{passenger.tourCategoryLabel ?? "Tour traveller"}</p>
                      </div>
                    </header>
                    <dl>
                      <div>
                        <dt>Age</dt>
                        <dd>{passenger.age}</dd>
                      </div>
                      <div>
                        <dt>Gender</dt>
                        <dd>{passenger.gender || "—"}</dd>
                      </div>
                      <div>
                        <dt>Phone</dt>
                        <dd>{passenger.phone || "—"}</dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{passenger.email || "—"}</dd>
                      </div>
                      {passenger.tourCategoryLabel && (
                        <div>
                          <dt>Fare category</dt>
                          <dd>{passenger.tourCategoryLabel}</dd>
                        </div>
                      )}
                      {passenger.tourCategoryFare != null && (
                        <div>
                          <dt>Category fare</dt>
                          <dd>
                            {bookingMoney(Number(passenger.tourCategoryFare))}
                          </dd>
                        </div>
                      )}
                      {passenger.documentType && (
                        <div>
                          <dt>Document type</dt>
                          <dd>{passenger.documentType}</dd>
                        </div>
                      )}
                      {passenger.documentReference && (
                        <div>
                          <dt>Document reference</dt>
                          <dd>{passenger.documentReference}</dd>
                        </div>
                      )}
                    </dl>
                  </section>
                ))}
              </div>
            )}
            <footer className="booking-detail-footer">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDetailModal(null)}
              >
                Close
              </Button>
            </footer>
          </div>
        )}
      </dialog>
    </>
  );

  if (mode === "detail") {
    if (loading) {
      return (
        <section className="new-booking-page booking-view-page">
          <RecordSkeleton />
        </section>
      );
    }

    if (!booking) {
      return (
        <section className="new-booking-page booking-view-page">
          <header className="booking-view-header">
            <div className="new-booking-title-group">
              <Link
                href="/dashboard/bookings"
                className="new-booking-back-btn"
                aria-label="Back to bookings"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </Link>
              <div>
                <h1>{pnr}</h1>
                <p className="new-booking-subtitle">Booking not available</p>
              </div>
            </div>
          </header>
          <p className="state-message state-error" role="alert">
            {t(error || "Unable to load booking")}
          </p>
        </section>
      );
    }

    const packageTitle =
      booking.trip.route?.name?.trim() ||
      `${booking.trip.route?.source ?? ""} → ${booking.trip.route?.destination ?? ""}`.trim() ||
      booking.trip.tripCode;

    if (detailSubView === "ticket") {
      return (
        <TicketReadyView
          booking={booking}
          pickupPoint={formatPickupSummary(booking)}
          onBack={() => setDetailSubView("overview")}
        />
      );
    }

    if (detailSubView === "payment") {
      const numericPay = Number(paymentModalAmount);
      const isValidPayAmount =
        paymentModalAmount.trim() !== "" &&
        Number.isFinite(numericPay) &&
        numericPay > 0 &&
        numericPay <= balanceDue + 0.009;
      const afterTodayBalance = Math.max(
        0,
        balanceDue - (isValidPayAmount ? numericPay : 0),
      );
      const inlineAmountError =
        paymentModalAmount.trim() !== "" && !isValidPayAmount
          ? !Number.isFinite(numericPay) || numericPay <= 0
            ? "Enter an amount greater than ₹0"
            : `Amount cannot exceed balance (${formatInrWhole(balanceDue)})`
          : "";

      return (
        <section
          className="new-booking-page booking-view-page"
          aria-labelledby="balance-pay-heading"
        >
          <header className="booking-view-header">
            <div className="new-booking-title-group">
              <button
                type="button"
                className="new-booking-back-btn"
                aria-label="Back to booking details"
                onClick={() => setDetailSubView("overview")}
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <div>
                <h1 id="balance-pay-heading">Balance payment</h1>
                <p className="new-booking-subtitle">
                  {booking.pnr} · Balance {formatInrWhole(balanceDue)}
                </p>
              </div>
            </div>
          </header>

          <form
            className="booking-view-card balance-pay-card"
            onSubmit={(event) => void submitPaymentModal(event)}
          >
            <div className="balance-pay-kpis">
              <div className="balance-pay-kpi">
                <span>Total</span>
                <strong>{formatInrWhole(totalAmountNum)}</strong>
              </div>
              <div className="balance-pay-kpi">
                <span>Received</span>
                <strong>{formatInrWhole(paidAmount)}</strong>
              </div>
              <div className="balance-pay-kpi is-dark">
                <span>Balance</span>
                <strong>{formatInrWhole(balanceDue)}</strong>
                <small>After today {formatInrWhole(afterTodayBalance)}</small>
              </div>
            </div>

            <div className="balance-pay-method-group">
              <span className="balance-pay-label">Payment method</span>
              <div className="balance-pay-methods">
                {(
                  [
                    { id: "CASH", label: "Cash" },
                    { id: "UPI", label: "UPI" },
                    { id: "CARD", label: "Card" },
                  ] as const
                ).map((option) => {
                  const active = paymentModalMethod === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      className={`balance-pay-method-pill${active ? " is-selected" : ""}`}
                      onClick={() => setPaymentModalMethod(option.id)}
                    >
                      <PaymentMethodLogo method={option.id} />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="balance-pay-row">
              <div className="traveller-field-group">
                <label htmlFor="balance-pay-amount">Amount received (₹)</label>
                <div
                  className={`balance-pay-amount-wrap${
                    isValidPayAmount
                      ? " is-valid"
                      : inlineAmountError
                        ? " is-invalid"
                        : ""
                  }`}
                >
                  <input
                    id="balance-pay-amount"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max={balanceDue}
                    step="0.01"
                    value={paymentModalAmount}
                    onChange={(event) => {
                      setPaymentModalAmount(event.target.value);
                      setPaymentModalError("");
                    }}
                  />
                  {isValidPayAmount && (
                    <Check
                      size={16}
                      className="balance-pay-valid-icon"
                      aria-hidden="true"
                    />
                  )}
                </div>
                {(inlineAmountError || paymentModalError) && (
                  <p className="booking-view-modal-error" role="alert">
                    {inlineAmountError || paymentModalError}
                  </p>
                )}
              </div>

              <div className="traveller-field-group">
                <label htmlFor="balance-pay-date">Date</label>
                <input
                  id="balance-pay-date"
                  type="date"
                  value={paymentModalDate}
                  onChange={(event) => setPaymentModalDate(event.target.value)}
                />
              </div>
            </div>

            <div className="traveller-field-group">
              <label htmlFor="balance-pay-ref">
                Reference / note <span>(optional)</span>
              </label>
              <input
                id="balance-pay-ref"
                type="text"
                maxLength={200}
                placeholder="UTR, receipt no., or optional note"
                value={paymentModalReference}
                onChange={(event) =>
                  setPaymentModalReference(event.target.value)
                }
              />
            </div>

            <div className="balance-pay-actions">
              <button
                type="submit"
                className="payment-confirm-cta balance-pay-save-btn"
                disabled={saving || !isValidPayAmount}
              >
                <Check size={16} aria-hidden="true" />
                <span>{saving ? "Saving…" : "Save payment"}</span>
              </button>
              <button
                type="button"
                className="balance-pay-cancel-btn"
                disabled={saving}
                onClick={() => setDetailSubView("overview")}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      );
    }

    if (detailSubView === "cancel-request") {
      const defaultDeduction =
        cancelPolicyFeeAmount != null ? cancelPolicyFeeAmount : 0;
      const policyLabel = cancelPolicyLoading
        ? "Loading policy…"
        : cancelPolicyPercent != null
          ? `${cancelPolicyPercent}%`
          : "policy";
      const customTrimmed = cancelCustomDeduction.trim();
      const customNum = Number(customTrimmed);
      const customInvalid =
        customTrimmed !== "" &&
        (!Number.isFinite(customNum) ||
          customNum < 0 ||
          customNum > paidAmount);
      const effectiveDeduction =
        customTrimmed !== "" && !customInvalid ? customNum : defaultDeduction;
      const estimatedRefund = Math.max(0, paidAmount - effectiveDeduction);

      return (
        <section
          className="new-booking-page booking-view-page"
          aria-labelledby="cancel-request-heading"
        >
          <header className="booking-view-header">
            <div className="new-booking-title-group">
              <button
                type="button"
                className="new-booking-back-btn"
                aria-label="Back to booking details"
                onClick={() => setDetailSubView("overview")}
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <div>
                <h1 id="cancel-request-heading">Request cancellation</h1>
                <p className="new-booking-subtitle">
                  {booking.pnr} · {packageTitle}
                </p>
              </div>
            </div>
          </header>

          <form
            className="places-step-layout booking-view-layout"
            onSubmit={(event) => void submitCancelRequest(event)}
          >
            <div className="booking-view-main">
              <div className="booking-view-card cancel-req-card">
                <div className="traveller-field-group">
                  <label htmlFor="cancel-req-reason">Reason</label>
                  <CustomSelect
                    id="cancel-req-reason"
                    value={cancelReasonPreset}
                    onChange={(event) =>
                      setCancelReasonPreset(event.target.value)
                    }
                  >
                    {CANCELLATION_REASONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <div className="traveller-field-group">
                  <label htmlFor="cancel-req-details">
                    Additional details <span>(optional)</span>
                  </label>
                  <textarea
                    id="cancel-req-details"
                    rows={3}
                    placeholder="Add any details for review"
                    value={cancelDetails}
                    onChange={(event) => {
                      setCancelDetails(event.target.value);
                      setCancelRequestError("");
                    }}
                  />
                </div>

                <div className="balance-pay-method-group">
                  <span className="balance-pay-label">Refund method</span>
                  <div className="balance-pay-methods">
                    {(
                      [
                        { id: "CASH", label: "Cash" },
                        { id: "UPI", label: "UPI" },
                        { id: "BANK_TRANSFER", label: "Back to bank" },
                      ] as const
                    ).map((option) => {
                      const active = cancelRefundMethod === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={active}
                          className={`balance-pay-method-pill${active ? " is-selected" : ""}`}
                          onClick={() => setCancelRefundMethod(option.id)}
                        >
                          <PaymentMethodLogo method={option.id} />
                          <span>{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="cancel-req-charge-section">
                  <span className="balance-pay-label">Cancellation charge</span>
                  <div className="booking-info-banner">
                    <Info size={16} aria-hidden="true" />
                    <span>
                      {cancelPolicyLoading
                        ? "Fetching cancellation policy from server…"
                        : cancelPolicyPercent != null
                          ? `Current policy deduction is ${cancelPolicyPercent}% (${formatInrWhole(defaultDeduction)}). Enter a custom amount below if needed.`
                          : "Policy charge will be calculated from your saved cancellation tiers. Enter a custom amount below if needed."}
                    </span>
                  </div>

                  <div className="traveller-field-group">
                    <label htmlFor="cancel-req-deduction">
                      Deduction amount ₹ <span>(optional)</span>
                    </label>
                    <input
                      id="cancel-req-deduction"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={paidAmount}
                      step="0.01"
                      placeholder="Enter custom amount"
                      value={cancelCustomDeduction}
                      onChange={(event) => {
                        setCancelCustomDeduction(event.target.value);
                        setCancelRequestError("");
                      }}
                    />
                    <small className="cancel-req-helper">
                      {cancelPolicyLoading
                        ? "Loading policy amount…"
                        : `Leave blank to apply ${policyLabel} = ${formatInrWhole(defaultDeduction)}`}
                    </small>
                    {customInvalid && (
                      <p className="booking-view-modal-error" role="alert">
                        Enter an amount from ₹0 to {formatInrWhole(paidAmount)}.
                      </p>
                    )}
                  </div>
                </div>

                {cancelRequestError && (
                  <p className="booking-view-modal-error" role="alert">
                    {cancelRequestError}
                  </p>
                )}
              </div>

              <div className="booking-info-banner" role="note">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>
                  Refund is issued only after finance approval. Submitting sends
                  a cancellation request.
                </span>
              </div>
            </div>

            <aside
              className="places-summary-card cancel-req-summary"
              aria-label="Estimated refund"
            >
              <h2>Estimated refund</h2>
              <dl className="payment-summary-rows">
                <div>
                  <dt>Total paid</dt>
                  <dd>{formatInrWhole(paidAmount)}</dd>
                </div>
                <div>
                  <dt>
                    Deduction (
                    {customTrimmed !== "" && !customInvalid
                      ? "custom"
                      : cancelPolicyPercent != null
                        ? `${cancelPolicyPercent}% policy`
                        : policyLabel}
                    )
                  </dt>
                  <dd>− {formatInrWhole(effectiveDeduction)}</dd>
                </div>
                <div className="payment-summary-due">
                  <dt>Refund</dt>
                  <dd>{formatInrWhole(estimatedRefund)}</dd>
                </div>
              </dl>

              <div className="booking-view-action-stack">
                <button
                  type="submit"
                  className="places-next-cta"
                  disabled={saving || customInvalid}
                >
                  <Undo2 size={15} aria-hidden="true" />
                  <span>
                    {saving ? "Sending…" : "Send cancellation request"}
                  </span>
                </button>
                <button
                  type="button"
                  className="places-back-cta"
                  disabled={saving}
                  onClick={() => setDetailSubView("overview")}
                >
                  Keep booking
                </button>
              </div>
            </aside>
          </form>
        </section>
      );
    }
    const shortDate = formatShortTripDate(booking);
    const leadPassenger = booking.passengers[0];
    const leadName = leadPassenger
      ? [leadPassenger.firstName, leadPassenger.lastName]
          .filter(Boolean)
          .join(" ") || "Not recorded"
      : "Not recorded";
    const leadPhone = formatDisplayPhone(leadPassenger?.phone);
    const pickupText = formatPickupSummary(booking);
    const searchQuery = travellerSearch.trim().toLowerCase();
    const filteredPassengers = searchQuery
      ? booking.passengers.filter((p, index) => {
          const fullName = [p.firstName, p.lastName]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          const cat = shortCategoryLabel(
            p.tourCategoryLabel ?? booking.tourCategoryLabel,
          ).toLowerCase();
          const doc = formatIdProof(
            p.documentType,
            p.documentReference,
          ).toLowerCase();
          return (
            fullName.includes(searchQuery) ||
            cat.includes(searchQuery) ||
            doc.includes(searchQuery) ||
            String(p.age).includes(searchQuery) ||
            `traveller ${index + 1}`.includes(searchQuery)
          );
        })
      : booking.passengers;

    const historyEvents: { id: string; text: string }[] = [];
    if (booking.createdAt) {
      const ts = formatHistoryTimestamp(booking.createdAt);
      historyEvents.push({
        id: "created",
        text: ts ? `Booking created · ${ts}` : "Booking created",
      });
    }
    for (const [idx, payment] of (booking.payments ?? []).entries()) {
      const ts = formatHistoryTimestamp(payment.receivedAt);
      const amtText = formatInrWhole(Number(payment.amount ?? 0));
      const methodLabel = payment.method
        ? ` (${formatMethod(payment.method)})`
        : "";
      historyEvents.push({
        id: `payment-${payment.id ?? idx}`,
        text: ts
          ? `Payment received ${amtText}${methodLabel} · ${ts}`
          : `Payment received ${amtText}${methodLabel}`,
      });
    }
    historyEvents.push({
      id: "ticket",
      text: `Ticket issued · PNR ${booking.pnr}`,
    });
    if (booking.cancellationRequest) {
      const ts = formatHistoryTimestamp(booking.cancellationRequest.createdAt);
      historyEvents.push({
        id: "cancel-req",
        text: ts ? `Cancellation requested · ${ts}` : "Cancellation requested",
      });
    }
    if (booking.cancellation) {
      const ts = formatHistoryTimestamp(booking.cancellation.cancelledAt);
      const feeNum = Number(
        booking.cancellation.feeAmount ?? booking.cancellationFee ?? 0,
      );
      const feeText =
        feeNum > 0 ? ` (Deduction ${formatInrWhole(feeNum)})` : "";
      historyEvents.push({
        id: "cancelled",
        text: ts
          ? `Booking cancelled${feeText} · ${ts}`
          : `Booking cancelled${feeText}`,
      });
    }
    for (const [idx, refund] of (booking.refunds ?? []).entries()) {
      const ts = formatHistoryTimestamp(refund.refundedAt);
      const amtText = formatInrWhole(Number(refund.amount ?? 0));
      const methodLabel = refund.method
        ? ` (${formatMethod(refund.method)})`
        : "";
      const feeNum = Number(booking.cancellationFee ?? 0);
      const deductionText =
        feeNum > 0 ? ` (Deduction ${formatInrWhole(feeNum)})` : "";
      historyEvents.push({
        id: `refund-${refund.id ?? idx}`,
        text: ts
          ? `Refund recorded ${amtText}${methodLabel}${deductionText} · ${ts}`
          : `Refund recorded ${amtText}${methodLabel}${deductionText}`,
      });
    }

    const pendingCancelRequest =
      booking.cancellationRequest?.status === "PENDING";

    return (
      <section
        className="new-booking-page booking-view-page"
        aria-labelledby="booking-view-heading"
      >
        <header className="booking-view-header">
          <div className="new-booking-title-group">
            <Link
              href="/dashboard/bookings"
              className="new-booking-back-btn"
              aria-label="Back to bookings"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </Link>
            <div>
              <h1 id="booking-view-heading">{booking.pnr}</h1>
              <p className="new-booking-subtitle">
                {packageTitle}
                {shortDate ? ` · ${shortDate}` : ""}
              </p>
            </div>
          </div>

          <div className="booking-view-badges">
            {booking.deletedAt ? (
              <span className="ticket-status-pill is-cancelled">Deleted</span>
            ) : ticketCancelled ? (
              <button
                type="button"
                className="ticket-status-pill is-cancelled booking-view-status-btn"
                onClick={() => setDetailModal("cancellation")}
                title={t("View cancellation details")}
              >
                <span>Cancelled</span>
                <CircleHelp size={13} aria-hidden="true" />
              </button>
            ) : (
              <span className="ticket-status-pill is-confirmed">Confirmed</span>
            )}
            {!booking.deletedAt &&
              booking.status === "CONFIRMED" &&
              pendingCancelRequest && (
                <span className="booking-view-balance-pill">
                  Cancel requested
                </span>
              )}
            {!booking.deletedAt && !ticketCancelled && balanceDue > 0 && (
              <span className="booking-view-balance-pill">
                Balance {formatInrWhole(balanceDue)}
              </span>
            )}
          </div>
        </header>

        {booking.deletedAt && (
          <p className="state-message state-error" role="status">
            This booking was deleted on{" "}
            {new Date(booking.deletedAt).toLocaleDateString()}.
          </p>
        )}

        {error && (
          <p className="state-message state-error" role="alert">
            {t(error)}
          </p>
        )}

        <div className="places-step-layout booking-view-layout">
          <div className="booking-view-main">
            <section
              className="booking-view-card"
              aria-label="Booking overview"
            >
              <dl className="booking-view-overview-grid">
                <div>
                  <dt>Customer</dt>
                  <dd>{leadName}</dd>
                </div>
                <div>
                  <dt>Mobile</dt>
                  <dd>{leadPhone}</dd>
                </div>
                <div>
                  <dt>Pickup</dt>
                  <dd>{pickupText}</dd>
                </div>
                <div>
                  <dt>Travellers</dt>
                  <dd>{booking.passengers.length}</dd>
                </div>
              </dl>
            </section>

            <section
              className="booking-view-card"
              aria-labelledby="booking-view-travellers-title"
            >
              <div className="booking-view-card-head">
                <h2 id="booking-view-travellers-title">Traveller details</h2>
                <div className="booking-view-traveller-tools">
                  <button
                    type="button"
                    className={`booking-view-icon-btn${travellerSearchOpen ? " is-active" : ""}`}
                    aria-label="Search travellers"
                    aria-pressed={travellerSearchOpen}
                    onClick={() => {
                      setTravellerSearchOpen((prev) => {
                        if (prev) setTravellerSearch("");
                        return !prev;
                      });
                    }}
                  >
                    <Search size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="booking-view-download-btn"
                    onClick={() =>
                      downloadTravellersCsv(booking, filteredPassengers)
                    }
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              {travellerSearchOpen && (
                <div className="booking-view-search-bar">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Filter travellers"
                    placeholder="Search by name, category, or ID proof…"
                    value={travellerSearch}
                    onChange={(event) => setTravellerSearch(event.target.value)}
                    autoFocus
                  />
                  {travellerSearch && (
                    <button
                      type="button"
                      className="booking-view-search-clear"
                      aria-label="Clear traveller search"
                      onClick={() => setTravellerSearch("")}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <div className="review-table-scroll">
                <table className="review-travellers-table booking-view-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Age</th>
                      <th scope="col">Gender</th>
                      <th scope="col">Category</th>
                      <th scope="col">ID proof</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPassengers.length > 0 ? (
                      filteredPassengers.map((p, index) => {
                        const fullName =
                          [p.firstName, p.lastName].filter(Boolean).join(" ") ||
                          `Traveller ${index + 1}`;
                        return (
                          <tr key={p.id ?? index}>
                            <td className="review-cell-name">{fullName}</td>
                            <td data-label="Age">
                              {Number.isInteger(p.age) ? p.age : "—"}
                            </td>
                            <td data-label="Gender">
                              {formatGenderLabel(p.gender)}
                            </td>
                            <td data-label="Category">
                              {shortCategoryLabel(
                                p.tourCategoryLabel ??
                                  booking.tourCategoryLabel,
                              )}
                            </td>
                            <td data-label="ID proof">
                              {formatIdProof(
                                p.documentType,
                                p.documentReference,
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} className="booking-view-table-empty">
                          No matching travellers found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              className="booking-view-card"
              aria-labelledby="booking-view-history-title"
            >
              <div className="booking-view-card-head">
                <h2 id="booking-view-history-title">History</h2>
              </div>
              <ul className="booking-view-history-list">
                {historyEvents.map((item) => (
                  <li key={item.id}>
                    <span
                      className="booking-view-history-icon"
                      aria-hidden="true"
                    >
                      <Check size={13} strokeWidth={2.6} />
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside
            className="booking-view-sidebar"
            aria-label="Payment and actions"
          >
            <section
              className="places-summary-card booking-view-summary-card"
              aria-labelledby="booking-view-payment-heading"
            >
              <div className="booking-view-summary-head">
                <h2 id="booking-view-payment-heading">Payment summary</h2>
              </div>
              <dl className="payment-summary-rows">
                <div>
                  <dt>Total</dt>
                  <dd>{formatInrWhole(totalAmountNum)}</dd>
                </div>
                <div>
                  <dt>
                    {(booking.payments ?? []).length === 1 ? (
                      <>
                        Received{" "}
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            color: "var(--muted, #6b7280)",
                          }}
                        >
                          {[
                            booking.payments![0]?.method
                              ? `(${formatMethod(booking.payments![0].method)})`
                              : "",
                            formatHistoryTimestamp(
                              booking.payments![0]?.receivedAt,
                            ),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </>
                    ) : (
                      <>
                        <div>Received</div>
                        {(booking.payments ?? []).length > 1 && (
                          <div
                            style={{
                              marginTop: 4,
                              fontSize: 12,
                              fontWeight: 500,
                              color: "var(--muted, #6b7280)",
                              display: "grid",
                              gap: 2,
                            }}
                          >
                            {(booking.payments ?? []).map((payment, idx) => {
                              const ts = formatHistoryTimestamp(
                                payment.receivedAt,
                              );
                              const methodLabel = payment.method
                                ? `(${formatMethod(payment.method)})`
                                : "";
                              const meta = [
                                formatInrWhole(Number(payment.amount ?? 0)),
                                methodLabel,
                                ts,
                              ]
                                .filter(Boolean)
                                .join(" · ");
                              return <div key={payment.id ?? idx}>{meta}</div>;
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </dt>
                  <dd>{formatInrWhole(paidAmount)}</dd>
                </div>
                {booking.status === "CANCELLED" || refundedAmount > 0 ? (
                  <>
                    <div>
                      <dt>Cancellation charge</dt>
                      <dd>
                        {formatInrWhole(
                          Number(
                            booking.cancellation?.feeAmount ??
                              booking.cancellationFee ??
                              0,
                          ),
                        )}
                      </dd>
                    </div>
                    <div className="payment-summary-due">
                      <dt>
                        {(booking.refunds ?? []).length === 1 ? (
                          <>
                            Refunded{" "}
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 500,
                                color: "var(--muted, #6b7280)",
                              }}
                            >
                              {[
                                booking.refunds![0]?.method
                                  ? `(${formatMethod(booking.refunds![0].method)})`
                                  : "",
                                formatHistoryTimestamp(
                                  booking.refunds![0]?.refundedAt,
                                ),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </>
                        ) : (
                          <>
                            <div>Refunded</div>
                            {(booking.refunds ?? []).length > 1 && (
                              <div
                                style={{
                                  marginTop: 4,
                                  fontSize: 12,
                                  fontWeight: 500,
                                  color: "var(--muted, #6b7280)",
                                  display: "grid",
                                  gap: 2,
                                }}
                              >
                                {(booking.refunds ?? []).map((refund, idx) => {
                                  const ts = formatHistoryTimestamp(
                                    refund.refundedAt,
                                  );
                                  const methodLabel = refund.method
                                    ? `(${formatMethod(refund.method)})`
                                    : "";
                                  const meta = [
                                    formatInrWhole(Number(refund.amount ?? 0)),
                                    methodLabel,
                                    ts,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ");
                                  return (
                                    <div key={refund.id ?? idx}>{meta}</div>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </dt>
                      <dd>{formatInrWhole(refundedAmount)}</dd>
                    </div>
                    {refundableRemaining > 0 && (
                      <div>
                        <dt>Refund pending</dt>
                        <dd>{formatInrWhole(refundableRemaining)}</dd>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="payment-summary-due">
                    <dt>Balance due</dt>
                    <dd>{formatInrWhole(balanceDue)}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section
              className="places-summary-card booking-view-actions-card"
              aria-labelledby="booking-view-actions-heading"
            >
              <h2 id="booking-view-actions-heading">What&apos;s next?</h2>
              <div className="booking-view-action-stack">
                <button
                  type="button"
                  className="places-next-cta"
                  onClick={() => setDetailSubView("ticket")}
                >
                  <Ticket size={16} aria-hidden="true" />
                  <span>View / download ticket</span>
                </button>

                {booking.status === "CONFIRMED" &&
                  balanceDue > 0 &&
                  can("finance:payment") && (
                    <button
                      type="button"
                      className="payment-confirm-cta"
                      onClick={openBalancePaymentView}
                    >
                      <Banknote size={16} aria-hidden="true" />
                      <span>Record balance payment</span>
                    </button>
                  )}

                {booking.status === "CANCELLED" &&
                  refundableRemaining > 0 &&
                  can("finance:refund") && (
                    <button
                      type="button"
                      className="payment-confirm-cta"
                      onClick={openRefundModal}
                    >
                      <Banknote size={16} aria-hidden="true" />
                      <span>Record refund</span>
                    </button>
                  )}

                {booking.status === "CONFIRMED" && !can("finance:cancel") && (
                  <button
                    type="button"
                    className="booking-view-cancel-outline-btn"
                    disabled={pendingCancelRequest || departurePassed}
                    title={
                      departurePassed ? "Travel date has passed" : undefined
                    }
                    onClick={openCancelRequestView}
                  >
                    <Undo2 size={15} aria-hidden="true" />
                    <span>
                      {pendingCancelRequest
                        ? "Cancellation requested"
                        : "Request cancellation"}
                    </span>
                  </button>
                )}

                {booking.status === "CONFIRMED" && can("finance:cancel") && (
                  <button
                    type="button"
                    className="booking-view-direct-cancel-btn"
                    disabled={cancelLoading || departurePassed}
                    title={
                      departurePassed ? "Travel date has passed" : undefined
                    }
                    onClick={() => void openCancellation()}
                  >
                    {cancelLoading ? "Loading cancellation…" : "Cancel booking"}
                  </button>
                )}
              </div>
            </section>
          </aside>
        </div>

        {sharedDialogs}
      </section>
    );
  }

  return (
    <RecordPage
      title={`Manage booking ${pnr}`}
      description={
        ticketCancelled
          ? "Cancelled · This ticket is not valid for travel."
          : "Passenger ticket, journey details and booking status."
      }
      backHref={href}
      backLabel="Back to details"
      eyebrow="Booking details"
      summary={
        booking
          ? [
              {
                label: "Total",
                value: (
                  <span className="booking-summary-content">
                    <ReceiptText size={19} aria-hidden="true" />
                    <strong>{bookingMoney(Number(booking.totalAmount))}</strong>
                    <small>View fare details</small>
                  </span>
                ),
                onClick: () => setDetailModal("price"),
                className: "booking-summary-total",
              },
              {
                label: "Passengers",
                value: (
                  <span className="booking-summary-content">
                    <UsersRound size={19} aria-hidden="true" />
                    <strong>{booking.passengers.length}</strong>
                    <small>View passenger details</small>
                  </span>
                ),
                onClick: () => setDetailModal("passengers"),
                className: "booking-summary-passengers",
              },
              {
                label: "Travel date",
                value: new Date(booking.trip.travelDate).toLocaleDateString(
                  locale,
                  { timeZone: "UTC" },
                ),
              },
              {
                label: "Tour package",
                value: booking.trip.tripCode,
                href: `/dashboard/tours/${booking.trip.id}`,
              },
            ]
          : undefined
      }
      actions={
        booking && (
          <>
            {ticketCancelled ? (
              <button
                type="button"
                className="badge booking-status-cancelled"
                onClick={() => setDetailModal("cancellation")}
                title={t("View cancellation details")}
                aria-label={t(
                  "Cancelled booking. Click to view cancellation details.",
                )}
              >
                <span>CANCELLED</span>
                <CircleHelp size={14} aria-hidden="true" />
              </button>
            ) : (
              <Badge>{booking.status}</Badge>
            )}
            <EditRecordLink href={`${href}/edit`} />
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShareOpen(true)}
              title="Share ticket via WhatsApp or copy details"
            >
              <Share2 size={16} />
              {t("Share")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDetailSubView("ticket");
                router.push(href);
              }}
            >
              <Ticket size={16} />
              {t("View ticket")}
            </Button>
          </>
        )
      }
    >
      {sharedDialogs}
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}
      {loading ? (
        <RecordSkeleton />
      ) : (
        booking && (
          <>
            <RecordSection title="Journey">
              <RecordFields
                fields={[
                  { label: "PNR", value: booking.pnr },
                  {
                    label: "Tour package",
                    value: (
                      <Link
                        className="text-link"
                        href={`/dashboard/tours/${booking.trip.id}`}
                      >
                        {booking.trip.tripCode}
                      </Link>
                    ),
                  },
                  {
                    label: "Route",
                    value: `${booking.trip.route.source} → ${booking.trip.route.destination}`,
                  },
                  {
                    label: "Travel date",
                    value: new Date(booking.trip.travelDate).toLocaleDateString(
                      locale,
                    ),
                  },
                  {
                    label: "Total",
                    value: `${booking.currency} ${Number(booking.totalAmount).toLocaleString(locale)}`,
                  },
                  { label: "Passengers", value: booking.passengers.length },
                ]}
              />
            </RecordSection>
            {booking.status === "CONFIRMED" && !can("finance:cancel") && (
              <RecordSection
                title="Request cancellation"
                description="Send a reason to the agency for review."
              >
                <ValidatedForm
                  className="record-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act(
                      () => requestBookingCancellation(booking.id, reason),
                      {
                        title: "Request cancellation?",
                        description: `Send a cancellation request for ${booking.pnr} to the agency for review. Your ticket remains confirmed until approval.`,
                        confirmLabel: "Request cancellation",
                      },
                    );
                  }}
                >
                  <label>
                    {t("Reason")}
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      disabled={
                        booking.cancellationRequest?.status === "PENDING"
                      }
                    />
                  </label>
                  <div className="record-form-footer">
                    <Link className="button button-secondary" href={href}>
                      {t("Cancel")}
                    </Link>
                    <Button
                      type="submit"
                      loading={saving}
                      disabled={
                        booking.cancellationRequest?.status === "PENDING"
                      }
                    >
                      <Save size={15} />
                      {t(
                        booking.cancellationRequest?.status === "PENDING"
                          ? "Cancellation pending"
                          : "Request cancellation",
                      )}
                    </Button>
                  </div>
                </ValidatedForm>
              </RecordSection>
            )}
            {((booking.status === "CONFIRMED" && can("finance:payment")) ||
              (booking.status === "CANCELLED" &&
                refundableRemaining > 0 &&
                can("finance:refund"))) && (
              <RecordSection
                title={
                  booking.status === "CANCELLED"
                    ? "Record refund"
                    : "Record payment"
                }
              >
                <ValidatedForm className="record-form" onSubmit={transaction}>
                  <div className="record-form-grid">
                    <label>
                      {t("Amount")} *
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                      />
                    </label>
                    <label>
                      {t("Method")}
                      <CustomSelect
                        value={method}
                        onChange={(event) =>
                          setMethod(event.target.value as FinanceMethod)
                        }
                      >
                        {["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"].map(
                          (value) => (
                            <option key={value} value={value}>
                              {value.replaceAll("_", " ")}
                            </option>
                          ),
                        )}
                      </CustomSelect>
                    </label>
                    <label>
                      {t("Reference")}
                      <input
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                      />
                    </label>
                  </div>
                  <Button type="submit" loading={saving}>
                    <Save size={15} />
                    {t("Save record")}
                  </Button>
                </ValidatedForm>
              </RecordSection>
            )}
            {booking.status !== "CONFIRMED" &&
              !(
                booking.status === "CANCELLED" &&
                refundableRemaining > 0 &&
                can("finance:refund")
              ) && (
                <RecordSection title="Booking status">
                  <p>{t("This ticket has no available changes.")}</p>
                </RecordSection>
              )}
          </>
        )
      )}
    </RecordPage>
  );
}
