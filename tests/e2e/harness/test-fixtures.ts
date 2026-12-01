/**
 * Standard Test Fixtures for A-One Standalone E2E Tests.
 *
 * Provides realistic pre-configured records for CompanyProfile, Branch,
 * User (ADMIN, BRANCH_ADMIN, AGENT), Bus, Driver, Route, Stop, and Trip.
 */

import type { MockDatabase } from "./mock-db.js";

export const companyProfileFixture = {
  id: "default",
  legalName: "A-One Transport & Tours Ltd",
  tradeName: "A-One",
  gstNumber: "24AAAAA0000A1Z5",
  currency: "INR",
  address: "123 Central Terminal Way, Ahmedabad, Gujarat 380001",
  phone: "+919876543210",
  email: "contact@a-one.com",
  brandColor: "#D32F2F",
  discountCeilingPercent: 20,
  cancellationPolicy: "STANDARD",
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const hqBranchFixture = {
  id: "branch-hq",
  name: "Central Terminal Depot",
  code: "HQ-01",
  address: "Platform 1, Central Bus Station, Ahmedabad",
  phone: "+919876543210",
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const counterBranchFixture = {
  id: "branch-counter-1",
  name: "Station Counter Desk",
  code: "ST-01",
  address: "Booking Counter 4, Railway Station Road, Surat",
  phone: "+919876543220",
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const adminUserFixture = {
  id: "usr-admin-1",
  email: "admin@a-one.com",
  fullName: "Master System Administrator",
  firstName: "Master",
  lastName: "Administrator",
  role: "ADMIN",
  roleScope: "GLOBAL",
  branchId: null,
  branchIds: [],
  status: "ACTIVE",
  emailVerifiedAt: new Date(),
  onboardingCompleted: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const branchAdminUserFixture = {
  id: "usr-br-admin-1",
  email: "manager@a-one.com",
  fullName: "Depot Manager",
  firstName: "Depot",
  lastName: "Manager",
  role: "BRANCH_ADMIN",
  roleScope: "BRANCH",
  branchId: "branch-hq",
  branchIds: ["branch-hq"],
  status: "ACTIVE",
  emailVerifiedAt: new Date(),
  onboardingCompleted: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const counterAgentUserFixture = {
  id: "usr-agent-1",
  email: "agent@a-one.com",
  fullName: "Counter Ticketing Agent",
  firstName: "Counter",
  lastName: "Agent",
  role: "AGENT",
  roleScope: "BRANCH",
  branchId: "branch-counter-1",
  branchIds: ["branch-counter-1"],
  status: "ACTIVE",
  emailVerifiedAt: new Date(),
  onboardingCompleted: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const busFixture = {
  id: "bus-1",
  busNumber: "A1-101",
  registrationNumber: "GJ-01-AB-1234",
  make: "Volvo",
  model: "9600 B11R",
  totalSeats: 36,
  deckType: "SINGLE",
  branchId: "branch-hq",
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const driverFixture = {
  id: "drv-1",
  fullName: "Rajesh Kumar",
  licenseNumber: "GJ0120150012345",
  phone: "+919876543211",
  branchId: "branch-hq",
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const routeFixture = {
  id: "route-1",
  code: "AMD-SRT-01",
  name: "Ahmedabad to Surat Express",
  source: "Ahmedabad",
  destination: "Surat",
  distanceKm: 280,
  estimatedDurationMinutes: 300,
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const stopsFixture = [
  {
    id: "stop-1",
    routeId: "route-1",
    name: "Ahmedabad Central Terminal",
    city: "Ahmedabad",
    category: "BOARDING",
    sequence: 1,
    status: "ACTIVE",
  },
  {
    id: "stop-2",
    routeId: "route-1",
    name: "Vadodara Highway Junction",
    city: "Vadodara",
    category: "TRANSIT",
    sequence: 2,
    status: "ACTIVE",
  },
  {
    id: "stop-3",
    routeId: "route-1",
    name: "Surat Central Station",
    city: "Surat",
    category: "DROP_OFF",
    sequence: 3,
    status: "ACTIVE",
  },
];

export const tripFixture = {
  id: "trip-1",
  tripCode: "TR-2026-0001",
  routeId: "route-1",
  busId: "bus-1",
  driverId: "drv-1",
  branchId: "branch-hq",
  departureTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
  arrivalTime: new Date(Date.now() + 29 * 60 * 60 * 1000),
  baseFare: 600,
  availableSeats: 36,
  status: "SCHEDULED",
  createdAt: new Date(),
  updatedAt: new Date(),
};

/**
 * Seeds a MockDatabase instance with standard baseline fixtures.
 */
export function seedStandardFixtures(db: MockDatabase) {
  db.tables.companyProfile.push({ ...companyProfileFixture });
  db.tables.branch.push({ ...hqBranchFixture }, { ...counterBranchFixture });
  db.tables.user.push(
    { ...adminUserFixture },
    { ...branchAdminUserFixture },
    { ...counterAgentUserFixture },
  );
  db.tables.bus.push({ ...busFixture });
  db.tables.driver.push({ ...driverFixture });
  db.tables.route.push({ ...routeFixture });
  for (const stop of stopsFixture) {
    db.tables.stop.push({ ...stop });
  }
  db.tables.trip.push({ ...tripFixture });
}
