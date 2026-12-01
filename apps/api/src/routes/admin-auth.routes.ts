import { Router } from "express";

export const adminAuthRouter = Router();

adminAuthRouter.all("*", (_req, res) => {
  res.status(410).json({ error: "Super-admin endpoints are deprecated in standalone A-One" });
});
