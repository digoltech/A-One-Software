import type { Request, Response } from "express";
import { z } from "zod";
import { getSetupStatus, initializeSetup } from "../services/setup.service.js";
import { createSession, toAuthContext } from "../services/auth.service.js";
import { setAuthCookie } from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";

const setupSchema = z.object({
  companyName: z.string().min(1, "Company name is required"),
  legalName: z.string().optional(),
  gstNumber: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Invalid email").optional(),
  currency: z.string().default("INR"),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  adminFirstName: z.string().min(1, "Admin first name is required"),
  adminLastName: z.string().min(1, "Admin last name is required"),
  adminEmail: z.string().email("Valid admin email is required"),
  adminPassword: z.string().min(8, "Password must be at least 8 characters"),
  branchName: z.string().default("Central Terminal"),
  branchCode: z.string().default("MAIN"),
});

export async function getStatus(_request: Request, response: Response) {
  try {
    const status = await getSetupStatus();
    return response.json({ success: true, data: status });
  } catch {
    return sendError(
      response,
      500,
      "INTERNAL_ERROR",
      "Failed to check setup status",
    );
  }
}

export async function initialize(request: Request, response: Response) {
  try {
    const parsed = setupSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(
        response,
        400,
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message || "Invalid input",
      );
    }

    const { profile, branch, adminUser } = await initializeSetup(parsed.data);

    // Create session and set cookie for seamless login
    const authCtx = toAuthContext(
      adminUser as unknown as Parameters<typeof toAuthContext>[0],
    );
    const sessionToken = await createSession(authCtx, false);
    setAuthCookie(response, sessionToken, authCtx.role);

    return response.json({
      success: true,
      data: {
        initialized: true,
        companyName: profile.name,
        branchId: branch.id,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          role: authCtx.role,
        },
      },
    });
  } catch (error: unknown) {
    const err = error as { code?: string; message?: string };
    if (err?.code === "ALREADY_INITIALIZED") {
      return sendError(
        response,
        400,
        "ALREADY_INITIALIZED",
        "Application is already initialized",
      );
    }
    return sendError(
      response,
      500,
      "INITIALIZATION_FAILED",
      err?.message || "Failed to initialize setup",
    );
  }
}
