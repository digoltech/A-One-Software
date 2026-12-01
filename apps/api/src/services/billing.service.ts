import type { AuthContext } from "../types/auth.js";

export async function billingLock<T>(_key: string, run: () => Promise<T>): Promise<T> {
  return run();
}

export async function enqueueBillingJob(..._args: any[]) {
  return;
}

export async function queueBillingEmail(..._args: any[]) {
  return;
}

export async function listBillingPlans(..._args: any[]) {
  return [];
}

export async function saveBillingPlan(..._args: any[]) {
  return null;
}

export async function publishBillingPrice(..._args: any[]) {
  return null;
}

export async function billingSummary(_context: AuthContext) {
  return {
    status: "ACTIVE",
    planName: "A-One Standalone License",
    access: "PAID",
    billingInterval: "PERPETUAL",
  };
}

export async function createBillingCheckout(..._args: any[]) {
  throw new Error("SaaS billing is disabled in standalone mode");
}

export async function verifyBillingCheckout(..._args: any[]) {
  throw new Error("SaaS billing is disabled in standalone mode");
}

export async function reconcileAttempt(..._args: any[]) {
  return;
}

export async function cancelBilling(..._args: any[]) {
  return;
}

export async function reconcileAgency(..._args: any[]) {
  return;
}

export async function refreshBilling(_context: AuthContext) {
  return { status: "ACTIVE", access: "PAID" };
}
