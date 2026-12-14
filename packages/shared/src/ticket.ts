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
const DEFAULT_RECEIPT_QR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" width="72" height="72" shape-rendering="crispEdges"><rect x="0.6" y="0.6" width="35.8" height="35.8" fill="#ffffff" stroke="#111827" stroke-width="0.6"/><path d="M2 2h7v1h-7zM11 2h1v1h-1zM17 2h3v1h-3zM21 2h1v1h-1zM23 2h3v1h-3zM28 2h7v1h-7zM2 3h1v1h-1zM8 3h1v1h-1zM10 3h2v1h-2zM13 3h2v1h-2zM17 3h1v1h-1zM23 3h1v1h-1zM26 3h1v1h-1zM28 3h1v1h-1zM34 3h1v1h-1zM2 4h1v1h-1zM4 4h3v1h-3zM8 4h1v1h-1zM11 4h3v1h-3zM16 4h2v1h-2zM21 4h3v1h-3zM26 4h1v1h-1zM28 4h1v1h-1zM30 4h3v1h-3zM34 4h1v1h-1zM2 5h1v1h-1zM4 5h3v1h-3zM8 5h1v1h-1zM10 5h2v1h-2zM13 5h1v1h-1zM15 5h3v1h-3zM21 5h1v1h-1zM24 5h1v1h-1zM26 5h1v1h-1zM28 5h1v1h-1zM30 5h3v1h-3zM34 5h1v1h-1zM2 6h1v1h-1zM4 6h3v1h-3zM8 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM21 6h4v1h-4zM28 6h1v1h-1zM30 6h3v1h-3zM34 6h1v1h-1zM2 7h1v1h-1zM8 7h1v1h-1zM10 7h1v1h-1zM12 7h1v1h-1zM15 7h1v1h-1zM17 7h3v1h-3zM23 7h2v1h-2zM26 7h1v1h-1zM28 7h1v1h-1zM34 7h1v1h-1zM2 8h7v1h-7zM10 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM16 8h1v1h-1zM18 8h1v1h-1zM20 8h1v1h-1zM22 8h1v1h-1zM24 8h1v1h-1zM26 8h1v1h-1zM28 8h7v1h-7zM14 9h1v1h-1zM16 9h3v1h-3zM20 9h1v1h-1zM22 9h2v1h-2zM25 9h1v1h-1zM2 10h5v1h-5zM8 10h5v1h-5zM14 10h3v1h-3zM19 10h1v1h-1zM22 10h1v1h-1zM24 10h1v1h-1zM27 10h1v1h-1zM29 10h1v1h-1zM31 10h1v1h-1zM33 10h1v1h-1zM3 11h2v1h-2zM7 11h1v1h-1zM11 11h1v1h-1zM18 11h1v1h-1zM20 11h3v1h-3zM24 11h2v1h-2zM27 11h2v1h-2zM31 11h1v1h-1zM34 11h1v1h-1zM5 12h2v1h-2zM8 12h1v1h-1zM11 12h1v1h-1zM13 12h3v1h-3zM17 12h1v1h-1zM23 12h1v1h-1zM26 12h1v1h-1zM28 12h1v1h-1zM31 12h1v1h-1zM4 13h1v1h-1zM7 13h1v1h-1zM9 13h1v1h-1zM11 13h3v1h-3zM16 13h3v1h-3zM21 13h7v1h-7zM29 13h1v1h-1zM32 13h1v1h-1zM34 13h1v1h-1zM2 14h1v1h-1zM4 14h5v1h-5zM11 14h1v1h-1zM13 14h1v1h-1zM15 14h5v1h-5zM24 14h2v1h-2zM27 14h1v1h-1zM29 14h2v1h-2zM34 14h1v1h-1zM3 15h3v1h-3zM7 15h1v1h-1zM10 15h3v1h-3zM14 15h2v1h-2zM18 15h1v1h-1zM21 15h1v1h-1zM23 15h3v1h-3zM27 15h2v1h-2zM31 15h1v1h-1zM33 15h2v1h-2zM5 16h1v1h-1zM8 16h1v1h-1zM11 16h1v1h-1zM15 16h6v1h-6zM22 16h1v1h-1zM27 16h1v1h-1zM29 16h1v1h-1zM31 16h1v1h-1zM4 17h3v1h-3zM14 17h1v1h-1zM16 17h2v1h-2zM20 17h1v1h-1zM22 17h3v1h-3zM26 17h1v1h-1zM29 17h1v1h-1zM31 17h3v1h-3zM2 18h1v1h-1zM4 18h1v1h-1zM6 18h1v1h-1zM8 18h5v1h-5zM14 18h3v1h-3zM18 18h2v1h-2zM21 18h1v1h-1zM25 18h1v1h-1zM27 18h1v1h-1zM30 18h2v1h-2zM34 18h1v1h-1zM2 19h5v1h-5zM9 19h1v1h-1zM16 19h1v1h-1zM18 19h6v1h-6zM25 19h1v1h-1zM28 19h1v1h-1zM32 19h1v1h-1zM34 19h1v1h-1zM2 20h2v1h-2zM5 20h4v1h-4zM11 20h1v1h-1zM13 20h2v1h-2zM16 20h3v1h-3zM20 20h1v1h-1zM24 20h1v1h-1zM27 20h2v1h-2zM32 20h2v1h-2zM3 21h1v1h-1zM5 21h2v1h-2zM9 21h2v1h-2zM12 21h2v1h-2zM16 21h2v1h-2zM22 21h2v1h-2zM26 21h2v1h-2zM30 21h3v1h-3zM5 22h1v1h-1zM7 22h2v1h-2zM10 22h1v1h-1zM12 22h2v1h-2zM15 22h3v1h-3zM19 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM27 22h1v1h-1zM30 22h1v1h-1zM2 23h5v1h-5zM9 23h4v1h-4zM14 23h2v1h-2zM18 23h1v1h-1zM20 23h10v1h-10zM32 23h3v1h-3zM2 24h1v1h-1zM6 24h4v1h-4zM12 24h1v1h-1zM15 24h3v1h-3zM19 24h1v1h-1zM22 24h2v1h-2zM31 24h3v1h-3zM2 25h1v1h-1zM5 25h2v1h-2zM10 25h3v1h-3zM14 25h1v1h-1zM17 25h1v1h-1zM20 25h1v1h-1zM23 25h1v1h-1zM25 25h1v1h-1zM27 25h1v1h-1zM29 25h1v1h-1zM31 25h3v1h-3zM2 26h1v1h-1zM5 26h1v1h-1zM7 26h2v1h-2zM10 26h3v1h-3zM14 26h6v1h-6zM21 26h2v1h-2zM24 26h8v1h-8zM33 26h1v1h-1zM10 27h3v1h-3zM16 27h7v1h-7zM26 27h1v1h-1zM30 27h1v1h-1zM33 27h2v1h-2zM2 28h7v1h-7zM10 28h5v1h-5zM16 28h2v1h-2zM20 28h1v1h-1zM22 28h1v1h-1zM24 28h3v1h-3zM28 28h1v1h-1zM30 28h4v1h-4zM2 29h1v1h-1zM8 29h1v1h-1zM11 29h1v1h-1zM13 29h1v1h-1zM17 29h1v1h-1zM23 29h1v1h-1zM25 29h2v1h-2zM30 29h1v1h-1zM32 29h1v1h-1zM34 29h1v1h-1zM2 30h1v1h-1zM4 30h3v1h-3zM8 30h1v1h-1zM10 30h1v1h-1zM12 30h2v1h-2zM17 30h1v1h-1zM19 30h1v1h-1zM26 30h6v1h-6zM2 31h1v1h-1zM4 31h3v1h-3zM8 31h1v1h-1zM10 31h1v1h-1zM14 31h2v1h-2zM20 31h3v1h-3zM24 31h4v1h-4zM29 31h3v1h-3zM2 32h1v1h-1zM4 32h3v1h-3zM8 32h1v1h-1zM10 32h1v1h-1zM15 32h3v1h-3zM23 32h6v1h-6zM31 32h1v1h-1zM33 32h1v1h-1zM2 33h1v1h-1zM8 33h1v1h-1zM10 33h1v1h-1zM12 33h1v1h-1zM14 33h2v1h-2zM17 33h2v1h-2zM23 33h3v1h-3zM29 33h1v1h-1zM31 33h2v1h-2zM2 34h7v1h-7zM10 34h2v1h-2zM14 34h1v1h-1zM16 34h2v1h-2zM19 34h1v1h-1zM22 34h3v1h-3zM26 34h1v1h-1zM28 34h2v1h-2zM31 34h1v1h-1zM33 34h1v1h-1z" fill="#111827"/></svg>';
const DEFAULT_RECEIPT_QR_DATA_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DEFAULT_RECEIPT_QR_SVG)}`;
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
  const rowCount = Math.max(8, ticket.passengers.length);
  const passengerRows = Array.from({ length: rowCount }, (_, i) => {
    const p = ticket.passengers[i];
    const details = p
      ? [
          p.name,
          p.seat ? `${c.seatPrefix}: ${p.seat}` : "",
          p.categoryLabel ?? "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
    return `<tr data-ticket-block><td class="rcpt-cell rcpt-c">${toLocalizedDigits(i + 1, lang)}</td><td colspan="3" class="rcpt-cell rcpt-pax-cell">${details ? e(details) : "&nbsp;"}</td><td colspan="2" class="rcpt-cell rcpt-c">${p?.age != null ? e(String(p.age)) : "&nbsp;"}</td></tr>`;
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
  const qrContent = `<img src="${e(qrSrc)}" alt="Payment QR" width="72" height="72" style="display:block;width:72px;height:72px;border:1px solid #111827;background:#ffffff;margin-left:auto" />`;

  const lineRow = (labelText: string, valueText: string) =>
    `<table class="rcpt-field-tbl" role="presentation"><tr><td class="rcpt-field-lbl">${e(labelText)}</td><td class="rcpt-field-val"><div class="rcpt-field-line">${valueText ? e(valueText) : "&nbsp;"}</div></td></tr></table>`;

  const styles = `<style>${standalone ? "" : "@media print{"}
.rcpt-sheet{font-family:Arial,Helvetica,'Noto Sans Gujarati','Noto Sans Devanagari',sans-serif;color:#111827;background:#fff;width:100%;box-sizing:border-box;font-size:11px;line-height:1.4}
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
.rcpt-field-lbl{white-space:nowrap;width:1%;padding:3px 8px 3px 0 !important}
.rcpt-field-val{padding:0 !important;font-weight:600;overflow-wrap:anywhere}
.rcpt-field-line{border-bottom:1px solid #111827;padding:3px 6px;line-height:1.35;min-height:20px}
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
${standalone ? "" : "}"}</style>`;

  return [
    styles,
    `<div data-ticket-document class="rcpt-sheet">`,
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
    passengerRows,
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
    `<td class="rcpt-qr-cell"><div class="rcpt-qr-box">${qrContent}</div></td>`,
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
}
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
