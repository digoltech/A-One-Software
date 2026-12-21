import { Router, type Request, type Response } from "express";
import { prisma } from "../config/prisma.js";
import { sendError } from "../utils/api-response.js";

export const publicShareRouter = Router();

/**
 * PII masking helpers for public customer-facing share views.
 */
function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "—";
  const cleaned = phone.trim();
  if (cleaned.length <= 4) return "••••";
  const prefix = cleaned.slice(0, Math.min(6, cleaned.length - 4));
  const suffix = cleaned.slice(-3);
  return `${prefix}••••${suffix}`;
}

function maskEmailAddress(email?: string | null): string | null {
  if (!email) return null;
  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [user, domain] = parts;
  const prefix = user.slice(0, 2);
  return `${prefix}•••@${domain}`;
}

/**
 * Public endpoint to fetch confirmed e-ticket details by PNR (or pub-PNR).
 * Does not require staff authentication.
 * Masks passenger PII and sanitizes internal system IDs.
 */
publicShareRouter.get(
  "/public/tickets/:pnr",
  async (request: Request, response: Response) => {
    try {
      const rawPnr = String(request.params.pnr || "").trim();
      const pnr = rawPnr.replace(/^PUB-/i, "").toUpperCase();
      if (!pnr || pnr.length < 3) {
        return sendError(
          response,
          400,
          "INVALID_REQUEST",
          "Valid PNR is required",
        );
      }

      const [booking, company] = await Promise.all([
        prisma.booking.findFirst({
          where: { pnr, deletedAt: null },
          include: {
            trip: {
              include: {
                branch: {
                  select: {
                    name: true,
                    phone: true,
                    address: true,
                    city: true,
                  },
                },
                route: {
                  select: {
                    name: true,
                    source: true,
                    destination: true,
                  },
                },
                bus: {
                  select: {
                    busNumber: true,
                    registrationNumber: true,
                    busType: true,
                    climate: true,
                    make: true,
                    model: true,
                    totalSeats: true,
                    operatorName: true,
                  },
                },
                itinerary: {
                  orderBy: { sequence: "asc" },
                  select: {
                    sequence: true,
                    title: true,
                    place: true,
                    city: true,
                    dayNumber: true,
                    visitDate: true,
                    arrivalTime: true,
                    departureTime: true,
                    overnight: true,
                    notes: true,
                    kind: true,
                  },
                },
              },
            },
            passengers: {
              select: {
                firstName: true,
                lastName: true,
                age: true,
                gender: true,
                phone: true,
                email: true,
                seatName: true,
                tourCategoryLabel: true,
                tourCategoryFare: true,
              },
            },
            payments: {
              orderBy: { receivedAt: "asc" },
              select: {
                amount: true,
                method: true,
                receivedAt: true,
              },
            },
            refunds: {
              select: {
                amount: true,
                method: true,
              },
            },
          },
        }),
        prisma.companyProfile.findUnique({
          where: { id: "default" },
          select: {
            name: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            state: true,
            logoUrl: true,
          },
        }),
      ]);

      if (!booking) {
        return sendError(
          response,
          404,
          "NOT_FOUND",
          "Ticket with this PNR not found",
        );
      }

      const branch = booking.branchId
        ? await prisma.branch.findUnique({
            where: { id: booking.branchId },
            select: {
              name: true,
              phone: true,
              address: true,
              city: true,
            },
          })
        : (booking.trip?.branch ?? null);

      // Safe customer-facing payload:
      // - Masks passenger PII (phone & email)
      // - Strips internal database CUIDs, IDs, employee IDs, and financial commissions
      const sanitizedPassengers = booking.passengers.map((p, idx) => ({
        id: `passenger-${idx + 1}`,
        firstName: p.firstName,
        lastName: p.lastName,
        age: p.age,
        gender: p.gender,
        phone: maskPhoneNumber(p.phone),
        email: maskEmailAddress(p.email),
        seatName: p.seatName,
        tourCategoryLabel: p.tourCategoryLabel,
        tourCategoryFare: p.tourCategoryFare,
      }));
      const paidAmount = (booking.payments ?? []).reduce(
        (sum, p) => sum + Number(p.amount ?? 0),
        0,
      );
      const dueAmount = Math.max(
        0,
        Math.round((Number(booking.totalAmount ?? 0) - paidAmount) * 100) / 100,
      );

      const sanitizedItinerary = (booking.trip?.itinerary ?? []).map(
        (stop, idx) => ({
          id: `stop-${idx + 1}`,
          sequence: stop.sequence,
          title: stop.title,
          place: stop.place,
          city: stop.city,
          dayNumber: stop.dayNumber,
          visitDate: stop.visitDate,
          arrivalTime: stop.arrivalTime,
          departureTime: stop.departureTime,
          overnight: stop.overnight,
          notes: stop.notes,
          kind: stop.kind,
        }),
      );

      return response.json({
        success: true,
        data: {
          id: `pub-${booking.pnr}`,
          pnr: booking.pnr,
          status: booking.status,
          currency: booking.currency,
          baseFare: booking.baseFare,
          tourCategoryLabel: booking.tourCategoryLabel,
          tourCategoryFare: booking.tourCategoryFare,
          discountAmount: booking.discountAmount,
          tourDiscountAmount: booking.tourDiscountAmount,
          taxAmount: booking.taxAmount,
          taxRate: booking.taxRate,
          totalAmount: booking.totalAmount,
          paidAmount,
          dueAmount,
          payments: booking.payments,
          refunds: booking.refunds,
          createdAt: booking.createdAt,
          agency: company ? { ...company, brandColor: null } : null,
          branch: branch ?? booking.trip?.branch ?? null,
          trip: booking.trip
            ? {
                tripCode: booking.trip.tripCode,
                status: booking.trip.status,
                travelDate: booking.trip.travelDate,
                returnDate: booking.trip.returnDate,
                departureTime: booking.trip.departureTime,
                arrivalTime: booking.trip.arrivalTime,
                route: booking.trip.route,
                bus: booking.trip.bus,
                itinerary: sanitizedItinerary,
              }
            : null,
          passengers: sanitizedPassengers,
        },
      });
    } catch (cause) {
      console.error("Public ticket lookup error:", cause);
      return sendError(
        response,
        500,
        "INTERNAL_ERROR",
        "Unable to load ticket details",
      );
    }
  },
);

/**
 * Public endpoint to fetch trip/tour package details & brochure data by trip code or id (or pub-tripCode).
 * Does not require staff authentication.
 * Sanitizes internal operational IDs and margins.
 */
publicShareRouter.get(
  "/public/trips/:tripCode",
  async (request: Request, response: Response) => {
    try {
      const rawCode = String(request.params.tripCode || "").trim();
      const tripCode = rawCode.replace(/^PUB-/i, "");
      if (!tripCode) {
        return sendError(
          response,
          400,
          "INVALID_REQUEST",
          "Trip code or ID is required",
        );
      }

      const [trip, company] = await Promise.all([
        prisma.trip.findFirst({
          where: {
            OR: [{ tripCode }, { id: tripCode }],
            deletedAt: null,
          },
          include: {
            branch: {
              select: {
                name: true,
                phone: true,
                address: true,
                city: true,
              },
            },
            route: {
              select: {
                name: true,
                source: true,
                destination: true,
              },
            },
            bus: {
              select: {
                busNumber: true,
                registrationNumber: true,
                busType: true,
                climate: true,
                make: true,
                model: true,
                totalSeats: true,
                operatorName: true,
              },
            },
            itinerary: {
              orderBy: { sequence: "asc" },
              select: {
                sequence: true,
                title: true,
                place: true,
                city: true,
                dayNumber: true,
                visitDate: true,
                arrivalTime: true,
                departureTime: true,
                overnight: true,
                notes: true,
                kind: true,
              },
            },
            prices: {
              select: {
                label: true,
                amount: true,
                amountType: true,
                kind: true,
                basis: true,
                audience: true,
                details: true,
              },
            },
          },
        }),
        prisma.companyProfile.findUnique({
          where: { id: "default" },
          select: {
            name: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            state: true,
            logoUrl: true,
          },
        }),
      ]);

      if (!trip) {
        return sendError(response, 404, "NOT_FOUND", "Trip not found");
      }

      const sanitizedItinerary = (trip.itinerary ?? []).map((stop, idx) => ({
        id: `stop-${idx + 1}`,
        sequence: stop.sequence,
        title: stop.title,
        place: stop.place,
        city: stop.city,
        dayNumber: stop.dayNumber,
        visitDate: stop.visitDate,
        arrivalTime: stop.arrivalTime,
        departureTime: stop.departureTime,
        overnight: stop.overnight,
        notes: stop.notes,
        kind: stop.kind,
      }));

      const sanitizedPrices = (trip.prices ?? []).map((price, idx) => ({
        id: `price-${idx + 1}`,
        label: price.label,
        amount: price.amount,
        amountType: price.amountType,
        kind: price.kind,
        basis: price.basis,
        audience: price.audience,
        details: price.details,
      }));

      // Safe customer-facing payload (sanitizes internal cost, operational staff assignments, and database CUIDs)
      return response.json({
        success: true,
        data: {
          id: `pub-${trip.tripCode}`,
          tripCode: trip.tripCode,
          status: trip.status,
          travelDate: trip.travelDate,
          returnDate: trip.returnDate,
          departureTime: trip.departureTime,
          durationDays: trip.durationDays,
          capacity: trip.capacity,
          fare: trip.fare,
          currency: "INR",
          agency: company ? { ...company, brandColor: null } : null,
          branch: trip.branch,
          route: trip.route,
          bus: trip.bus,
          itinerary: sanitizedItinerary,
          prices: sanitizedPrices,
        },
      });
    } catch (cause) {
      console.error("Public trip lookup error:", cause);
      return sendError(
        response,
        500,
        "INTERNAL_ERROR",
        "Unable to load trip details",
      );
    }
  },
);
