"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  UserCheck,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { CustomSelect } from "../../src/ui/CustomSelect";

type SetupStep = 1 | 2 | 3 | 4;

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<SetupStep>(1);
  const [checking, setChecking] = useState(true);
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [form, setForm] = useState({
    // Step 1: Company Profile
    companyName: "A-One",
    legalName: "",
    gstNumber: "",
    phone: "",
    email: "",
    currency: "INR",
    address: "",
    city: "",
    state: "",

    // Step 2: Master Admin
    adminFirstName: "",
    adminLastName: "",
    adminEmail: "",
    adminPassword: "",
    confirmPassword: "",

    // Step 3: Branch
    branchName: "Central Terminal",
    branchCode: "HQ",
  });

  useEffect(() => {
    fetch("/api/setup/status")
      .then((res) => res.json())
      .then((data) => {
        if (data.isInitialized) {
          setAlreadyInitialized(true);
        }
      })
      .catch(() => {
        // Fallback if status check fails
      })
      .finally(() => {
        setChecking(false);
      });
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError(null);
  };

  const validateStep1 = () => {
    if (!form.companyName.trim()) {
      setError("Please provide a company name.");
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (!form.adminFirstName.trim() || !form.adminLastName.trim()) {
      setError("Please provide first and last name for the administrator.");
      return false;
    }
    if (!form.adminEmail.trim() || !form.adminEmail.includes("@")) {
      setError("Please enter a valid administrator email address.");
      return false;
    }
    if (form.adminPassword.length < 8) {
      setError("Admin password must be at least 8 characters long.");
      return false;
    }
    if (form.adminPassword !== form.confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }
    return true;
  };

  const validateStep3 = () => {
    if (!form.branchName.trim()) {
      setError("Please provide a name for the primary branch / station.");
      return false;
    }
    if (!form.branchCode.trim()) {
      setError(
        "Please provide a unique code for the primary branch (e.g. HQ).",
      );
      return false;
    }
    return true;
  };

  const nextStep = () => {
    setError(null);
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
  };

  const prevStep = () => {
    setError(null);
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep3()) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/setup/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: form.companyName.trim(),
          legalName: form.legalName.trim() || undefined,
          gstNumber: form.gstNumber.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          currency: form.currency.trim() || "INR",
          address: form.address.trim() || undefined,
          city: form.city.trim() || undefined,
          state: form.state.trim() || undefined,
          adminFirstName: form.adminFirstName.trim(),
          adminLastName: form.adminLastName.trim(),
          adminEmail: form.adminEmail.trim(),
          adminPassword: form.adminPassword,
          branchName: form.branchName.trim(),
          branchCode: form.branchCode.trim().toUpperCase(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error?.message ||
            result.message ||
            "Failed to initialize setup.",
        );
      }

      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Initialization failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-100">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-red-500" />
          <p className="text-sm font-medium">
            Checking system installation state...
          </p>
        </div>
      </div>
    );
  }

  if (alreadyInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-xl p-8 text-center shadow-2xl">
          <ShieldCheck className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-100 mb-2">
            System Already Initialized
          </h1>
          <p className="text-slate-400 mb-6 text-sm">
            A-One is already configured and the first-run installation is
            permanently locked.
          </p>
          <button
            onClick={() => router.push("/auth/login")}
            className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition"
          >
            Go to Admin Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between py-6 sm:py-10 px-3 sm:px-6">
      <div className="max-w-2xl w-full mx-auto">
        {/* Header Branding */}
        <div className="flex items-center justify-center gap-3 mb-6 sm:mb-8">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-red-600 flex items-center justify-center text-white font-black text-lg sm:text-xl shadow-lg shadow-red-900/30">
            A1
          </div>
          <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-100">
            A-One{" "}
            <span className="text-red-500 font-semibold text-sm sm:text-base ml-1">
              Setup
            </span>
          </span>
        </div>

        {/* Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-10 shadow-2xl">
          {step < 4 && (
            <>
              {/* Stepper Header */}
              <div className="flex items-center justify-between mb-6 sm:mb-8 pb-4 sm:pb-6 border-b border-slate-800 gap-2">
                <div
                  className={`flex items-center gap-1.5 sm:gap-2 ${step >= 1 ? "text-red-400 font-semibold" : "text-slate-500"}`}
                >
                  <Building2 className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                  <span className="text-xs sm:text-sm font-medium">
                    1. Company
                  </span>
                </div>
                <div
                  className={`h-0.5 flex-1 max-w-[48px] min-w-[12px] ${step >= 2 ? "bg-red-500" : "bg-slate-800"}`}
                />
                <div
                  className={`flex items-center gap-1.5 sm:gap-2 ${step >= 2 ? "text-red-400 font-semibold" : "text-slate-500"}`}
                >
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                  <span className="text-xs sm:text-sm font-medium">
                    2. Admin
                  </span>
                </div>
                <div
                  className={`h-0.5 flex-1 max-w-[48px] min-w-[12px] ${step >= 3 ? "bg-red-500" : "bg-slate-800"}`}
                />
                <div
                  className={`flex items-center gap-1.5 sm:gap-2 ${step >= 3 ? "text-red-400 font-semibold" : "text-slate-500"}`}
                >
                  <MapPin className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                  <span className="text-xs sm:text-sm font-medium">
                    3. Terminal
                  </span>
                </div>
              </div>

              {error && (
                <div className="mb-6 p-4 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-sm flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}

          {/* STEP 1: Company Profile */}
          {step === 1 && (
            <div>
              <h2 className="text-xl font-bold text-slate-100 mb-1">
                Company Profile
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                Configure your transport operator company details.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    name="companyName"
                    value={form.companyName}
                    onChange={handleChange}
                    placeholder="e.g. A-One Travel Lines"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Legal Entity Name
                    </label>
                    <input
                      type="text"
                      name="legalName"
                      value={form.legalName}
                      onChange={handleChange}
                      placeholder="e.g. A-One Transport Pvt Ltd"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      GST / Tax ID
                    </label>
                    <input
                      type="text"
                      name="gstNumber"
                      value={form.gstNumber}
                      onChange={handleChange}
                      placeholder="Optional GSTIN"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="+91 9876543210"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Support Email
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="support@a-one.com"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Operating Currency
                  </label>
                  <CustomSelect
                    name="currency"
                    value={form.currency}
                    onChange={handleChange}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 focus:outline-none focus:border-red-500 text-sm"
                  >
                    <option value="INR">INR (₹) - Indian Rupee</option>
                    <option value="USD">USD ($) - US Dollar</option>
                    <option value="EUR">EUR (€) - Euro</option>
                    <option value="GBP">GBP (£) - British Pound</option>
                    <option value="AED">AED (د.إ) - UAE Dirham</option>
                  </CustomSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Headquarters Address
                  </label>
                  <input
                    type="text"
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Head office street address"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      City
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={form.city}
                      onChange={handleChange}
                      placeholder="City"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      State / Region
                    </label>
                    <input
                      type="text"
                      name="state"
                      value={form.state}
                      onChange={handleChange}
                      placeholder="State"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={nextStep}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-sm transition"
                >
                  Continue to Admin Setup
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Master Administrator */}
          {step === 2 && (
            <div>
              <h2 className="text-xl font-bold text-slate-100 mb-1">
                Master Administrator
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                Create your root administrator account with full control over
                A-One.
              </p>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      First Name *
                    </label>
                    <input
                      type="text"
                      name="adminFirstName"
                      value={form.adminFirstName}
                      onChange={handleChange}
                      placeholder="First Name"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      name="adminLastName"
                      value={form.adminLastName}
                      onChange={handleChange}
                      placeholder="Last Name"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Administrator Email *
                  </label>
                  <input
                    type="email"
                    name="adminEmail"
                    value={form.adminEmail}
                    onChange={handleChange}
                    placeholder="admin@a-one.com"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    This will be used to log into the A-One dashboard.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Password *
                    </label>
                    <input
                      type="password"
                      name="adminPassword"
                      value={form.adminPassword}
                      onChange={handleChange}
                      placeholder="••••••••"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      name="confirmPassword"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      placeholder="••••••••"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse sm:flex-row justify-between gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={nextStep}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-sm transition"
                >
                  Continue to Terminal Setup
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Central Terminal */}
          {step === 3 && (
            <form onSubmit={handleSubmit}>
              <h2 className="text-xl font-bold text-slate-100 mb-1">
                Central Terminal / Depot
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                Every fleet booking and ticket is associated with a counter or
                station. Set up your main hub.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Branch / Station Name *
                  </label>
                  <input
                    type="text"
                    name="branchName"
                    value={form.branchName}
                    onChange={handleChange}
                    placeholder="e.g. Central Terminal / Headquarters"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Branch Code *
                  </label>
                  <input
                    type="text"
                    name="branchCode"
                    value={form.branchCode}
                    onChange={handleChange}
                    placeholder="e.g. HQ or MAIN"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm uppercase"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    A short 2-6 character code used on booking tickets and
                    reference codes.
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse sm:flex-row justify-between gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={submitting}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-sm transition disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Bootstrapping A-One...
                    </>
                  ) : (
                    <>
                      Complete Installation
                      <CheckCircle2 className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 4: Complete */}
          {step === 4 && (
            <div className="text-center py-6">
              <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-slate-100 mb-2">
                Installation Complete!
              </h2>
              <p className="text-slate-400 mb-6 text-sm max-w-md mx-auto">
                A-One transport operating system is successfully configured. You
                can now log into the administrative control desk.
              </p>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 mb-6 text-left max-w-sm mx-auto text-xs space-y-1.5 text-slate-300">
                <div>
                  <span className="text-slate-500">Company:</span>{" "}
                  {form.companyName}
                </div>
                <div>
                  <span className="text-slate-500">Admin Email:</span>{" "}
                  {form.adminEmail}
                </div>
                <div>
                  <span className="text-slate-500">Main Terminal:</span>{" "}
                  {form.branchName} ({form.branchCode.toUpperCase()})
                </div>
              </div>
              <button
                onClick={() => router.push("/auth/login")}
                className="w-full max-w-xs py-2.5 px-6 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition"
              >
                Go to Sign In
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-slate-600 mt-8">
          A-One Fleet & Booking Operating System • Standalone Single-Tenant
          Edition
        </p>
      </div>
    </div>
  );
}
