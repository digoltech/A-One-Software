import { PrismaClient, type Prisma, RecordStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env", "apps/api/.env"] });

if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_DEMO_SEED !== "true"
) {
  throw new Error(
    "Demo seeding is disabled in production unless ALLOW_DEMO_SEED=true",
  );
}

const databaseUrl = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!databaseUrl)
  throw new Error("DATABASE_URL or DIRECT_URL is required to seed");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

const routes = [
  {
    code: "AMD-SRT",
    name: "Ahmedabad to Surat Express",
    source: "Ahmedabad",
    destination: "Surat",
    description: "Evening service via Nadiad, Anand and Bharuch.",
    stops: [
      {
        name: "Ahmedabad Central",
        city: "Ahmedabad",
        address: "Geeta Mandir Bus Stand",
        minutes: 0,
      },
      {
        name: "Nadiad",
        city: "Nadiad",
        address: "Nadiad Bus Station",
        minutes: 55,
      },
      {
        name: "Anand",
        city: "Anand",
        address: "Anand Bus Station",
        minutes: 85,
      },
      {
        name: "Bharuch",
        city: "Bharuch",
        address: "Bharuch Bus Station",
        minutes: 180,
      },
      {
        name: "Surat Central",
        city: "Surat",
        address: "Surat Central Bus Station",
        minutes: 245,
      },
    ],
  },
  {
    code: "AMD-RJK",
    name: "Ahmedabad to Rajkot",
    source: "Ahmedabad",
    destination: "Rajkot",
    description: "Daily intercity service via Limbdi and Chotila.",
    stops: [
      {
        name: "Ahmedabad Central",
        city: "Ahmedabad",
        address: "Geeta Mandir Bus Stand",
        minutes: 0,
      },
      {
        name: "Limbdi",
        city: "Limbdi",
        address: "Limbdi Bus Stand",
        minutes: 95,
      },
      {
        name: "Chotila",
        city: "Chotila",
        address: "Chotila Bus Stand",
        minutes: 160,
      },
      {
        name: "Rajkot Central",
        city: "Rajkot",
        address: "Rajkot Bus Port",
        minutes: 255,
      },
    ],
  },
  {
    code: "SRT-VAD",
    name: "Surat to Vadodara",
    source: "Surat",
    destination: "Vadodara",
    description: "Morning service with a stop in Bharuch.",
    stops: [
      {
        name: "Surat Central",
        city: "Surat",
        address: "Surat Central Bus Station",
        minutes: 0,
      },
      {
        name: "Bharuch",
        city: "Bharuch",
        address: "Bharuch Bus Station",
        minutes: 75,
      },
      {
        name: "Vadodara Central",
        city: "Vadodara",
        address: "Vadodara Central Bus Station",
        minutes: 150,
      },
    ],
  },
] as const;

function dateAt(day: Date, hour: number, minute = 0) {
  const date = new Date(day);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
}

function dayOffset(offset: number) {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() + offset);
  return day;
}

async function seedRoute(definition: (typeof routes)[number]) {
  const route = await prisma.route.upsert({
    where: { code: definition.code },
    update: {},
    create: {
      code: definition.code,
      name: definition.name,
      source: definition.source,
      destination: definition.destination,
      description: definition.description,
    },
  });
  const stops = [];
  for (const [index, item] of definition.stops.entries()) {
    const stop = await prisma.stop.upsert({
      where: { routeId_sequence: { routeId: route.id, sequence: index + 1 } },
      update: {},
      create: {
        routeId: route.id,
        sequence: index + 1,
        name: item.name,
        city: item.city,
        address: item.address,
        estimatedMinutesFromOrigin: item.minutes,
      },
    });
    await prisma.boardingPoint.upsert({
      where: { stopId_pointType: { stopId: stop.id, pointType: "BOTH" } },
      update: {},
      create: { stopId: stop.id, pointType: "BOTH", timeOffset: item.minutes },
    });
    stops.push(stop);
  }
  return { route, stops };
}

async function seedBus(
  branchId: string,
  number: string,
  registration: string,
  type: "SEATER" | "SLEEPER",
) {
  const bus = await prisma.bus.upsert({
    where: { busNumber: number },
    update: {},
    create: {
      branchId,
      branchIds: [branchId],
      busNumber: number,
      registrationNumber: registration,
      busType: type,
      totalSeats: 32,
      make: "Tata",
      model: type === "SLEEPER" ? "Starbus Sleeper" : "Starbus Ultra",
      year: 2024,
      color: "White",
      amenities: ["Air conditioning", "Charging point", "Water bottle"],
      description:
        type === "SLEEPER"
          ? "Air conditioned overnight coach"
          : "Air conditioned intercity coach",
    },
  });
  await prisma.busSeatLayout.upsert({
    where: { busId: bus.id },
    update: {},
    create: {
      busId: bus.id,
      rows: 8,
      columns: 4,
      disabledSeats: [],
      seatDetails: {},
    },
  });
  return bus;
}

async function seedDriver(
  branchId: string,
  firstName: string,
  lastName: string,
  phone: string,
  licenseNumber: string,
) {
  return prisma.driver.upsert({
    where: { licenseNumber },
    update: {},
    create: {
      branchId,
      branchIds: [branchId],
      firstName,
      lastName,
      phone,
      licenseNumber,
      licenseExpiryDate: new Date("2030-12-31T00:00:00.000Z"),
    },
  });
}

type SeedTrip = {
  branchId: string;
  routeId: string;
  busId: string;
  driverId: string;
  code: string;
  fare: number;
  departureHour: number;
  arrivalHour: number;
  arrivalNextDay?: boolean;
};

async function seedTrip(input: SeedTrip, day: Date) {
  const stamp = day.toISOString().slice(0, 10).replaceAll("-", "");
  const tripCode = `A1-${input.code}-${stamp}`;
  const arrivalDay = new Date(day);
  if (input.arrivalNextDay) arrivalDay.setUTCDate(arrivalDay.getUTCDate() + 1);
  return prisma.trip.upsert({
    where: { tripCode },
    update: {},
    create: {
      branchId: input.branchId,
      branchIds: [input.branchId],
      routeId: input.routeId,
      busId: input.busId,
      driverId: input.driverId,
      tripCode,
      travelDate: day,
      departureTime: dateAt(day, input.departureHour),
      arrivalTime: dateAt(arrivalDay, input.arrivalHour),
      fare: input.fare,
    },
  });
}

async function seedBooking(input: {
  trip: Awaited<ReturnType<typeof seedTrip>>;
  branchId: string;
  userId: string;
  boardingStopId: string;
  dropOffStopId: string;
  passengers: {
    seatName: string;
    firstName: string;
    lastName: string;
    age: number;
    gender: string;
    phone: string;
  }[];
  paid: number;
  suffix: string;
}) {
  const pnr = `A1${input.trip.tripCode.replaceAll("-", "").slice(-16)}${input.suffix}`;
  if (await prisma.booking.findUnique({ where: { pnr } })) return;
  const fare = Number(input.trip.fare) * input.passengers.length;
  const tax = Math.round(fare * 0.05 * 100) / 100;
  const commission = Math.round(fare * 0.05 * 100) / 100;
  const total = fare + tax;
  const seatNames = input.passengers.map((passenger) => passenger.seatName);
  await prisma.$transaction(async (tx) => {
    const occupied = await tx.tripSeat.count({
      where: {
        tripId: input.trip.id,
        seatName: { in: seatNames },
        status: { not: "AVAILABLE" },
      },
    });
    if (occupied)
      throw new Error(`Demo seats already occupied for ${input.trip.tripCode}`);
    const booking = await tx.booking.create({
      data: {
        pnr,
        idempotencyKey: `demo-${pnr}`,
        holdToken: `demo-hold-${pnr}`,
        branchId: input.branchId,
        tripId: input.trip.id,
        bookedById: input.userId,
        boardingStopId: input.boardingStopId,
        dropOffStopId: input.dropOffStopId,
        baseFare: fare,
        totalAmount: total,
        taxRate: 5,
        taxAmount: tax,
        commissionType: "PERCENTAGE",
        commissionRate: 5,
        commissionAmount: commission,
        passengers: { create: input.passengers },
      },
    });
    for (const seatName of seatNames) {
      await tx.tripSeat.upsert({
        where: { tripId_seatName: { tripId: input.trip.id, seatName } },
        update: {
          status: "BOOKED",
          bookingId: booking.id,
          holdToken: null,
          heldById: null,
          holdExpiresAt: null,
        },
        create: {
          tripId: input.trip.id,
          seatName,
          status: "BOOKED",
          bookingId: booking.id,
        },
      });
    }
    await tx.agentCommission.create({
      data: {
        bookingId: booking.id,
        agentId: input.userId,
        amount: commission,
      },
    });
    const ledger: Prisma.FinanceLedgerCreateManyInput[] = [
      {
        branchId: input.branchId,
        bookingId: booking.id,
        type: "COMMISSION",
        party: "AGENT",
        partyId: input.userId,
        amount: commission,
        description: `Commission earned for booking ${pnr}`,
      },
      {
        branchId: input.branchId,
        bookingId: booking.id,
        type: "OPERATOR_PAYABLE",
        party: "OPERATOR",
        partyId: "default",
        amount: total - tax - commission,
        description: `Operator payable accrued for booking ${pnr}`,
      },
    ];
    if (input.paid > 0) {
      await tx.paymentRecord.create({
        data: {
          bookingId: booking.id,
          amount: input.paid,
          method: "CASH",
          reference: `DEMO-${pnr}`,
          recordedById: input.userId,
        },
      });
      ledger.push({
        branchId: input.branchId,
        bookingId: booking.id,
        type: "PAYMENT",
        amount: input.paid,
        description: `Payment received for booking ${pnr}`,
      });
    }
    await tx.financeLedger.createMany({ data: ledger });
  });
}

async function main() {
  const company = await prisma.companyProfile.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      isInitialized: true,
      name: "A-One Travel Lines",
      legalName: "A-One Fleet Operations Pvt Ltd",
      phone: "+919876543210",
      email: "contact@a-one.local",
      currency: "INR",
      city: "Ahmedabad",
      state: "Gujarat",
      brandColor: "#D32F2F",
    },
  });

  const branchHQ = await prisma.branch.upsert({
    where: { code: "HQ-01" },
    update: {},
    create: {
      name: "Central Terminal Ahmedabad",
      code: "HQ-01",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      phone: "+919876543210",
      status: RecordStatus.ACTIVE,
    },
  });

  const branchSurat = await prisma.branch.upsert({
    where: { code: "SRT-01" },
    update: {},
    create: {
      name: "Surat Ring Road Counter",
      code: "SRT-01",
      city: "Surat",
      state: "Gujarat",
      country: "India",
      phone: "+919876543211",
      status: RecordStatus.ACTIVE,
    },
  });

  const agent =
    (await prisma.user.findFirst({
      where: { deletedAt: null, role: { code: "AGENT" } },
    })) ??
    (await prisma.user.findFirst({
      where: {
        deletedAt: null,
        role: { code: { in: ["BRANCH_ADMIN", "ADMIN"] } },
      },
    }));

  if (!agent) {
    throw new Error(
      "Run `bun run prisma:seed` first to create administrative and agent users.",
    );
  }

  await prisma.financeSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      gstRate: 5,
      gstAfterDiscount: true,
      commissionType: "PERCENTAGE",
      commissionValue: 5,
    },
  });

  // Cancellation tiers
  for (const [hours, fee] of [
    [48, 10],
    [12, 25],
    [0, 50],
  ]) {
    await prisma.cancellationTier.upsert({
      where: {
        hoursBeforeDeparture: hours,
      },
      update: {},
      create: {
        hoursBeforeDeparture: hours,
        feePercent: fee,
      },
    });
  }

  const [routeAmdSrt, routeAmdRjk, routeSrtVad] = await Promise.all([
    seedRoute(routes[0]),
    seedRoute(routes[1]),
    seedRoute(routes[2]),
  ]);

  const [bus1, bus2, bus3, driver1, driver2, driver3] = await Promise.all([
    seedBus(branchHQ.id, "A1-101", "GJ-01-AB-1234", "SEATER"),
    seedBus(branchHQ.id, "A1-202", "GJ-01-CD-5678", "SLEEPER"),
    seedBus(branchSurat.id, "A1-301", "GJ-05-EF-9012", "SEATER"),
    seedDriver(
      branchHQ.id,
      "Rajesh",
      "Patel",
      "+919876540001",
      "DL-GJ-01-2020-001",
    ),
    seedDriver(
      branchHQ.id,
      "Suresh",
      "Kumar",
      "+919876540002",
      "DL-GJ-01-2020-002",
    ),
    seedDriver(
      branchSurat.id,
      "Vikram",
      "Singh",
      "+919876540003",
      "DL-GJ-05-2020-003",
    ),
  ]);

  const trips = await Promise.all([
    seedTrip(
      {
        branchId: branchHQ.id,
        routeId: routeAmdSrt.route.id,
        busId: bus1.id,
        driverId: driver1.id,
        code: "AMD-SRT-01",
        fare: 450,
        departureHour: 6,
        arrivalHour: 10,
      },
      dayOffset(1),
    ),
    seedTrip(
      {
        branchId: branchHQ.id,
        routeId: routeAmdRjk.route.id,
        busId: bus2.id,
        driverId: driver2.id,
        code: "AMD-RJK-01",
        fare: 650,
        departureHour: 14,
        arrivalHour: 18,
      },
      dayOffset(2),
    ),
    seedTrip(
      {
        branchId: branchSurat.id,
        routeId: routeSrtVad.route.id,
        busId: bus3.id,
        driverId: driver3.id,
        code: "SRT-VAD-01",
        fare: 300,
        departureHour: 8,
        arrivalHour: 11,
      },
      dayOffset(1),
    ),
  ]);

  // Seed demo bookings
  await seedBooking({
    trip: trips[0],
    branchId: branchHQ.id,
    userId: agent.id,
    boardingStopId: routeAmdSrt.stops[0].id,
    dropOffStopId: routeAmdSrt.stops.at(-1)!.id,
    passengers: [
      {
        seatName: "A1",
        firstName: "Aarav",
        lastName: "Shah",
        age: 32,
        gender: "MALE",
        phone: "+919800000001",
      },
      {
        seatName: "A2",
        firstName: "Diya",
        lastName: "Shah",
        age: 28,
        gender: "FEMALE",
        phone: "+919800000002",
      },
    ],
    paid: 945,
    suffix: "01",
  });

  console.info(
    "Demo fixtures seeded successfully for A-One Standalone Operating System.",
  );
}

main()
  .catch((e) => {
    console.error("Demo seed execution failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
