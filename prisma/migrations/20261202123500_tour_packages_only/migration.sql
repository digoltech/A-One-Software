-- Clean up any existing TRANSPORT (normal trip) data before dropping transport-only schema
UPDATE "Customer"
SET "tripId" = NULL
WHERE "tripId" IN (SELECT "id" FROM "Trip" WHERE "type" = 'TRANSPORT');

DELETE FROM "PaymentRecord"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "RefundRecord"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "BookingCancellation"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "AgentCommission"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "CommissionSettlementBooking"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "FinanceLedger"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "CancellationRequest"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "Notification"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "BookingPassenger"
WHERE "bookingId" IN (
  SELECT b."id" FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  WHERE t."type" = 'TRANSPORT'
);

DELETE FROM "Booking"
WHERE "tripId" IN (SELECT "id" FROM "Trip" WHERE "type" = 'TRANSPORT');

DELETE FROM "TripItineraryStop"
WHERE "tripId" IN (SELECT "id" FROM "Trip" WHERE "type" = 'TRANSPORT');

DELETE FROM "TripPrice"
WHERE "tripId" IN (SELECT "id" FROM "Trip" WHERE "type" = 'TRANSPORT');

DELETE FROM "TourHold"
WHERE "tripId" IN (SELECT "id" FROM "Trip" WHERE "type" = 'TRANSPORT');

DELETE FROM "Trip" WHERE "type" = 'TRANSPORT';

DELETE FROM "Route" r
WHERE r."type" = 'TRANSPORT'
  AND NOT EXISTS (SELECT 1 FROM "Trip" t WHERE t."routeId" = r."id");

-- DropForeignKey
ALTER TABLE "BoardingPoint" DROP CONSTRAINT IF EXISTS "BoardingPoint_stopId_fkey";
ALTER TABLE "BusSeatLayout" DROP CONSTRAINT IF EXISTS "BusSeatLayout_busId_fkey";
ALTER TABLE "TripSeat" DROP CONSTRAINT IF EXISTS "TripSeat_tripId_fkey";
ALTER TABLE "TripSeat" DROP CONSTRAINT IF EXISTS "TripSeat_bookingId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_boardingStopId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_dropOffStopId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "Route_type_status_idx";
DROP INDEX IF EXISTS "Booking_boardingStopId_idx";
DROP INDEX IF EXISTS "Booking_dropOffStopId_idx";

-- AlterTable
ALTER TABLE "Booking" DROP COLUMN IF EXISTS "boardingStopId",
DROP COLUMN IF EXISTS "dropOffStopId";

ALTER TABLE "Route" DROP COLUMN IF EXISTS "type";

ALTER TABLE "Trip" DROP COLUMN IF EXISTS "type";

-- DropTable
DROP TABLE IF EXISTS "TripSeat";
DROP TABLE IF EXISTS "BoardingPoint";
DROP TABLE IF EXISTS "BusSeatLayout";

-- DropEnum
DROP TYPE IF EXISTS "TripType";
DROP TYPE IF EXISTS "TripSeatStatus";
DROP TYPE IF EXISTS "PointType";
