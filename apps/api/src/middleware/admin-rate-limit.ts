import type { Request, Response, NextFunction } from "express";

export async function adminAudit() {
  return;
}

export async function consumeAdminLimit() {
  return;
}

export function adminLimit() {
  return (_req: Request, _res: Response, next: NextFunction) => next();
}
