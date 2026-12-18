import "server-only";

import type { PageResult, Trip } from "../auth/services/api-client";
import { serverApiRequest } from "../../lib/server-api";
import { isUpcomingDeparture } from "./upcoming-trip";

export type HomeBookingSummaryItem = {
  id: string;
  pnr: string;
  customerName: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
};

export type HomeUpcomingPackageItem = {
  id: string;
  tripCode: string;
  name: string;
  source: string;
  destination: string;
  travelDate: string;
  totalSeats: number | null;
  availableSeats: number | null;
};

export type BookingDashboardSummary = {
  todayBookings: number;
  todaySales: number;
  activeBuses: number;
  upcomingTrips: number;
  activeBranchName?: string | null;
  pendingCollection?: number;
  pendingCollectionCustomers?: number;
  pendingCollectionSince?: string | null;
  pendingCancellations?: number;
  recentTodayBookings?: HomeBookingSummaryItem[];
  upcomingPackages?: HomeUpcomingPackageItem[];
};

export type SuperAdminDashboardSummary = {
  totalAgencies: number;
  activeAgencies: number;
  totalBranches: number;
  totalAgents: number;
  totalBuses: number;
  totalDrivers: number;
  totalRoutes: number;
  totalTrips: number;
};

export async function loadUpcomingTrips(): Promise<{
  trips: Trip[];
  error?: string;
}> {
  try {
    const result = await serverApiRequest<{ data: Trip[] }>(
      `/api/trips?status=SCHEDULED&limit=6`,
    );
    return { trips: result.data.filter((trip) => isUpcomingDeparture(trip)) };
  } catch (error) {
    return {
      trips: [],
      error:
        error instanceof Error
          ? error.message
          : "Unable to load upcoming tours",
    };
  }
}

export async function loadInitialTripsPage(): Promise<{
  page: PageResult<Trip> | null;
  error?: string;
}> {
  try {
    return {
      page: await serverApiRequest<PageResult<Trip>>(
        "/api/trips?page=1&limit=20",
      ),
    };
  } catch (error) {
    return {
      page: null,
      error: error instanceof Error ? error.message : "Unable to load tours",
    };
  }
}

export async function loadBookingDashboardSummary(): Promise<{
  summary: BookingDashboardSummary | null;
  error?: string;
}> {
  try {
    return {
      summary: await serverApiRequest<BookingDashboardSummary>(
        "/api/bookings/summary",
      ),
    };
  } catch (error) {
    return {
      summary: null,
      error:
        error instanceof Error ? error.message : "Unable to load dashboard",
    };
  }
}

export async function loadSuperAdminDashboardSummary(): Promise<{
  summary: SuperAdminDashboardSummary | null;
  error?: string;
}> {
  try {
    return {
      summary: await serverApiRequest<SuperAdminDashboardSummary>(
        "/api/dashboard/summary",
      ),
    };
  } catch (error) {
    return {
      summary: null,
      error:
        error instanceof Error ? error.message : "Unable to load dashboard",
    };
  }
}
