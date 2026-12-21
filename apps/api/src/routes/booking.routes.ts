import { Router } from "express";
import {
  authenticate,
  requirePermission,
  requireRole,
} from "../middleware/auth.js";
import * as controller from "../controllers/booking.controller.js";

export const bookingRouter = Router();
bookingRouter.use(
  ["/bookings", "/customers"],
  authenticate,
  requirePermission("booking:read"),
);
bookingRouter.get("/bookings/search", controller.searchTrips);
bookingRouter.get("/customers", controller.customers);
bookingRouter.get("/customers/:id", controller.customer);
bookingRouter.get("/customers/:id/bookings", controller.customerBookings);
bookingRouter.get("/customers/:id/stats", controller.customerStats);
bookingRouter.patch(
  "/customers/:id",
  requirePermission("booking:create"),
  controller.editCustomer,
);
bookingRouter.delete(
  "/customers/:id",
  requirePermission("booking:create"),
  controller.removeCustomer,
);
bookingRouter.post(
  "/customers/:id/restore",
  requirePermission("booking:create"),
  controller.restoreCustomerHandler,
);
bookingRouter.post(
  "/customers",
  requirePermission("booking:create"),
  controller.addCustomer,
);
bookingRouter.get("/bookings", controller.list);
bookingRouter.get("/bookings/drafts", controller.drafts);
bookingRouter.get("/bookings/summary", controller.summary);
bookingRouter.get(
  "/bookings/tours/:tripId/availability",
  controller.tourAvailability,
);
bookingRouter.post(
  "/bookings/tours/holds",
  requirePermission("booking:create"),
  controller.tourHold,
);
bookingRouter.delete(
  "/bookings/tours/holds/:token",
  requirePermission("booking:create"),
  controller.releaseTourHold,
);
bookingRouter.post(
  "/bookings/tours",
  requirePermission("booking:create"),
  controller.confirmTour,
);
bookingRouter.get("/bookings/pnr/:pnr", controller.byPnr);
bookingRouter.delete(
  "/bookings/:id",
  requirePermission("finance:cancel"),
  controller.removeBooking,
);
bookingRouter.post(
  "/bookings/:id/restore",
  requirePermission("finance:cancel"),
  controller.restoreBookingHandler,
);
bookingRouter.get("/bookings/discount-cap", controller.getDiscountCap);
bookingRouter.put(
  "/bookings/discount-cap",
  requireRole("ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"),
  controller.updateDiscountCap,
);
