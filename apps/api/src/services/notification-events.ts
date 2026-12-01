import type { Prisma } from "@prisma/client";

export type NotificationEvent = {
  type:
    | "BOOKING_CONFIRMED"
    | "BOOKING_CANCELLED"
    | "CANCELLATION_REQUESTED"
    | "CANCELLATION_REJECTED";
  agencyId?: string;
  bookingId: string;
  requestId?: string;
  requesterId?: string;
};

export async function queueNotificationEvent(
  _tx: Prisma.TransactionClient,
  key: string,
  event: NotificationEvent,
) {
  setImmediate(async () => {
    try {
      const { dispatchNotificationEvent } = await import("./notifications.service.js");
      await dispatchNotificationEvent(key, event);
    } catch {
      // ignore in background
    }
  });
}
