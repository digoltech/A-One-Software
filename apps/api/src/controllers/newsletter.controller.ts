import type { Request, Response } from "express";
import { z } from "zod";
import { sendError } from "../utils/api-response.js";

const emailSchema = z.object({
  email: z.string().trim().pipe(z.email().max(254)),
});
const tokenSchema = z.object({ token: z.string().min(40) });

export async function subscribe(request: Request, response: Response) {
  const parsed = emailSchema.safeParse(request.body);
  if (!parsed.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Enter a valid email address",
    );
  return sendError(
    response,
    410,
    "FEATURE_REMOVED",
    "Newsletter subscriptions are disabled in this standalone deployment.",
  );
}

export async function confirm(request: Request, response: Response) {
  const parsed = tokenSchema.safeParse(request.body);
  if (!parsed.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Invalid confirmation link",
    );
  return sendError(
    response,
    410,
    "FEATURE_REMOVED",
    "Newsletter subscriptions are disabled in this standalone deployment.",
  );
}

export async function unsubscribe(request: Request, response: Response) {
  const parsed = tokenSchema.safeParse(request.body);
  if (!parsed.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Invalid unsubscribe link",
    );
  return response.json({ success: true, data: { unsubscribed: true } });
}
