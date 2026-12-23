export type TicketFormat = "standard" | "receipt" | "ticket" | "thermal";
type Amount = number | string | { toString(): string };
export type TicketSource = {
  pnr: string;
  status: string;
  createdAt?: string | Date;
  currency: string;
  baseFare: Amount;
  discountAmount: Amount;
  taxAmount?: Amount;
  taxRate?: Amount;
  totalAmount: Amount;
  cancellationFee?: Amount;
  customerAddress?: string | null;
  customerGstNumber?: string | null;
  coupleRoomCharge?: Amount;
  roomSharingText?: string | null;
  qrCodeDataUrl?: string | null;
  agency?: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    logoUrl?: string | null;
    brandColor?: string | null;
  };
  passengers: {
    firstName: string;
    lastName: string;
    seatName?: string | null;
    age?: number;
    gender?: string;
    phone?: string | null;
    tourCategoryLabel?: string | null;
    tourCategoryFare?: Amount | null;
  }[];
  trip: {
    status?: string;
    itinerary?: {
      place?: string | null;
      title?: string | null;
      kind?: string;
      dayNumber?: number | null;
      visitDate?: string | Date | null;
      arrivalTime?: string | Date | null;
      departureTime?: string | Date | null;
      overnight?: string | null;
      notes?: string | null;
    }[];
    tripCode: string;
    travelDate: string | Date;
    returnDate?: string | Date | null;
    departureTime?: string | Date | null;
    arrivalTime?: string | Date | null;
    route: { name?: string; source: string; destination: string };
    bus?: {
      busNumber: string;
      registrationNumber?: string | null;
      busType?: string;
      climate?: string | null;
      layoutType?: string | null;
      seatLayout?: string | null;
      operatorName?: string | null;
    } | null;
  };
  payments?: { amount: Amount; method?: string | null }[];
  paidAmount?: Amount;
  refunds?: { amount: Amount }[];
};
export type TicketDocument = ReturnType<typeof createTicketDocument>;
export const ticketFormats: Record<
  TicketFormat,
  {
    label: string;
    description: string;
    widthMm: number;
    heightMm: number;
    marginMm: number;
  }
> = {
  receipt: {
    label: "Billing Receipt",
    description: "A4 billing receipt & ticket PDF in your selected language.",
    widthMm: 210,
    heightMm: 297,
    marginMm: 10,
  },
  standard: {
    label: "Standard A4",
    description: "Full-size ticket with complete journey and fare details.",
    widthMm: 210,
    heightMm: 297,
    marginMm: 12,
  },
  ticket: {
    label: "Compact ticket",
    description: "Landscape A5 ticket for a compact boarding pass.",
    widthMm: 210,
    heightMm: 148,
    marginMm: 7,
  },
  thermal: {
    label: "Thermal receipt",
    description: "80 mm receipt with a clean, ink-friendly layout.",
    widthMm: 80,
    heightMm: 297,
    marginMm: 4,
  },
};
export function escapeTicketHtml(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
export function safeHttpUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
const amount = (value?: Amount) => {
  const number = Number(value?.toString() ?? 0);
  return Number.isFinite(number) ? number : 0;
};
const dateString = (value?: Date | string | null) =>
  value ? new Date(value).toISOString() : undefined;
function tourDay(start: string, visit?: string | null) {
  if (!visit) return 1;
  const day = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));
    const number = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    return Date.UTC(number("year"), number("month") - 1, number("day"));
  };
  return Math.max(1, Math.round((day(visit) - day(start)) / 86400000) + 1);
}
export function createTicketDocument(source: TicketSource) {
  const offsetTime = (offset?: number | null) =>
    offset == null
      ? undefined
      : new Date(
          new Date(
            source.trip.departureTime ?? source.trip.travelDate,
          ).getTime() +
            offset * 60_000,
        ).toISOString();
  return {
    pnr: source.pnr,
    status:
      source.status === "CANCELLED" || source.trip.status === "CANCELLED"
        ? "CANCELLED"
        : source.status,
    issuedAt: dateString(source.createdAt),
    currency: source.currency,
    agency: {
      name:
        source.agency?.name ??
        source.trip.bus?.operatorName ??
        "A-One Transport",
      email: source.agency?.email,
      phone: source.agency?.phone,
      address: [
        source.agency?.address,
        source.agency?.city,
        source.agency?.state,
      ]
        .filter(Boolean)
        .join(", "),
      logoUrl: safeHttpUrl(source.agency?.logoUrl),
      brandColor: /^#[0-9a-f]{6}$/i.test(source.agency?.brandColor ?? "")
        ? source.agency!.brandColor!
        : "#c62828",
    },
    journey: {
      ...source.trip.route,
      ...source.trip.bus,
      type: "TOUR" as const,
      itinerary: (source.trip.itinerary ?? []).map((stop) => ({
        ...stop,
        arrivalTime: dateString(stop.arrivalTime),
        departureTime: dateString(stop.departureTime),
      })),
      tripCode: source.trip.tripCode,
      travelDate: dateString(source.trip.travelDate)!,
      returnDate: dateString(source.trip.returnDate),
      departureTime: dateString(
        source.trip.departureTime ?? source.trip.travelDate,
      )!,
      arrivalTime: dateString(source.trip.arrivalTime),
    },
    boarding: {
      name: source.trip.route.source,
      city: undefined as string | null | undefined,
      address: undefined as string | null | undefined,
      time: offsetTime(undefined),
    },
    dropOff: {
      name: source.trip.route.destination,
      city: undefined as string | null | undefined,
      address: undefined as string | null | undefined,
      time: offsetTime(undefined),
    },
    passengers: source.passengers.map((p) => ({
      name: `${p.firstName} ${p.lastName}`.trim(),
      seat: p.seatName ?? undefined,
      age: p.age,
      gender: p.gender,
      phone: p.phone,
      categoryLabel: p.tourCategoryLabel ?? undefined,
      categoryFare:
        p.tourCategoryFare != null ? amount(p.tourCategoryFare) : undefined,
    })),
    customer: {
      address: source.customerAddress ?? undefined,
      gstNumber: source.customerGstNumber ?? undefined,
      roomSharingText: source.roomSharingText ?? undefined,
      qrCodeDataUrl:
        safeHttpUrl(source.qrCodeDataUrl) ??
        (source.qrCodeDataUrl?.startsWith("data:image/")
          ? source.qrCodeDataUrl
          : undefined),
    },
    paymentMethods: Array.from(
      new Set(
        (source.payments ?? [])
          .map((p) => p.method?.toUpperCase())
          .filter((m): m is string => Boolean(m)),
      ),
    ),
    fare: {
      base: amount(source.baseFare),
      discount: amount(source.discountAmount),
      tax: amount(source.taxAmount),
      taxRate: source.taxRate != null ? amount(source.taxRate) : undefined,
      coupleRoomCharge: amount(source.coupleRoomCharge),
      total: amount(source.totalAmount),
      paid:
        source.payments && source.payments.length > 0
          ? source.payments.reduce((sum, p) => sum + amount(p.amount), 0)
          : source.paidAmount != null
            ? amount(source.paidAmount)
            : source.payments
              ? 0
              : undefined,
      refunded: source.refunds
        ? source.refunds.reduce((sum, p) => sum + amount(p.amount), 0)
        : undefined,
      cancellationFee: amount(source.cancellationFee),
    },
  };
}
export function ticketMoney(
  ticket: TicketDocument,
  value: number,
  locale = "en-IN",
) {
  return `${ticket.currency} ${(value === 0 ? 0 : value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export function ticketDate(
  value: string | undefined,
  locale = "en-IN",
  time = false,
) {
  if (!value) return "—";
  return new Date(value).toLocaleString(
    locale,
    time
      ? {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Kolkata",
        }
      : { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  );
}
function ticketArrival(
  value: string | undefined,
  locale = "en-IN",
  translate: (key: string) => string = (key) => key,
) {
  return value
    ? `${ticketDate(value, locale, true)} IST`
    : translate("Arrival time to be confirmed");
}
export function renderTicketText(ticket: TicketDocument) {
  const j = ticket.journey;
  const money = (v: number) => ticketMoney(ticket, v);
  return [
    `${ticket.agency.name} — ${ticket.status === "CANCELLED" ? "Booking cancelled" : ticket.journey.type === "TOUR" ? "Tour confirmation" : "Bus e-ticket"}`,
    `PNR: ${ticket.pnr} · Status: ${ticket.status}`,
    `${j.source} → ${j.destination}`,
    `Travel date: ${ticketDate(j.travelDate)}`,
    ...(j.type === "TOUR"
      ? [
          `Tour dates: ${ticketDate(j.travelDate)}${j.returnDate ? ` – ${ticketDate(j.returnDate)}` : ""}`,
        ]
      : [
          `Departure: ${ticketDate(j.departureTime, "en-IN", true)} IST`,
          `Arrival: ${ticketArrival(j.arrivalTime)}`,
        ]),
    ...(j.type === "TOUR"
      ? []
      : [
          `Bus: ${j.busNumber}${j.registrationNumber ? ` (${j.registrationNumber})` : ""} · ${j.busType?.replaceAll("_", " ") ?? ""}`,
        ]),
    `Trip: ${j.tripCode}`,
    ...(j.type === "TOUR"
      ? j.itinerary.map(
          (stop, index) =>
            `Day ${stop.dayNumber ?? (stop.visitDate ? tourDay(j.travelDate, dateString(stop.visitDate)) : index + 1)} · ${stop.title || stop.place || stop.kind || "Schedule item"}${stop.visitDate ? ` · ${ticketDate(dateString(stop.visitDate))}` : ""}${stop.arrivalTime ? ` · Arrive ${ticketDate(stop.arrivalTime, "en-IN", true)}` : ""}${stop.departureTime ? ` · Depart ${ticketDate(stop.departureTime, "en-IN", true)}` : ""}${stop.notes ? ` · ${stop.notes}` : ""}`,
        )
      : [
          `Boarding: ${ticket.boarding.name}${ticket.boarding.address ? `, ${ticket.boarding.address}` : ""}`,
          `Drop-off: ${ticket.dropOff.name}${ticket.dropOff.address ? `, ${ticket.dropOff.address}` : ""}`,
        ]),
    ...ticket.passengers.map(
      (p) =>
        `${p.name}${p.seat ? ` · Seat ${p.seat}` : ""}${p.age != null ? ` · Age ${p.age}` : ""}`,
    ),
    `Base fare: ${money(ticket.fare.base)} · Discount: ${money(ticket.fare.discount)} · Tax: ${money(ticket.fare.tax)}`,
    `Booking total: ${money(ticket.fare.total)}`,
    ...(ticket.fare.paid == null
      ? []
      : [`Payments recorded: ${money(ticket.fare.paid)}`]),
    ...(ticket.status === "CANCELLED"
      ? [
          `Cancellation fee: ${money(ticket.fare.cancellationFee)}`,
          `Refunds recorded: ${money(ticket.fare.refunded ?? 0)}`,
          "This cancelled ticket is not valid for travel. Contact the agency for refund assistance.",
        ]
      : [
          j.type === "TOUR"
            ? "Keep this confirmation and a valid ID for your tour."
            : "Present this PNR and a valid ID at boarding. Please arrive 20 minutes before your boarding time.",
        ]),
    `Agency support: ${[ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || "Contact your booking agency"}`,
  ].join("\n");
}
type ReceiptLocale = "en" | "hi" | "gu";
const LOCALE_DIGITS: Record<ReceiptLocale, string[]> = {
  en: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
  hi: ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"],
  gu: ["૦", "૧", "૨", "૩", "૪", "૫", "૬", "૭", "૮", "૯"],
};
function resolveReceiptLocale(locale = "en-IN"): ReceiptLocale {
  const code = locale.toLowerCase().split("-")[0];
  if (code === "gu") return "gu";
  if (code === "hi") return "hi";
  return "en";
}
function toLocalizedDigits(value: number, lang: ReceiptLocale): string {
  if (lang === "en") return String(value);
  const digits = LOCALE_DIGITS[lang];
  return String(value)
    .split("")
    .map((ch) => digits[Number(ch)] ?? ch)
    .join("");
}
const RECEIPT_COPY: Record<
  ReceiptLocale,
  {
    badge: string;
    receiptNo: string;
    date: string;
    tour: string;
    departureDate: string;
    time: string;
    morning: string;
    afternoon: string;
    evening: string;
    customerName: string;
    gstNo: string;
    address: string;
    mobile: string;
    srNo: string;
    passengerDetails: string;
    ageYears: string;
    seatPrefix: string;
    busType: string;
    ticketRate: string;
    totalSeats: string;
    totalAmountCol: string;
    sleeper2x2: string;
    seating2x2: string;
    seating3x2: string;
    upperSofa: string;
    lowerSofa: string;
    fullSeat: string;
    halfSeat: string;
    withoutSeat: string;
    seatNos: string;
    betweenPersons: string;
    roomSuffix: string;
    termsTitle: string;
    termsBody: string;
    advanceWords: string;
    cash: string;
    cheque: string;
    customerSign: string;
    receiverSign: string;
    coupleRoom: string;
    amountRs: string;
    totalRs: string;
    advanceRs: string;
    balanceRs: string;
    cancelledBanner: string;
  }
> = {
  en: {
    badge: "RECEIPT",
    receiptNo: "Receipt No. :",
    date: "Date :",
    tour: "Tour",
    departureDate: "Departure Date",
    time: "Time :",
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    customerName: "Mr. / Mrs.",
    gstNo: "GST No. :",
    address: "Address",
    mobile: "Mob. :",
    srNo: "Sr.",
    passengerDetails: "Passenger Details",
    ageYears: "Age (Yrs)",
    seatPrefix: "Seat",
    busType: "Bus Type",
    ticketRate: "Ticket Rate",
    totalSeats: "Total Seats",
    totalAmountCol: "Total Amount Rs.",
    sleeper2x2: "1. 2 x 2 Sleeper",
    seating2x2: "2. 2 x 2 Seating",
    seating3x2: "3. 3 x 2 Seating",
    upperSofa: "Upper Sofa Rs.",
    lowerSofa: "Lower Sofa Rs.",
    fullSeat: "Full Seat Rs.",
    halfSeat: "Half Seat Rs.",
    withoutSeat: "(Without Seat)",
    seatNos: "Seat No. :",
    betweenPersons: "persons will share",
    roomSuffix: "room.",
    termsTitle: "Terms & Condition :",
    termsBody:
      "◆ I/We have read and accepted the terms printed overleaf, and this ticket is booked accordingly. ◆ The operator reserves the right to change the tour departure date. ◆ Subject to Vadodara Jurisdiction.",
    advanceWords: "Advance Amount in Words Rs.",
    cash: "Cash",
    cheque: "Cheque",
    customerSign: "Customer Signature",
    receiverSign: "Receiver Signature",
    coupleRoom: "Couple Room Charge",
    amountRs: "Amount Rs.",
    totalRs: "Total Amount Rs.",
    advanceRs: "Advance Rs.",
    balanceRs: "Balance Rs.",
    cancelledBanner: "CANCELLED TICKET — NOT VALID FOR TRAVEL",
  },
  hi: {
    badge: "रसीद",
    receiptNo: "रसीद नं. :",
    date: "दिनांक :",
    tour: "यात्रा",
    departureDate: "यात्रा प्रस्थान तिथि",
    time: "समय :",
    morning: "सुबह",
    afternoon: "दोपहर",
    evening: "शाम",
    customerName: "श्री / श्रीमती",
    gstNo: "GST No. :",
    address: "पता",
    mobile: "मो. :",
    srNo: "क्र.",
    passengerDetails: "यात्रियों का विवरण",
    ageYears: "आयु (वर्ष)",
    seatPrefix: "सीट",
    busType: "बस का प्रकार",
    ticketRate: "टिकट दर",
    totalSeats: "कुल सीट",
    totalAmountCol: "कुल राशि रु.",
    sleeper2x2: "1. 2 x 2 स्लीपर",
    seating2x2: "2. 2 x 2 सीटिंग",
    seating3x2: "3. 3 x 2 सीटिंग",
    upperSofa: "ऊपर का सोफा रु.",
    lowerSofa: "नीचे का सोफा रु.",
    fullSeat: "पूरी सीट रु.",
    halfSeat: "आधी सीट रु.",
    withoutSeat: "(बिना सीट)",
    seatNos: "सीट नं. :",
    betweenPersons: "व्यक्तियों के बीच",
    roomSuffix: "कमरा मिलेगा।",
    termsTitle: "नियम एवं शर्तें :",
    termsBody:
      "◆ पीछे छपे नियम मैंने/हमने पढ़ लिए हैं और मुझे/हमें स्वीकार हैं। इसके अनुसार यह टिकट बुक की गई है। ◆ यात्रा प्रस्थान की तिथि में परिवर्तन करने का अधिकार संचालक का रहेगा। ◆ वडोदरा न्यायालय के अधीन।",
    advanceWords: "अंके अग्रिम राशि रु.",
    cash: "नकद",
    cheque: "चेक",
    customerSign: "ग्राहक के हस्ताक्षर",
    receiverSign: "प्राप्तकर्ता के हस्ताक्षर",
    coupleRoom: "कपल रूम चार्ज",
    amountRs: "राशि रु.",
    totalRs: "कुल राशि रु.",
    advanceRs: "अग्रिम रु.",
    balanceRs: "शेष राशि रु.",
    cancelledBanner: "रद्द टिकट / CANCELLED — यात्रा के लिए मान्य नहीं",
  },
  gu: {
    badge: "પાવતી",
    receiptNo: "રસીદ નં. :",
    date: "તારીખ :",
    tour: "પ્રવાસ",
    departureDate: "પ્રવાસ ઉપડવાની તારીખ",
    time: "સમય :",
    morning: "સવારે",
    afternoon: "બપોરે",
    evening: "સાંજે",
    customerName: "શ્રી / શ્રીમતી",
    gstNo: "GST No. :",
    address: "સરનામું",
    mobile: "મો. :",
    srNo: "અનું.",
    passengerDetails: "પ્રવાસીઓની વિગત",
    ageYears: "ઉંમર વર્ષ",
    seatPrefix: "સીટ",
    busType: "બસનો પ્રકાર",
    ticketRate: "ટીકીટ દર",
    totalSeats: "કુલ સીટ",
    totalAmountCol: "ટોટલ રકમ રૂા.",
    sleeper2x2: "1. 2 x 2 સ્લીપર",
    seating2x2: "2. 2 x 2 સીટીંગ",
    seating3x2: "3. 3 x 2 સીટીંગ",
    upperSofa: "ઉપરનો સોફા રૂા.",
    lowerSofa: "નીચેનો સોફા રૂા.",
    fullSeat: "આખી સીટ રૂા.",
    halfSeat: "અડધી સીટ રૂા.",
    withoutSeat: "(સીટ વગર)",
    seatNos: "સીટ નં. :",
    betweenPersons: "વ્યક્તિ વચ્ચે",
    roomSuffix: "રૂમ મળશે.",
    termsTitle: "Terms & Condition :",
    termsBody:
      "◆ પાછળ છાપેલા નિયમો મેં વાંચ્યા છે અને તે મને / અમોને કબુલ મંજુર છે. તે અનુસાર આ ટીકીટ બુક કરવામાં આવી છે. ◆ પ્રવાસ ઉપડવાની તારીખમાં ફેરફાર કરવાનો હક્ક સંચાલકનો રહેશે. ◆ વડોદરા કોર્ટનેઆધિને.",
    advanceWords: "અંકે એડવાન્સ રકમ રૂા.",
    cash: "રોકડા",
    cheque: "ચેક",
    customerSign: "ગ્રાહકની સહી",
    receiverSign: "નાણાં લેનારની સહી",
    coupleRoom: "કપલ રૂમનો ચાર્જ",
    amountRs: "રકમ રૂા.",
    totalRs: "કુલ રકમ રૂા.",
    advanceRs: "એડવાન્સ રૂા.",
    balanceRs: "બાકી રકમ રૂા.",
    cancelledBanner: "રદ થયેલ ટિકિટ / CANCELLED — NOT VALID FOR TRAVEL",
  },
};
function receiptDate(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}
function receiptTimeInfo(value?: string): {
  formatted: string;
  period: "morning" | "afternoon" | "evening" | null;
} {
  if (!value) return { formatted: "", period: null };
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { formatted: "", period: null };
  const parts = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? -1);
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  if (hour < 0) return { formatted: "", period: null };
  const formatted = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
  const period =
    hour >= 5 && hour < 12
      ? "morning"
      : hour >= 12 && hour < 17
        ? "afternoon"
        : "evening";
  return { formatted: hour === 0 && minute === "00" ? "" : formatted, period };
}
function numberToIndianWords(num: number): string {
  const n = Math.round(num);
  if (!Number.isFinite(n) || n <= 0) return "";
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  const twoDigits = (x: number) =>
    x < 20
      ? ones[x]
      : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ""}`;
  const threeDigits = (x: number) =>
    x >= 100
      ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${twoDigits(x % 100)}` : ""}`
      : twoDigits(x);
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(" ")} Rupees Only`;
}
const CHECKBOX_UNCHECKED_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABoAAAAaAQAAAACBMXFjAAAAKklEQVR42mP8z8BwkKGBgcGBiYGBgYFJ/v8/BgiLdsRDRiYIi/E/A8NBAEc/B3Hvt3L/AAAAAElFTkSuQmCC";
const CHECKBOX_CHECKED_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABoAAAAaAQAAAACBMXFjAAAAW0lEQVR42k3MoRHCUBRFwf13UgAdgKSMFJFyEBkUJSFi0gUSOgie+Q8RBObMqtOK1cwYyLG6Xb9swkNYhEG4iSLVD9IvJ/ncRxmes+RNGuJKTMTZ//TVsqsV6xegaBRxZNlpvQAAAABJRU5ErkJggg==";
const DEFAULT_RECEIPT_LOGO_DATA_URL =
  "data:image/png;base64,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";
const DEFAULT_RECEIPT_QR_DATA_URL =
  "data:image/png;base64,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";
function receiptAmount(value?: number): string {
  if (value == null || !Number.isFinite(value)) return "";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function renderReceiptMarkup(
  ticket: TicketDocument,
  locale = "en-IN",
  standalone = false,
): string {
  const e = escapeTicketHtml;
  const lang = resolveReceiptLocale(locale);
  const c = RECEIPT_COPY[lang];
  const j = ticket.journey;
  const cancelled = ticket.status === "CANCELLED";
  const primaryPassenger = ticket.passengers[0];
  const phones = Array.from(
    new Set(
      ticket.passengers
        .map((p) => p.phone?.trim())
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const hasSourceAndDest =
    Boolean(j.name) &&
    j.name!.toLowerCase().includes(j.source.toLowerCase()) &&
    j.name!.toLowerCase().includes(j.destination.toLowerCase());
  const routeTitle = j.name
    ? hasSourceAndDest
      ? j.name
      : `${j.name} (${j.source} - ${j.destination})`
    : `${j.source} - ${j.destination}`;
  const departTime = receiptTimeInfo(j.departureTime);
  const periodLabel = (
    key: "morning" | "afternoon" | "evening",
    guText: string,
  ) =>
    departTime.period === key
      ? `<strong class="rcpt-period-active">${guText}</strong>`
      : `<span>${guText}</span>`;
  const RECEIPT_ROWS_PER_PAGE = 8;
  const pageCount = Math.max(
    1,
    Math.ceil(ticket.passengers.length / RECEIPT_ROWS_PER_PAGE),
  );
  const buildPassengerRows = (pageIndex: number) =>
    Array.from({ length: RECEIPT_ROWS_PER_PAGE }, (_, offset) => {
      const globalIndex = pageIndex * RECEIPT_ROWS_PER_PAGE + offset;
      const p = ticket.passengers[globalIndex];
      const details = p
        ? [
            p.name,
            p.seat ? `${c.seatPrefix}: ${p.seat}` : "",
            p.categoryLabel ?? "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
      return `<tr data-ticket-block><td class="rcpt-cell rcpt-c">${toLocalizedDigits(globalIndex + 1, lang)}</td><td colspan="3" class="rcpt-cell rcpt-pax-cell">${details ? e(details) : "&nbsp;"}</td><td colspan="2" class="rcpt-cell rcpt-c">${p?.age != null ? e(String(p.age)) : "&nbsp;"}</td></tr>`;
    }).join("");

  const categoryText = ticket.passengers
    .map((p) => p.categoryLabel ?? "")
    .join(" ")
    .toUpperCase();
  const busTypeUpper =
    `${j.busType ?? ""} ${j.layoutType ?? ""} ${j.seatLayout ?? ""} ${categoryText}`.toUpperCase();
  const climateUpper = `${j.climate ?? ""} ${busTypeUpper}`.toUpperCase();
  const hasSleeperPax = ticket.passengers.some((p) =>
    /sleeper|sofa|berth|upper|lower|સ્લીપર|સોફા|स्लीपर/i.test(
      p.categoryLabel ?? "",
    ),
  );
  const hasSeaterPax = ticket.passengers.some((p) =>
    /seater|સીટીંગ|सीटिंग/i.test(p.categoryLabel ?? ""),
  );
  const isMixedBus =
    busTypeUpper.includes("SEATER_SLEEPER") || (hasSleeperPax && hasSeaterPax);
  const isSleeper = busTypeUpper.includes("SLEEPER") || hasSleeperPax;
  const is3x2 = busTypeUpper.includes("3X2") || busTypeUpper.includes("3_2");
  const is2x2Seating =
    (!isSleeper || isMixedBus) &&
    !is3x2 &&
    (busTypeUpper.includes("SEAT") || hasSeaterPax);
  const isNonAc =
    climateUpper.includes("NON_AC") ||
    climateUpper.includes("NON-AC") ||
    climateUpper.includes("NON AC");
  const isAc = !isNonAc && /\bA\.?C\.?\b|AC_|\bAC\b/.test(climateUpper);
  const chk = (on: boolean) =>
    `<img src="${on ? CHECKBOX_CHECKED_DATA_URL : CHECKBOX_UNCHECKED_DATA_URL}" alt="" width="12" height="12" style="display:block;width:12px;height:12px" />`;
  const busRowHtml = (label: string, acOn: boolean, nonAcOn: boolean) =>
    `<table role="presentation" style="border-collapse:collapse;width:auto"><tr><td style="padding:2px 6px 2px 0;vertical-align:middle;white-space:nowrap;line-height:1.25">${e(label)}</td><td style="padding:2px 4px 2px 0;vertical-align:middle;white-space:nowrap;line-height:1.25">A.C.</td><td style="padding:2px 8px 2px 0;vertical-align:middle;line-height:0">${chk(acOn)}</td><td style="padding:2px 4px 2px 0;vertical-align:middle;white-space:nowrap;line-height:1.25">Non.A/c.</td><td style="padding:2px 0;vertical-align:middle;line-height:0">${chk(nonAcOn)}</td></tr></table>`;

  const totalSeats = ticket.passengers.length;
  const netBase = Math.max(0, ticket.fare.base - ticket.fare.discount);
  const upperPax = ticket.passengers.filter((p) =>
    /upper|ઉપર/i.test(p.categoryLabel ?? ""),
  );
  const lowerPax = ticket.passengers.filter((p) =>
    /lower|નીચે/i.test(p.categoryLabel ?? ""),
  );
  const seaterPax = ticket.passengers.filter((p) =>
    /seater|સીટીંગ|सीटिंग/i.test(p.categoryLabel ?? ""),
  );
  const halfPax = ticket.passengers.filter((p) =>
    /half|without seat|અડધી/i.test(p.categoryLabel ?? ""),
  );
  const hasSplitSleeper = upperPax.length > 0 || lowerPax.length > 0;
  const sumFare = (list: typeof ticket.passengers) =>
    list.reduce((s, p) => s + (p.categoryFare ?? 0), 0);

  const sleeperUpperSeats = hasSplitSleeper ? upperPax.length : 0;
  const sleeperUpperAmt = hasSplitSleeper ? sumFare(upperPax) : 0;
  const sleeperLowerSeats = hasSplitSleeper
    ? lowerPax.length
    : isSleeper && !isMixedBus
      ? totalSeats
      : !is2x2Seating && !is3x2
        ? totalSeats
        : 0;
  const sleeperLowerAmt = hasSplitSleeper
    ? sumFare(lowerPax)
    : isSleeper && !isMixedBus
      ? netBase
      : !is2x2Seating && !is3x2
        ? netBase
        : 0;
  const seat2x2Count = is2x2Seating
    ? isMixedBus && seaterPax.length > 0
      ? seaterPax.length
      : totalSeats
    : 0;
  const seat2x2Amt = is2x2Seating
    ? isMixedBus && seaterPax.length > 0
      ? sumFare(seaterPax)
      : netBase
    : 0;
  const seat3x2FullCount = is3x2 ? Math.max(0, totalSeats - halfPax.length) : 0;
  const seat3x2HalfCount = is3x2 ? halfPax.length : 0;
  const seat3x2HalfAmt = is3x2 ? sumFare(halfPax) : 0;
  const seat3x2FullAmt = is3x2 ? Math.max(0, netBase - seat3x2HalfAmt) : 0;

  const rateCell = (amt: number, count: number) =>
    count > 0 && amt > 0 ? receiptAmount(amt / count) : "";
  const countCell = (count: number) => (count > 0 ? String(count) : "");
  const totalCell = (amt: number, count: number) =>
    count > 0 && amt > 0 ? receiptAmount(amt) : "";

  const seatNumbers = ticket.passengers
    .map((p) => p.seat)
    .filter(Boolean)
    .join(", ");
  const paid = ticket.fare.paid ?? 0;
  const balance = cancelled ? 0 : Math.max(0, ticket.fare.total - paid);
  const halfTax = ticket.fare.tax > 0 ? ticket.fare.tax / 2 : 0;
  const advanceWords =
    paid > 0 ? numberToIndianWords(paid) : "Zero Rupees Only";
  const methods = ticket.paymentMethods ?? [];
  const hasCash = methods.includes("CASH");
  const hasUpi = methods.includes("UPI");
  const hasCheque =
    methods.includes("CHEQUE") || methods.includes("BANK_TRANSFER");
  const payLabel = (active: boolean, text: string) =>
    active
      ? `<strong class="rcpt-pay-active">${text}</strong>`
      : `<span>${text}</span>`;

  const qrSrc = ticket.customer.qrCodeDataUrl || DEFAULT_RECEIPT_QR_DATA_URL;
  const qrContent = `<img src="${e(qrSrc)}" alt="Payment QR" width="72" height="67" style="display:inline-block;width:72px;height:67px;vertical-align:top" />`;

  const lineRow = (labelText: string, valueText: string) =>
    `<table class="rcpt-field-tbl" role="presentation"><tr><td class="rcpt-field-lbl">${e(labelText)}</td><td class="rcpt-field-val"><div class="rcpt-field-line">${valueText ? e(valueText) : "&nbsp;"}</div></td></tr></table>`;

  const styles = `<style>${standalone ? "" : "@media print{"}
.rcpt-sheet{:Arial,Helvetica,'Noto Sans Gujarati','Noto Sans Devanagari',sans-serif;color:#111827;background:#fff;width:100%;box-sizing:border-box;font-size:11px;line-height:1.4}
.rcpt-sheet+.rcpt-sheet{margin-top:18px}
@media print{.rcpt-sheet{page-break-after:always;break-after:page}.rcpt-sheet:last-child{page-break-after:auto;break-after:auto}.rcpt-sheet+.rcpt-sheet{margin-top:0}}
.rcpt-sheet *{box-sizing:border-box}
.rcpt-master{width:100%;border-collapse:collapse;table-layout:fixed;border:1.5px solid #111827;background:#fff}
.rcpt-cancel-banner{background:#fee2e2;color:#991b1b;border-bottom:1.5px solid #111827;text-align:center;font-weight:700;padding:5px 8px;font-size:11px;letter-spacing:.5px}
.rcpt-head-cell{padding:8px 12px 7px;border-bottom:1.5px solid #111827;vertical-align:top}
.rcpt-logo-bar{text-align:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #d1d5db}
.rcpt-logo-img{max-height:46px;max-width:170px;object-fit:contain;display:inline-block;vertical-align:middle}
.rcpt-top-tbl{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px}
.rcpt-top-tbl td{vertical-align:middle;padding:0}
.rcpt-badge-cell{text-align:center;width:130px;padding:0 8px}
.rcpt-badge{display:inline-block;border:1.5px solid #111827;border-radius:18px;padding:6px 22px;font-size:14px;font-weight:700;line-height:1.2;white-space:nowrap}
.rcpt-field-tbl{width:100%;border-collapse:collapse;margin-top:4px}
.rcpt-field-tbl td{padding:0;vertical-align:bottom;line-height:1.35}
.rcpt-field-lbl{white-space:nowrap;width:1%;padding:2px 8px 5px 0 !important}
.rcpt-field-val{padding:0 !important;font-weight:600;overflow-wrap:anywhere}
.rcpt-field-line{border-bottom:1px solid #111827;padding:2px 6px 5px;line-height:1.35;min-height:20px}
.rcpt-split-tbl{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:4px}
.rcpt-split-tbl>tbody>tr>td{padding:0;vertical-align:bottom}
.rcpt-period-active{text-decoration:underline;font-weight:700}
.rcpt-th{border:1px solid #111827;padding:5px 7px;vertical-align:middle;line-height:1.35;font-weight:700;text-align:center;background:#fff;font-size:11px}
.rcpt-cell{border:1px solid #111827;padding:5px 7px;vertical-align:middle;line-height:1.35;font-size:11px}
.rcpt-sec-top{border-top:1.5px solid #111827}
.rcpt-c{text-align:center}
.rcpt-r{text-align:right;font-variant-numeric:tabular-nums}
.rcpt-pax-cell{font-weight:600;overflow-wrap:anywhere}
.rcpt-bus-cell{font-size:11px;line-height:1.35;vertical-align:middle}
.rcpt-chk{display:inline-block;width:13px;height:13px;border:1px solid #111827;margin:0 4px 0 2px;vertical-align:-2px;line-height:11px;text-align:center;background:#fff}
.rcpt-bottom-left{padding:8px 10px 10px;border-top:1.5px solid #111827;border-right:1.5px solid #111827;vertical-align:top}
.rcpt-bank-tbl{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0 6px}
.rcpt-bank-tbl td{padding:0;vertical-align:top}
.rcpt-bank-text{width:76%;font-size:10.5px;line-height:1.45;font-weight:600}
.rcpt-qr-cell{width:24%;text-align:right;vertical-align:top}
.rcpt-qr-box{display:inline-block;padding:0;background:#fff;line-height:0}
.rcpt-qr-img{width:72px;height:66px;object-fit:contain;display:block}
.rcpt-terms{font-size:9.5px;line-height:1.4;margin-bottom:8px}
.rcpt-terms strong{display:block;font-size:10px;margin-bottom:2px}
.rcpt-pay-modes{text-align:right;font-size:10.5px;margin-top:6px}
.rcpt-pay-active{text-decoration:underline;font-weight:700}
.rcpt-sign-tbl{width:100%;border-collapse:collapse;margin-top:18px}
.rcpt-sign-tbl td{padding:0;font-size:10.5px;font-weight:700}
.rcpt-sum-lbl{border:1px solid #111827;padding:6px 7px;font-weight:700;vertical-align:middle;line-height:1.25;font-size:10.5px}
.rcpt-sum-val{border:1px solid #111827;padding:6px 7px;font-weight:700;vertical-align:middle;line-height:1.25;text-align:right;font-variant-numeric:tabular-nums;font-size:11px}
.rcpt-rules-page{break-before:page;page-break-before:always;margin-top:16px}
.rcpt-rules-img{display:block;width:100%;height:auto;max-height:270mm;object-fit:contain;margin:0 auto;border:0}
.rcpt-rules-en{border:2px solid #111827;border-radius:10px;padding:18px 22px;background:#fff;color:#111827;font-family:Arial,'Noto Sans',sans-serif;box-sizing:border-box}
.rcpt-rules-en-title{text-align:center;font-size:18px;font-weight:700;letter-spacing:0.4px;margin:0 0 12px;padding-bottom:8px;border-bottom:1.5px solid #111827}
.rcpt-rules-en-list{width:100%;border-collapse:collapse;font-size:10.2px;line-height:1.42;margin:0}
.rcpt-rules-en-list td{vertical-align:top;padding:0 0 5px;border:0}
.rcpt-rules-en-list td.rcpt-rule-num{width:24px;text-align:right;padding-right:8px;white-space:nowrap;font-weight:600}
.rcpt-rules-en-list tr{break-inside:avoid;page-break-inside:avoid}
.rcpt-rules-en-list strong{font-weight:700}
@media print{.rcpt-rules-page{margin-top:0}}
${standalone ? "" : "}"}</style>`;

  const renderReceiptPage = (pageIndex: number) =>
    [
      `<div data-ticket-page class="rcpt-sheet">`,
      `<table class="rcpt-master">`,
      `<colgroup><col style="width:9%"><col style="width:29%"><col style="width:28%"><col style="width:14%"><col style="width:5%"><col style="width:15%"></colgroup>`,
      `<tbody>`,
      cancelled
        ? `<tr data-ticket-block><td colspan="6" class="rcpt-cancel-banner">${e(c.cancelledBanner)}</td></tr>`
        : "",
      `<tr data-ticket-block><td colspan="6" class="rcpt-head-cell">`,
      `<div class="rcpt-logo-bar"><img src="${e(ticket.agency.logoUrl ?? DEFAULT_RECEIPT_LOGO_DATA_URL)}" alt="${e(ticket.agency.name)}" class="rcpt-logo-img" /></div>`,
      `<table class="rcpt-top-tbl" role="presentation"><tr>`,
      `<td style="width:36%">${lineRow(c.receiptNo, ticket.pnr)}</td>`,
      `<td class="rcpt-badge-cell"><span class="rcpt-badge">${e(c.badge)}</span></td>`,
      `<td style="width:36%">${lineRow(c.date, receiptDate(ticket.issuedAt) || receiptDate(j.travelDate))}</td>`,
      `</tr></table>`,
      lineRow(c.tour, routeTitle),
      `<table class="rcpt-split-tbl" role="presentation"><tr>`,
      `<td style="width:58%;padding-right:10px">${lineRow(c.departureDate, receiptDate(j.travelDate))}</td>`,
      `<td style="width:42%;padding:3px 0;vertical-align:bottom;line-height:1.35"><span>${e(c.time)}</span>&nbsp;${periodLabel("morning", c.morning)}&nbsp;/&nbsp;${periodLabel("afternoon", c.afternoon)}&nbsp;/&nbsp;${periodLabel("evening", c.evening)}${departTime.formatted ? `&nbsp;(${e(departTime.formatted)})` : ""}</td>`,
      `</tr></table>`,
      lineRow(c.customerName, primaryPassenger?.name ?? ""),
      lineRow(c.gstNo, ticket.customer.gstNumber ?? ""),
      `<table class="rcpt-split-tbl" role="presentation"><tr>`,
      `<td style="width:62%;padding-right:10px">${lineRow(c.address, ticket.customer.address ?? "")}</td>`,
      `<td style="width:38%">${lineRow(c.mobile, phones[0] ?? "")}</td>`,
      `</tr><tr>`,
      `<td style="width:62%;padding-right:10px">${lineRow("", "")}</td>`,
      `<td style="width:38%">${lineRow(c.mobile, phones[1] ?? "")}</td>`,
      `</tr></table>`,
      `</td></tr>`,
      `<tr data-ticket-block><th class="rcpt-th">${e(c.srNo)}</th><th colspan="3" class="rcpt-th">${e(c.passengerDetails)}</th><th colspan="2" class="rcpt-th">${e(c.ageYears)}</th></tr>`,
      buildPassengerRows(pageIndex),
      `<tr data-ticket-block><th colspan="2" class="rcpt-th rcpt-sec-top">${e(c.busType)}</th><th class="rcpt-th rcpt-sec-top">${e(c.ticketRate)}</th><th class="rcpt-th rcpt-sec-top">${e(c.totalSeats)}</th><th colspan="2" class="rcpt-th rcpt-sec-top">${e(c.totalAmountCol)}</th></tr>`,
      `<tr data-ticket-block><td colspan="2" rowspan="2" class="rcpt-cell rcpt-bus-cell">${busRowHtml(c.sleeper2x2, isSleeper && isAc, isSleeper && isNonAc)}</td><td class="rcpt-cell">${e(c.upperSofa)} ${e(rateCell(sleeperUpperAmt, sleeperUpperSeats))}</td><td class="rcpt-cell rcpt-c">${e(countCell(sleeperUpperSeats))}</td><td colspan="2" class="rcpt-cell rcpt-r">${e(totalCell(sleeperUpperAmt, sleeperUpperSeats))}</td></tr>`,
      `<tr data-ticket-block><td class="rcpt-cell">${e(c.lowerSofa)} ${e(rateCell(sleeperLowerAmt, sleeperLowerSeats))}</td><td class="rcpt-cell rcpt-c">${e(countCell(sleeperLowerSeats))}</td><td colspan="2" class="rcpt-cell rcpt-r">${e(totalCell(sleeperLowerAmt, sleeperLowerSeats))}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-cell rcpt-bus-cell">${busRowHtml(c.seating2x2, is2x2Seating && isAc, is2x2Seating && isNonAc)}</td><td class="rcpt-cell">${e(c.fullSeat)} ${e(rateCell(seat2x2Amt, seat2x2Count))}</td><td class="rcpt-cell rcpt-c">${e(countCell(seat2x2Count))}</td><td colspan="2" class="rcpt-cell rcpt-r">${e(totalCell(seat2x2Amt, seat2x2Count))}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" rowspan="2" class="rcpt-cell rcpt-bus-cell">${busRowHtml(c.seating3x2, is3x2 && isAc, is3x2 && isNonAc)}</td><td class="rcpt-cell">${e(c.fullSeat)} ${e(rateCell(seat3x2FullAmt, seat3x2FullCount))}</td><td class="rcpt-cell rcpt-c">${e(countCell(seat3x2FullCount))}</td><td colspan="2" class="rcpt-cell rcpt-r">${e(totalCell(seat3x2FullAmt, seat3x2FullCount))}</td></tr>`,
      `<tr data-ticket-block><td class="rcpt-cell" style="font-size:9.5px;line-height:1.25">${e(c.halfSeat)} ${e(rateCell(seat3x2HalfAmt, seat3x2HalfCount))}<br>${e(c.withoutSeat)}</td><td class="rcpt-cell rcpt-c">${e(countCell(seat3x2HalfCount))}</td><td colspan="2" class="rcpt-cell rcpt-r">${e(totalCell(seat3x2HalfAmt, seat3x2HalfCount))}</td></tr>`,
      `<tr data-ticket-block>`,
      `<td colspan="3" rowspan="7" class="rcpt-bottom-left">`,
      lineRow(c.seatNos, seatNumbers),
      ticket.customer.roomSharingText
        ? lineRow("", ticket.customer.roomSharingText)
        : `<table class="rcpt-field-tbl" role="presentation"><tr><td class="rcpt-field-val" style="width:60px"><div class="rcpt-field-line">&nbsp;</div></td><td class="rcpt-field-lbl" style="padding:1px 6px 5px 6px !important">${e(c.betweenPersons)}</td><td class="rcpt-field-val" style="width:60px"><div class="rcpt-field-line">&nbsp;</div></td><td class="rcpt-field-lbl" style="padding:1px 0 5px 6px !important">${e(c.roomSuffix)}</td><td></td></tr></table>`,
      `<table class="rcpt-bank-tbl" role="presentation"><tr>`,
      `<td class="rcpt-bank-text">Bank Details :<br>Bank : HDFC BANK, Branch : CHHANI<br>Bank A/c. No. : 50200120118861<br>IFSC No. : HDFC0009194<br>GSTIN : 24ESZPS950Q1Z5</td>`,
      `<td class="rcpt-qr-cell">${qrContent}</td>`,
      `</tr></table>`,
      `<div class="rcpt-terms"><strong>${e(c.termsTitle)}</strong>${e(c.termsBody)}</div>`,
      lineRow(c.advanceWords, advanceWords),
      `<div class="rcpt-pay-modes">${payLabel(hasCash, c.cash)} / ${payLabel(hasUpi, "UPI")} / ${payLabel(hasCheque, c.cheque)}</div>`,
      `<table class="rcpt-sign-tbl" role="presentation"><tr><td>${e(c.customerSign)}</td><td style="text-align:right">${e(c.receiverSign)}</td></tr></table>`,
      `</td>`,
      `<td colspan="2" class="rcpt-sum-lbl rcpt-sec-top">${e(c.coupleRoom)}</td><td class="rcpt-sum-val rcpt-sec-top">${ticket.fare.coupleRoomCharge > 0 ? e(receiptAmount(ticket.fare.coupleRoomCharge)) : "&nbsp;"}</td>`,
      `</tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">${e(c.amountRs)}</td><td class="rcpt-sum-val">${e(receiptAmount(netBase))}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">CGST 2.5%</td><td class="rcpt-sum-val">${halfTax > 0 ? e(receiptAmount(halfTax)) : "&nbsp;"}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">SGST 2.5%</td><td class="rcpt-sum-val">${halfTax > 0 ? e(receiptAmount(halfTax)) : "&nbsp;"}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">${e(c.totalRs)}</td><td class="rcpt-sum-val">${e(receiptAmount(ticket.fare.total))}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">${e(c.advanceRs)}</td><td class="rcpt-sum-val">${e(receiptAmount(paid))}</td></tr>`,
      `<tr data-ticket-block><td colspan="2" class="rcpt-sum-lbl">${e(c.balanceRs)}</td><td class="rcpt-sum-val">${e(receiptAmount(balance))}</td></tr>`,
      `</tbody>`,
      `</table>`,
      `</div>`,
    ].join("");

  const pagesMarkup = Array.from({ length: pageCount }, (_, pageIndex) =>
    renderReceiptPage(pageIndex),
  ).join("");

  const origin =
    typeof globalThis !== "undefined" &&
    typeof (globalThis as { location?: { origin?: string } }).location
      ?.origin === "string" &&
    (globalThis as { location?: { origin?: string } }).location!.origin !==
      "null"
      ? (globalThis as { location?: { origin?: string } }).location!.origin
      : "";
  const gujaratiRulesImg = `${origin}/rules-gujarati.jpg`;
  const englishRules = ENGLISH_TOUR_RULES;
  const gujaratiRulesPage = `<div data-ticket-page class="rcpt-sheet rcpt-rules-page"><img src="${e(gujaratiRulesImg)}" alt="નિયમો" class="rcpt-rules-img" /></div>`;
  const englishRulesPage = `<div data-ticket-page class="rcpt-sheet rcpt-rules-page"><div class="rcpt-rules-en"><h2 class="rcpt-rules-en-title">-::: RULES :::-</h2><table class="rcpt-rules-en-list" role="presentation"><tbody>${englishRules
    .map((rule, idx) => {
      const bold = idx === 24 || idx === 25;
      const content = bold ? `<strong>${e(rule)}</strong>` : e(rule);
      return `<tr><td class="rcpt-rule-num">${bold ? `<strong>${idx + 1}.</strong>` : `${idx + 1}.`}</td><td>${content}</td></tr>`;
    })
    .join("")}</tbody></table></div></div>`;

  return `${styles}<div data-ticket-document>${pagesMarkup}${gujaratiRulesPage}${englishRulesPage}</div>`;
}
export const ENGLISH_TOUR_RULES: string[] = [
  "At the time of booking, Rs. 2,001/- per seat must be paid, and the remaining balance must be paid 10 days prior to the tour departure. (If the remaining balance is not paid 10 days before departure, the ticket will be cancelled.)",
  "During the tour, tea/coffee and breakfast once daily, and meals twice daily will be provided.",
  "Pilgrimage taxes (Yatraveri), guide fees, sightseeing entry fees, horse riding charges, porter/labour charges, etc., must be borne separately by the passengers.",
  "Passengers must carry their own clothing bag, water bottle, Aadhaar card, and essential medicines.",
  "In sleeper coach buses, luggage (clothing bags) must be kept inside your own seat area or placed on top of the bus. (Please carry a small bag.)",
  "If any sightseeing spot or temple along the route is closed during the tour, the bus will not stop there. No refund of any kind will be given if a destination cannot be visited due to strikes, natural calamities, or any other reason, or if a passenger leaves the tour midway. Do not leave the group or get off the bus without informing the tour manager.",
  "The company (travels) is not responsible for the bus or any kind of accident. The management reserves the right to make any changes to the tour itinerary/program during the tour, and every passenger must accept the same.",
  "A sleeper coach bus will depart only if there is a minimum of 30 passengers. (If fewer passengers are booked, the tour will be conducted in a 2×2 seating mini bus.)",
  "One seat will be allotted between two half tickets. A single half ticket must be accommodated on the passenger's lap.",
  "If any accident occurs during the tour, the tour will be considered completed, and no refund of ticket fare of any kind will be payable.",
  "The date-wise detailed tour program will be provided 4 days prior to departure.",
  "Passengers must travel at their own expense to places where our bus cannot go.",
  "If the tour is cancelled, passengers will be informed 5 days in advance. No additional compensation will be payable for the same.",
  "If the tour is extended, an extra charge of Rs. 1,500/- per day must be paid separately.",
  "Passengers travelling to Nepal must pay Rs. 700/- separately towards customs charges.",
  "In case of any sudden increase in state government taxes or diesel prices, every passenger must pay the difference accordingly.",
  "At certain locations during the tour, there may be electricity or water shortages; all passengers are requested to cooperate with the tour manager.",
  "No refund of any kind will be given to anyone cancelling a booking within the last 5 days prior to departure.",
  "Carrying prohibited/illegal goods on the bus is strictly not allowed. If a passenger is caught carrying prohibited items, they will be handed over to the police. Neither the tour manager nor the bus driver is responsible for this.",
  "Night stays will be arranged in regular-grade good hotels decided by the company manager. For more than two extra passengers with a family/group, separate floor bedding will be provided in a double-bed room. Three to four passengers will be accommodated in a double-bed room. Room arrangements will be made per family/group. During the Char Dham Yatra, 3 to 4 persons will share one room.",
  "Hotel rooms will be allotted and must be vacated strictly as per the hotel's standard check-in and check-out timings.",
  "In cities such as Mahabaleshwar, Lonavala, Shimla, Manali, Dalhousie, Amritsar, Haridwar, Rishikesh, Delhi, Ujjain, Nashik, etc., local sightseeing must be done in small vehicles at the passengers' own expense.",
  "En-route meals during the journey will be prepared at suitable locations such as petrol pumps, temple dhabas, gardens, etc.",
  "If circumstances require running a 2×2 bus instead of a 3×2 bus, passengers must pay the fare difference for the 2×2 bus. The tour may be organized using buses from A-One Tourism or hired from other companies.",
  "If any mechanical issue causes the AC to stop working during the tour, no refund of any kind will be given. AC will be kept off while the bus is parked/stationary. Furthermore, if any fault (breakdown) occurs in a sleeper coach bus, the onward journey will be arranged in a seating bus, and no refund will be given for the same.",
  "All disputes shall be subject to Vadodara Court jurisdiction only.",
];

export function renderTicketMarkup(
  ticket: TicketDocument,
  format: TicketFormat = "standard",
  locale = "en-IN",
  translate: (key: string) => string = (key) => key,
  dense = false,
  standalone = false,
) {
  if (format === "receipt") {
    return renderReceiptMarkup(ticket, locale, standalone);
  }
  if (ticket.journey.type === "TOUR") {
    const e = escapeTicketHtml;
    const j = ticket.journey;
    const dayLabel = e(translate("Day"));
    const arrivalLabel = e(translate("Arrive"));
    const departureLabel = e(translate("Depart"));
    const itinerary = j.itinerary
      .map((stop, index) => {
        const day =
          stop.dayNumber ??
          (stop.visitDate
            ? tourDay(j.travelDate, dateString(stop.visitDate))
            : index + 1);
        const times = [
          stop.arrivalTime
            ? arrivalLabel + " " + ticketDate(stop.arrivalTime, locale, true)
            : "",
          stop.departureTime
            ? departureLabel +
              " " +
              ticketDate(stop.departureTime, locale, true)
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return [
          '<article class="tour-ticket-stop"><span class="tour-ticket-stop-day">' +
            dayLabel +
            " " +
            day +
            "</span>",
          '<div class="tour-ticket-stop-content"><strong>' +
            e(stop.title || stop.place || stop.kind || "Schedule item") +
            "</strong>",
          stop.place && stop.title
            ? '<span class="tour-ticket-muted">' + e(stop.place) + "</span>"
            : "",
          stop.visitDate
            ? '<span class="tour-ticket-stop-meta">' +
              e(ticketDate(dateString(stop.visitDate), locale)) +
              "</span>"
            : "",
          times
            ? '<span class="tour-ticket-stop-meta">' + e(times) + "</span>"
            : "",
          stop.overnight
            ? '<span class="tour-ticket-stop-meta">' +
              e(translate("Overnight")) +
              ": " +
              e(stop.overnight) +
              "</span>"
            : "",
          stop.notes
            ? '<p class="tour-ticket-stop-notes">' + e(stop.notes) + "</p>"
            : "",
          '</div><span class="tour-ticket-stop-kind">' +
            e(translate(stop.kind || "Stop")) +
            "</span></article>",
        ].join("");
      })
      .join("");
    const hasSeats = ticket.passengers.some((passenger) =>
      Boolean(passenger.seat),
    );
    const travelers = ticket.passengers
      .map(
        (passenger, index) =>
          "<tr><td>" +
          String(index + 1).padStart(2, "0") +
          '</td><th scope="row">' +
          e(passenger.name) +
          "</th><td>" +
          (passenger.age == null ? "—" : e(String(passenger.age))) +
          "</td><td>" +
          e(passenger.gender || "—") +
          "</td><td>" +
          e(passenger.phone || "—") +
          "</td>" +
          (hasSeats ? "<td>" + e(passenger.seat || "—") + "</td>" : "") +
          "</tr>",
      )
      .join("");
    const travelerHead = [
      "#",
      "Traveller",
      "Age",
      "Gender",
      "Phone",
      ...(hasSeats ? ["Seat"] : []),
    ]
      .map((heading) => '<th scope="col">' + e(translate(heading)) + "</th>")
      .join("");
    const support = [ticket.agency.phone, ticket.agency.email]
      .filter(Boolean)
      .join(" · ");
    const cancelled = ticket.status === "CANCELLED";
    const dates = [
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' +
        e(translate("Travel date")) +
        "</span><strong>" +
        e(ticketDate(j.travelDate, locale)) +
        "</strong>" +
        (j.departureTime && j.departureTime !== j.travelDate
          ? '<small class="tour-ticket-date-sub">' +
            e(ticketDate(j.departureTime, locale, true)) +
            " IST</small>"
          : "") +
        "</div>",
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' +
        e(translate("Return date")) +
        "</span><strong>" +
        e(
          j.returnDate
            ? ticketDate(j.returnDate, locale)
            : translate("Not set"),
        ) +
        "</strong></div>",
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' +
        e(translate("Travellers")) +
        "</span><strong>" +
        ticket.passengers.length +
        " " +
        e(
          translate(
            ticket.passengers.length === 1 ? "traveller" : "travellers",
          ),
        ) +
        "</strong></div>",
    ].join("");
    const vehicleInfo = [
      j.busNumber,
      j.registrationNumber,
      j.busType?.replaceAll("_", " "),
      j.operatorName,
    ]
      .filter(Boolean)
      .join(" · ");
    const logisticsSection =
      '<section class="tour-ticket-logistics">' +
      '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' +
      e(translate("Boarding point")) +
      "</span><strong>" +
      e(ticket.boarding.name) +
      "</strong>" +
      (ticket.boarding.address
        ? '<span class="tour-ticket-muted">' +
          e(ticket.boarding.address) +
          "</span>"
        : "") +
      (ticket.boarding.time
        ? '<span class="tour-ticket-muted">' +
          e(ticketDate(ticket.boarding.time, locale, true)) +
          " IST</span>"
        : "") +
      "</div>" +
      '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' +
      e(translate("Drop-off point")) +
      "</span><strong>" +
      e(ticket.dropOff.name) +
      "</strong>" +
      (ticket.dropOff.address
        ? '<span class="tour-ticket-muted">' +
          e(ticket.dropOff.address) +
          "</span>"
        : "") +
      (ticket.dropOff.time
        ? '<span class="tour-ticket-muted">' +
          e(ticketDate(ticket.dropOff.time, locale, true)) +
          " IST</span>"
        : "") +
      "</div>" +
      (vehicleInfo
        ? '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' +
          e(translate("Vehicle / Service")) +
          "</span><strong>" +
          e(vehicleInfo) +
          "</strong></div>"
        : "") +
      "</section>";
    const itinerarySection =
      j.itinerary.length > 0
        ? '<section class="tour-ticket-section"><div class="tour-ticket-section-heading"><div><span class="tour-ticket-label">' +
          e(translate("YOUR TOUR PLAN")) +
          "</span><h3>" +
          e(translate("Itinerary")) +
          '</h3></div><span class="tour-ticket-section-count">' +
          j.itinerary.length +
          " " +
          e(translate(j.itinerary.length === 1 ? "stop" : "stops")) +
          '</span></div><div class="tour-ticket-stops">' +
          itinerary +
          "</div></section>"
        : '<section class="tour-ticket-empty-plan"><strong>' +
          e(translate("Tour itinerary")) +
          "</strong><span>" +
          e(
            translate(
              "Your itinerary details will be shared by the tour operator.",
            ),
          ) +
          "</span></section>";
    const checkmarkSvg =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    const alertSvg =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
    const printStyles =
      "<style>@media print{.tour-ticket{font-family:Arial,sans-serif;color:#102a36;border:1px solid #dce5e8;border-radius:12px;overflow:hidden;line-height:1.45}.tour-ticket-brand{display:flex;align-items:center;gap:12px;padding:16px 20px;background:#102a36;color:white;border-top:4px solid #c62828}.tour-ticket-logo,.tour-ticket-brand-mark{width:40px;height:40px;object-fit:contain}.tour-ticket-brand-name{display:grid;gap:3px}.tour-ticket-brand-name strong{font-size:16px}.tour-ticket-brand-name span,.tour-ticket-label{font-size:9px;letter-spacing:1px;text-transform:uppercase;color:#647780}.tour-ticket-brand-name span{color:#c4d4da}.tour-ticket-confirmed{margin-left:auto;padding:5px 10px;border-radius:20px;background:#dcfce7;color:#15803d;font-size:10px;font-weight:bold}.tour-ticket-confirmed.is-cancelled{background:#fee2e2;color:#991b1b}.tour-ticket-main{padding:18px 20px}.tour-ticket-reference{display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:1px dashed #cbd5e1}.tour-ticket-reference>div{display:grid;gap:4px}.tour-ticket-reference>div>strong{font-size:18px}.tour-ticket-code{text-align:right}.tour-ticket-code>strong{font-size:13px!important}.tour-ticket-route{display:flex;align-items:center;justify-content:space-between;padding:14px 0;border-bottom:1px solid #f1f5f9}.tour-ticket-route-stop{display:grid;gap:3px;min-width:0}.tour-ticket-city{font-size:19px;font-weight:700;color:#0f172a;overflow-wrap:anywhere}.tour-ticket-route-arrow{font-size:18px;color:#94a3b8;font-weight:300;padding:0 12px;flex-shrink:0}.tour-ticket-route-destination{text-align:right}.tour-ticket-dates{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;margin-top:12px}.tour-ticket-date-item{display:grid;gap:3px;padding:10px 12px}.tour-ticket-date-item+div{border-left:1px solid #e2e8f0}.tour-ticket-date-item strong{font-size:13px;color:#0f172a}.tour-ticket-date-sub{font-size:10px;color:#64748b}.tour-ticket-logistics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-top:10px}.tour-ticket-logistics-item{display:grid;gap:2px}.tour-ticket-logistics-item strong{font-size:12px;color:#0f172a}.tour-ticket-logistics-item .tour-ticket-muted{font-size:10px;color:#64748b}.tour-ticket-section{margin-top:16px}.tour-ticket-section-heading{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px}.tour-ticket-section-heading h3{margin:3px 0 0;font-size:15px}.tour-ticket-stops,.tour-ticket-travelers{display:grid;gap:6px}.tour-ticket-stop{display:grid;grid-template-columns:55px 1fr auto;gap:8px;padding:9px;border:1px solid #e2e8f0;border-radius:8px;break-inside:avoid}.tour-ticket-stop-day{padding:4px;background:#fee2e2;color:#991b1b;text-align:center;font-size:10px;font-weight:bold;border-radius:4px}.tour-ticket-stop-content{display:grid;gap:3px}.tour-ticket-stop-meta,.tour-ticket-muted,.tour-ticket-stop-kind{font-size:10px;color:#64748b}.tour-ticket-stop-notes{font-size:10px}.tour-ticket-total{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}.tour-ticket-total>div:first-child{display:grid;gap:2px}.tour-ticket-total>div:first-child>strong{font-size:20px;font-weight:700;color:#0f172a}.tour-ticket-total-breakdown{font-size:10px;color:#64748b;text-align:right}.tour-ticket-notice{display:flex;gap:8px;align-items:center;margin-top:10px;padding:9px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;color:#166534}.tour-ticket-notice.is-cancelled{background:#fef2f2;border-color:#fecaca;color:#991b1b}.tour-ticket-notice-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 20px;width:20px;height:20px;border-radius:50%;background:#dcfce7;color:#15803d}.tour-ticket-notice.is-cancelled .tour-ticket-notice-mark{background:#fee2e2;color:#b91c1c}.tour-ticket-notice p{margin:0;font-size:10px;font-weight:500}.tour-ticket-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;background:#f8fafc;border-top:1px solid #e2e8f0}.tour-ticket-footer>div:first-child{display:grid;gap:2px}.tour-ticket-footer>div:first-child strong{font-size:11px;color:#0f172a}.tour-ticket-footer>div:first-child small{font-size:9px;color:#64748b}.tour-ticket-footer-issued{text-align:right}.tour-ticket-footer-issued small{font-size:9px;color:#64748b}}</style>";
    // The preview uses the app stylesheet. Standalone HTML and PDF capture
    // need these same ticket rules in screen mode as well as print mode.
    const travelerTableStyles =
      "<style>.tour-ticket-travelers{display:table;width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;font-size:11px}.tour-ticket-travelers th,.tour-ticket-travelers td{padding:9px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.tour-ticket-travelers thead th{background:#f8fafc;color:#475569;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #e2e8f0}.tour-ticket-travelers tbody th{font-weight:600;color:#0f172a}.tour-ticket-travelers tbody td{color:#334155}.tour-ticket-travelers tbody tr+tr>*{border-top:1px solid #f1f5f9}.tour-ticket-travelers tbody tr:nth-child(even){background:#fafcfc}.tour-ticket-travelers tr>:nth-child(1){width:7%}.tour-ticket-travelers tr>:nth-child(2){width:31%}.tour-ticket-travelers tr>:nth-child(3){width:10%}.tour-ticket-travelers tr>:nth-child(4){width:17%}.tour-ticket-travelers tr>:nth-child(5){width:35%}.tour-ticket-travelers.has-seats tr>:nth-child(2){width:27%}.tour-ticket-travelers.has-seats tr>:nth-child(3){width:9%}.tour-ticket-travelers.has-seats tr>:nth-child(4){width:14%}.tour-ticket-travelers.has-seats tr>:nth-child(5){width:31%}.tour-ticket-travelers.has-seats tr>:nth-child(6){width:12%}@media(max-width:480px){.tour-ticket-travelers{font-size:9px}.tour-ticket-travelers th,.tour-ticket-travelers td{padding:6px 3px}.tour-ticket-travelers thead th{font-size:8px}}</style>";
    const ticketStyles =
      (standalone
        ? printStyles
            .replace("@media print{", "")
            .replace(/}<\/style>$/, "</style>") +
          "<style>.tour-ticket-brand-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 40px;width:40px;height:40px;border-radius:8px;color:white;font-size:18px;font-weight:800}.tour-ticket-empty-plan{display:grid;gap:4px;padding:12px 14px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc}.tour-ticket-empty-plan span{font-size:11px;color:#64748b}.tour-ticket-section-count{padding:4px 8px;border-radius:999px;background:#f1f5f9;color:#475569;font-size:10px;font-weight:600}.tour-ticket-traveler-index{display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px;width:26px;height:26px;border-radius:6px;background:#eef3f4;color:#526b73;font-size:10px;font-weight:800}.tour-ticket-route-stop>div{min-width:0}.tour-ticket-route-stop strong{overflow-wrap:anywhere}.tour-ticket-total-breakdown{text-align:right}.tour-ticket-footer{line-height:1.4}</style>"
        : printStyles) + travelerTableStyles;
    const base = e(ticketMoney(ticket, ticket.fare.base, locale));
    const discount = ticket.fare.discount
      ? " · " +
        e(translate("Discount")) +
        " −" +
        e(ticketMoney(ticket, ticket.fare.discount, locale))
      : "";
    const tax = ticket.fare.tax
      ? " · " +
        e(translate("Tax")) +
        " " +
        e(ticketMoney(ticket, ticket.fare.tax, locale))
      : "";
    return [
      ticketStyles,
      '<div data-ticket-document class="tour-ticket" style="--tour-ticket-accent:' +
        e(ticket.agency.brandColor) +
        '">',
      '<header class="tour-ticket-brand">',
      ticket.agency.logoUrl
        ? '<img class="tour-ticket-logo" src="' +
          e(ticket.agency.logoUrl) +
          '" alt="' +
          e(ticket.agency.name) +
          '" />'
        : '<span class="tour-ticket-brand-mark" style="background:' +
          e(ticket.agency.brandColor) +
          '" aria-hidden="true">T</span>',
      '<div class="tour-ticket-brand-name"><strong>' +
        e(ticket.agency.name) +
        "</strong><span>" +
        e(translate("Tour package confirmation")) +
        "</span></div>",
      '<span class="tour-ticket-confirmed' +
        (cancelled ? " is-cancelled" : "") +
        '">' +
        e(translate(cancelled ? "Cancelled" : "Confirmed")) +
        "</span></header>",
      '<main class="tour-ticket-main">',
      '<section class="tour-ticket-reference"><div><span class="tour-ticket-label">' +
        e(translate("Booking reference")) +
        "</span><strong>" +
        e(ticket.pnr) +
        '</strong></div><div class="tour-ticket-code"><span class="tour-ticket-label">' +
        e(translate("Trip code")) +
        "</span><strong>" +
        e(j.tripCode) +
        "</strong></div></section>",
      '<section class="tour-ticket-route"><div class="tour-ticket-route-stop"><span class="tour-ticket-label">' +
        e(translate("Starting from")) +
        '</span><strong class="tour-ticket-city">' +
        e(j.source) +
        '</strong></div><div class="tour-ticket-route-arrow" aria-hidden="true">→</div><div class="tour-ticket-route-stop tour-ticket-route-destination"><span class="tour-ticket-label">' +
        e(translate("Tour destination")) +
        '</span><strong class="tour-ticket-city">' +
        e(j.destination || translate("Multiple destinations")) +
        "</strong></div></section>",
      '<section class="tour-ticket-dates">' + dates + "</section>",
      logisticsSection,
      itinerarySection,
      '<section class="tour-ticket-section"><div class="tour-ticket-section-heading"><div><span class="tour-ticket-label">' +
        e(translate("BOOKING MANIFEST")) +
        "</span><h3>" +
        e(translate("Travellers")) +
        '</h3></div><span class="tour-ticket-section-count">' +
        ticket.passengers.length +
        " " +
        e(translate(ticket.passengers.length === 1 ? "person" : "people")) +
        '</span></div><table class="tour-ticket-travelers' +
        (hasSeats ? " has-seats" : "") +
        '"><thead><tr>' +
        travelerHead +
        "</tr></thead><tbody>" +
        travelers +
        "</tbody></table></section>",
      '<section class="tour-ticket-total"><div><span class="tour-ticket-label">' +
        e(translate("Total amount")) +
        "</span><strong>" +
        e(ticketMoney(ticket, ticket.fare.total, locale)) +
        '</strong></div><div class="tour-ticket-total-breakdown">' +
        e(translate("Base fare")) +
        " " +
        base +
        discount +
        tax +
        "</div></section>",
      '<section class="tour-ticket-notice' +
        (cancelled ? " is-cancelled" : "") +
        '"><span class="tour-ticket-notice-mark" aria-hidden="true">' +
        (cancelled ? alertSvg : checkmarkSvg) +
        "</span><p>" +
        e(
          translate(
            cancelled
              ? "This booking is cancelled and is not valid for travel. Contact the agency for refund assistance."
              : "Keep this confirmation and a valid ID with you during the tour.",
          ),
        ) +
        "</p></section>",
      '</main><footer class="tour-ticket-footer"><div><span class="tour-ticket-label">' +
        e(translate("Need help with your trip?")) +
        "</span><strong>" +
        e(support || translate("Contact your booking agency")) +
        "</strong>" +
        (ticket.agency.address
          ? '<small style="display:block;margin-top:2px">' +
            e(ticket.agency.address) +
            "</small>"
          : "") +
        "</div>" +
        (ticket.issuedAt
          ? '<div class="tour-ticket-footer-issued"><span class="tour-ticket-label">' +
            e(translate("Issued")) +
            '</span><small style="display:block;margin-top:2px">' +
            e(ticketDate(ticket.issuedAt, locale, true)) +
            " IST</small></div>"
          : "") +
        "</footer></div>",
    ].join("");
  }
  const e = escapeTicketHtml;
  const t = (key: string) => e(translate(key));
  const thermal = format === "thermal";
  const compact = format === "ticket";
  dense = dense || compact;
  const red = ticket.agency.brandColor;
  const padding = thermal ? 12 : compact ? 18 : dense ? 10 : 24;
  const money = (n: number) => e(ticketMoney(ticket, n, locale));
  const j = ticket.journey;
  const label = (key: string) =>
    `<div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#647780;margin-bottom:6px">${t(key)}</div>`;
  const field = (key: string, value: string) =>
    `<td style="padding:${dense ? 8 : 12}px ${padding}px;vertical-align:top;width:50%">${label(key)}<div style="font-size:13px;font-weight:600;line-height:1.6;overflow-wrap:anywhere">${e(value)}</div></td>`;
  const stop = (key: string, point: TicketDocument["boarding"]) =>
    `<div>${label(key)}<strong style="font-size:14px">${e(point.name)}</strong>${point.city ? `<div style="color:#647780;font-size:12px;margin-top:4px">${e(point.city)}</div>` : ""}${point.address ? `<div style="color:#647780;font-size:12px;margin-top:4px">${e(point.address)}</div>` : ""}${point.time ? `<div style="font-size:12px;margin-top:6px">${e(ticketDate(point.time, locale, true))} IST</div>` : ""}</div>`;
  const passengers = ticket.passengers
    .map(
      (p) =>
        `<tr data-ticket-block style="break-inside:avoid"><td style="padding:${dense ? 8 : 12}px ${thermal ? 12 : 18}px;border-bottom:1px solid #e4ebed;font-size:13px"><strong>${e(p.name)}</strong><div style="font-size:11px;color:#647780;margin-top:4px">${[p.age == null ? "" : `${p.age} ${translate("years")}`, p.gender, thermal ? "" : p.phone].filter(Boolean).map(e).join(" · ")}</div></td><td style="padding:${dense ? 8 : 12}px ${thermal ? 12 : 18}px;border-bottom:1px solid #e4ebed;text-align:right"><strong style="font-size:15px;color:${thermal ? "#102a36" : red}">${e(p.seat)}</strong></td></tr>`,
    )
    .join("");
  const fare = (key: string, value: number, bold = false) =>
    `<tr data-ticket-block><td style="padding:${dense ? 3 : 5}px 0;font-size:12px;${bold ? "font-weight:700" : "color:#647780"}">${t(key)}</td><td style="padding:${dense ? 3 : 5}px 0;text-align:right;font-size:${bold ? 16 : 12}px;${bold ? `font-weight:700;color:${thermal ? "#102a36" : red}` : ""}">${money(value)}</td></tr>`;
  if (compact)
    return `<div data-ticket-document style="font-family:Arial,sans-serif;color:#102a36;background:white;border:1px solid #dce5e8;border-radius:12px;overflow:hidden;line-height:1.4">
    <table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tbody><tr data-ticket-block><td colspan="2" style="padding:10px 14px;background:#102a36;color:white;border-top:4px solid ${red}"><strong style="font-size:17px">${e(ticket.agency.name)}</strong><span style="float:right;font-size:10px;letter-spacing:1px">${t("BUS E-TICKET")} · ${t(ticket.status)}</span></td></tr>
    <tr data-ticket-block><td colspan="2" style="padding:10px 14px;border-bottom:1px dashed #b7c9cf"><strong style="font-size:21px">${e(j.source)} <span style="color:${red}">→</span> ${e(j.destination)}</strong><div style="font-size:11px;color:#647780;margin-top:4px">${e(ticketDate(j.travelDate, locale))} · ${e(j.tripCode)}</div></td></tr>
    <tr><td style="width:60%;vertical-align:top;padding:12px;border-right:1px dashed #b7c9cf"><table role="presentation" style="width:100%;table-layout:fixed"><tr data-ticket-block><td style="width:50%;vertical-align:top;padding-right:10px">${label("Departure")}<strong style="font-size:11px">${e(ticketDate(j.departureTime, locale, true))} IST</strong></td><td style="vertical-align:top">${label("Arrival")}<span style="font-size:11px">${e(ticketArrival(j.arrivalTime, locale, translate))}</span></td></tr><tr data-ticket-block><td style="vertical-align:top;padding:12px 10px 0 0">${stop("Boarding point", ticket.boarding)}</td><td style="vertical-align:top;padding-top:12px">${stop("Drop-off point", ticket.dropOff)}</td></tr></table><div data-ticket-block style="margin-top:12px;font-size:10px">${label("Bus / vehicle")}${e([j.busNumber, j.registrationNumber, j.busType?.replaceAll("_", " "), j.operatorName].filter(Boolean).join(" · "))}</div></td>
    <td style="width:40%;vertical-align:top;padding:10px;background:#f7f9fa"><div data-ticket-block>${label("Booking reference / PNR")}<strong style="font-size:16px;overflow-wrap:anywhere">${e(ticket.pnr)}</strong></div><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr data-ticket-block><th scope="col" style="font-size:10px;text-align:left">${t("PASSENGER")}</th><th scope="col" style="font-size:10px;text-align:right">${t("SEAT")}</th></tr></thead><tbody>${ticket.passengers.map((p) => `<tr data-ticket-block><td style="padding:6px 0;font-size:11px;border-bottom:1px solid #e4ebed">${e(p.name)}</td><td style="text-align:right;padding:6px 0;font-size:13px;font-weight:700;color:${red}">${e(p.seat)}</td></tr>`).join("")}</tbody></table><table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px">${fare("Base fare", ticket.fare.base)}${fare("Discount", -ticket.fare.discount)}${fare("Tax / GST", ticket.fare.tax)}${fare("Booking total", ticket.fare.total, true)}${ticket.fare.paid == null ? "" : fare("Payments recorded", ticket.fare.paid)}${ticket.status === "CANCELLED" ? fare("Cancellation fee", ticket.fare.cancellationFee) + fare("Refunds recorded", ticket.fare.refunded ?? 0) : ""}</table></td></tr>
    <tr data-ticket-block><td colspan="2" style="padding:10px 14px;border-top:1px dashed #b7c9cf;font-size:10px;color:#647780">${t(ticket.status === "CANCELLED" ? "This cancelled ticket is not valid for travel." : "Present this PNR and a valid ID at boarding.")} ${ticket.status === "CANCELLED" ? t("Contact the agency for refund assistance.") : t("Please arrive 20 minutes before your boarding time.")}<div style="margin-top:6px">${t("Agency support")}: ${e([ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || translate("Contact your booking agency"))}</div>${ticket.issuedAt ? `<div style="margin-top:4px">${t("Issued")}: ${e(ticketDate(ticket.issuedAt, locale, true))} IST</div>` : ""}</td></tr></tbody></table></div>`;
  return `<div data-ticket-document style="font-family:Arial,'Noto Sans',sans-serif;line-height:1.5;color:#102a36;background:white;border:1px solid #dce5e8;border-radius:${thermal ? 0 : 14}px;overflow:hidden;width:100%;box-sizing:border-box">
    <table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tbody>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;background:${thermal ? "white" : "#102a36"};color:${thermal ? "#102a36" : "white"};border-top:4px solid ${thermal ? "#102a36" : red}">
        <table role="presentation" style="width:100%;border-collapse:collapse"><tr><td><div style="font-size:${thermal ? 16 : dense ? 18 : 20}px;font-weight:700">${e(ticket.agency.name)}</div><div style="font-size:10px;letter-spacing:1.4px;margin-top:4px;color:${thermal ? "#647780" : "#c4d4da"}">${t("BUS E-TICKET")} · A-One</div></td>${ticket.agency.logoUrl && !thermal ? `<td style="width:80px;text-align:right"><img crossorigin="anonymous" src="${e(ticket.agency.logoUrl)}" alt="${e(ticket.agency.name)}" style="max-width:72px;max-height:48px;object-fit:contain" /></td>` : ""}</tr></table>
      </td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-bottom:1px dashed #b7c9cf"><table role="presentation" style="width:100%;border-collapse:collapse"><tr><td>${label("Booking reference / PNR")}<strong style="font-size:${thermal ? 16 : dense ? 20 : 24}px;letter-spacing:1px;overflow-wrap:anywhere">${e(ticket.pnr)}</strong></td><td style="text-align:right;width:${thermal ? 90 : 116}px"><span style="display:inline-block;padding:7px 10px;border-radius:6px;background:${thermal ? "white" : "#fbeaea"};color:${thermal ? "#102a36" : red};font-size:10px;font-weight:700;border:1px solid ${thermal ? "#102a36" : "#f2cbcb"}">${t(ticket.status)}</span></td></tr></table></td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;background:${thermal ? "white" : "#f6f9fa"}">${label("Your journey")}<div style="font-size:${thermal ? 18 : dense ? 22 : 25}px;font-weight:700;line-height:1.3;overflow-wrap:anywhere">${e(j.source)} <span style="color:${thermal ? "#647780" : red}">→</span> ${e(j.destination)}</div><div style="font-size:12px;color:#647780;margin-top:8px">${e(ticketDate(j.travelDate, locale))} · ${e(j.tripCode)}</div></td></tr>
      <tr data-ticket-block>${field("Departure", `${ticketDate(j.departureTime, locale, true)} IST`)}${field("Arrival", `${ticketArrival(j.arrivalTime, locale, translate)}`)}</tr>
      <tr data-ticket-block>${field("Bus / vehicle", [j.busNumber, j.registrationNumber].filter(Boolean).join(" · "))}${field("Service", [j.busType?.replaceAll("_", " "), j.operatorName].filter(Boolean).join(" · ") || "—")}</tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-top:1px solid #e4ebed;border-bottom:1px solid #e4ebed">${thermal ? `${stop("Boarding point", ticket.boarding)}<div style="height:16px"></div>${stop("Drop-off point", ticket.dropOff)}` : `<table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tr><td style="width:50%;vertical-align:top;padding-right:14px">${stop("Boarding point", ticket.boarding)}</td><td style="vertical-align:top">${stop("Drop-off point", ticket.dropOff)}</td></tr></table>`}</td></tr>
      <tr><td colspan="2" style="padding:${padding}px ${padding}px 0">${label("Passenger manifest")}<table style="width:100%;border-collapse:collapse"><thead><tr data-ticket-block><th scope="col" style="text-align:left;padding:10px ${thermal ? 12 : 18}px;background:#f6f9fa;font-size:10px;color:#647780">${t("PASSENGER")}</th><th scope="col" style="text-align:right;padding:10px ${thermal ? 12 : 18}px;background:#f6f9fa;font-size:10px;color:#647780">${t("SEAT")}</th></tr></thead><tbody>${passengers}</tbody></table></td></tr>
      <tr><td colspan="2" style="padding:${padding}px"><table role="presentation" style="width:100%;border-collapse:collapse">${fare("Base fare", ticket.fare.base)}${fare("Discount", -ticket.fare.discount)}${fare("Tax / GST", ticket.fare.tax)}${fare("Booking total", ticket.fare.total, true)}${ticket.fare.paid == null ? "" : fare("Payments recorded", ticket.fare.paid)}${ticket.status !== "CANCELLED" && ticket.fare.paid != null ? fare("Balance to collect", Math.max(0, ticket.fare.total - ticket.fare.paid)) : ""}${ticket.status === "CANCELLED" ? fare("Cancellation fee", ticket.fare.cancellationFee) + fare("Refunds recorded", ticket.fare.refunded ?? 0) : ""}</table></td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-top:1px dashed #b7c9cf;font-size:11px;color:#647780">${ticket.status === "CANCELLED" ? `<strong style="color:${red}">${t("This cancelled ticket is not valid for travel.")}</strong><br>${t("Contact the agency for refund assistance.")}` : `${t("Present this PNR and a valid ID at boarding.")}<br>${t("Please arrive 20 minutes before your boarding time.")}`}<div style="margin-top:12px;color:#102a36;font-weight:600">${t("Agency support")}: ${e([ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || translate("Contact your booking agency"))}</div>${ticket.agency.address ? `<div style="margin-top:4px">${e(ticket.agency.address)}</div>` : ""}${ticket.issuedAt ? `<div style="margin-top:8px">${t("Issued")}: ${e(ticketDate(ticket.issuedAt, locale, true))} IST</div>` : ""}</td></tr>
    </tbody></table></div>`;
}
export function renderTicketPrintDocument(
  ticket: TicketDocument,
  format: TicketFormat,
  locale = "en-IN",
  translate?: (key: string) => string,
) {
  const spec = ticketFormats[format];
  const page =
    format === "thermal"
      ? "80mm 297mm"
      : `${spec.widthMm}mm ${spec.heightMm}mm`;
  const receiptLang = resolveReceiptLocale(locale);
  const fontLink =
    format === "receipt" && receiptLang !== "en"
      ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${receiptLang === "gu" ? "Noto+Sans+Gujarati" : "Noto+Sans+Devanagari"}:wght@400;600;700&display=swap" />`
      : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeTicketHtml(`Ticket-${ticket.pnr}-${format}`)}</title>${fontLink}<style>html,body{margin:0;padding:0;background:white}body{width:${spec.widthMm - spec.marginMm * 2}mm;margin:0 auto}*{box-sizing:border-box}table{max-width:100%}thead{display:table-header-group}tr[data-ticket-block]{break-inside:avoid;page-break-inside:avoid}@page{size:${page};margin:${spec.marginMm}mm}@media print{body{width:100%;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${renderTicketMarkup(ticket, format, locale, translate, format === "standard" || format === "receipt", true)}</body></html>`;
}
