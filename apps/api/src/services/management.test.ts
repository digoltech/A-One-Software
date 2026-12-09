import { describe, expect, test } from "bun:test";
import {
  assertBranchCanDelete,
  canManageAgency,
  canManageBranch,
  normalizeStatus,
} from "./management.service.js";

describe("management access helpers", () => {
  test("status normalization accepts only supported values", () => {
    expect(normalizeStatus("ACTIVE")).toBe("ACTIVE");
    expect(normalizeStatus("INACTIVE")).toBe("INACTIVE");
    expect(normalizeStatus("ALL")).toBe("ALL");
    expect(normalizeStatus(undefined)).toBeUndefined();
    expect(normalizeStatus("UNKNOWN")).toBeUndefined();
  });

  test("super admin can manage any agency and branch", () => {
    const context: Parameters<typeof canManageAgency>[0] = {
      userId: "u1",
      email: "admin@example.com",
      firstName: "Super",
      lastName: "Admin",
      role: "SUPER_ADMIN",
      agencyId: null,
      branchId: null,
      permissions: ["agency:create", "agency:update"],
    };
    expect(canManageAgency(context, "agency-a")).toBe(true);
    expect(canManageBranch(context, "agency-a", "branch-a")).toBe(true);
  });

  test("agency admin is restricted to their owned agency", () => {
    const context: Parameters<typeof canManageAgency>[0] = {
      userId: "u2",
      email: "agency@example.com",
      firstName: "Agency",
      lastName: "Admin",
      role: "AGENCY_ADMIN",
      agencyId: "agency-a",
      branchId: null,
      permissions: ["agency:update"],
    };
    expect(canManageAgency(context, "agency-a")).toBe(true);
    expect(canManageAgency(context, "agency-b")).toBe(false);
    expect(canManageBranch(context, "agency-a", "branch-a")).toBe(true);
    expect(canManageBranch(context, "agency-b", "branch-b")).toBe(false);
  });
});

describe("branch deletion safety checks", () => {
  const now = new Date("2026-12-08T05:30:00.000Z");

  test("allows branch deletion when no in-progress trips, active holds, or upcoming booked trips exist", async () => {
    let capturedUpcomingWhere: unknown;
    const tx = {
      trip: {
        findMany: async (args: { where?: { status?: string } }) => {
          if (args.where?.status === "SCHEDULED") {
            capturedUpcomingWhere = args.where;
          }
          return [];
        },
      },
      tourHold: {
        count: async () => 0,
      },
    } as unknown as Parameters<typeof assertBranchCanDelete>[0];

    await expect(
      assertBranchCanDelete(tx, "branch-1", now),
    ).resolves.toBeUndefined();
    expect(capturedUpcomingWhere).toMatchObject({
      branchId: "branch-1",
      deletedAt: null,
      status: "SCHEDULED",
      OR: [
        { travelDate: { gte: new Date("2026-12-08T00:00:00.000Z") } },
        { returnDate: { gte: new Date("2026-12-08T00:00:00.000Z") } },
      ],
    });
  });

  test("reports exact blocking trips, holds, and confirmed bookings when branch deletion is blocked", async () => {
    const tx = {
      trip: {
        findMany: async (args: { where?: { status?: string } }) => {
          if (args.where?.status === "IN_PROGRESS") {
            return [{ tripCode: "LIVE-01" }];
          }
          return [
            {
              tripCode: "ABU-PKG-01",
              travelDate: new Date("2026-12-08T00:00:00.000Z"),
              _count: { bookings: 5 },
            },
          ];
        },
      },
      tourHold: {
        count: async () => 2,
      },
    } as unknown as Parameters<typeof assertBranchCanDelete>[0];

    await expect(assertBranchCanDelete(tx, "branch-1", now)).rejects.toThrow(
      "Resolve active journeys and reservations before deleting: 1 in-progress journey (LIVE-01); 2 active seat holds; 5 confirmed bookings on 1 upcoming journey (ABU-PKG-01 (2026-12-08))",
    );
  });
});
