import { Router, type Request, type Response } from "express";

export const billingRouter = Router();

export async function razorpayWebhook(_request: Request, response: Response) {
  return response.status(200).json({ received: true });
}
