"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import {
  getBookingDiscountCap,
  getFinanceSettings,
  saveBookingDiscountCap,
  saveFinanceSettings,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { CustomSelect } from "../../ui/CustomSelect";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RecordSkeleton } from "../../ui/Skeleton";

const RETENTION_STORAGE_KEY = "aone_soft_delete_retention_days";

type TierRow = {
  hoursBeforeDeparture: string;
  feePercent: string;
};

type AdvancedSubTab =
  | "retention"
  | "gst"
  | "childPricing"
  | "commission"
  | "discount"
  | "cancellation";

const ADVANCED_TABS: { id: AdvancedSubTab; label: string }[] = [
  { id: "retention", label: "Deleted records" },
  { id: "gst", label: "Tax & GST" },
  { id: "childPricing", label: "Child pricing" },
  { id: "commission", label: "Commission" },
  { id: "discount", label: "Discounts" },
  { id: "cancellation", label: "Cancellation" },
];

/**
 * Centralized Advanced Software Control panel inside Settings -> Advanced
 * with tab-wise navigation matching the parent Settings pill tabs.
 */
export function AdvancedSoftwareControls() {
  const t = useTranslations();
  const { user } = useAuth();
  const agencyId = user?.agencyId || "default";
  const [subTab, setSubTab] = useState<AdvancedSubTab>("retention");

  const [retentionDays, setRetentionDays] = useState<string>("180");
  const [gstRate, setGstRate] = useState("0");
  const [gstAfterDiscount, setGstAfterDiscount] = useState(true);
  const [childWithSeatRate, setChildWithSeatRate] = useState("100");
  const [childWithoutSeatRate, setChildWithoutSeatRate] = useState("50");
  const [commissionType, setCommissionType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [commissionValue, setCommissionValue] = useState("0");
  const [tiers, setTiers] = useState<TierRow[]>([]);

  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [discountValue, setDiscountValue] = useState("0");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      getFinanceSettings(agencyId).catch(() => null),
      getBookingDiscountCap().catch(() => null),
    ])
      .then(([finRes, capRes]) => {
        if (!active) return;
        if (finRes?.settings) {
          if (typeof finRes.settings.softDeleteRetentionDays === "number") {
            setRetentionDays(String(finRes.settings.softDeleteRetentionDays));
          }
          setGstRate(String(finRes.settings.gstRate ?? "0"));
          setGstAfterDiscount(finRes.settings.gstAfterDiscount ?? true);
          if (typeof finRes.settings.childWithSeatRatePercent === "number") {
            setChildWithSeatRate(
              String(finRes.settings.childWithSeatRatePercent),
            );
          }
          if (typeof finRes.settings.childWithoutSeatRatePercent === "number") {
            setChildWithoutSeatRate(
              String(finRes.settings.childWithoutSeatRatePercent),
            );
          }
          setCommissionType(
            finRes.settings.commissionType === "FIXED" ? "FIXED" : "PERCENTAGE",
          );
          setCommissionValue(String(finRes.settings.commissionValue ?? "0"));
        }
        if (Array.isArray(finRes?.tiers)) {
          setTiers(
            finRes.tiers.map(
              (tier: {
                hoursBeforeDeparture: number | string;
                feePercent: number | string;
              }) => ({
                hoursBeforeDeparture: String(tier.hoursBeforeDeparture),
                feePercent: String(tier.feePercent),
              }),
            ),
          );
        }
        if (capRes) {
          setDiscountEnabled(Boolean(capRes.enabled));
          setDiscountType(capRes.type === "FIXED" ? "FIXED" : "PERCENTAGE");
          setDiscountValue(String(capRes.value ?? "0"));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agencyId]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSavedNotice("");

    const gst = Number(gstRate);
    const withSeat = Number(childWithSeatRate);
    const withoutSeat = Number(childWithoutSeatRate);
    const comm = Number(commissionValue);
    const disc = Number(discountValue);

    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      setError(t("GST must be between 0% and 100%."));
      return;
    }
    if (
      !Number.isFinite(withSeat) ||
      withSeat < 0 ||
      withSeat > 100 ||
      !Number.isFinite(withoutSeat) ||
      withoutSeat < 0 ||
      withoutSeat > 100
    ) {
      setError(t("Child fare percentages must be between 0% and 100%."));
      return;
    }
    if (
      !Number.isFinite(comm) ||
      comm < 0 ||
      (commissionType === "PERCENTAGE" && comm > 100)
    ) {
      setError(
        t(
          "Commission must be zero or greater, and a percentage cannot exceed 100%.",
        ),
      );
      return;
    }
    if (
      !Number.isFinite(disc) ||
      disc < 0 ||
      (discountEnabled && disc <= 0) ||
      (discountType === "PERCENTAGE" ? disc > 100 : disc > 100000)
    ) {
      setError(
        discountType === "PERCENTAGE"
          ? t("Enter a discount limit above 0% and no more than 100%.")
          : t("Enter a discount limit above ₹0 and no more than ₹100,000."),
      );
      return;
    }

    const validTiers = tiers
      .filter(
        (tier) => tier.hoursBeforeDeparture !== "" || tier.feePercent !== "",
      )
      .map((tier) => ({
        hoursBeforeDeparture: Number(tier.hoursBeforeDeparture || 0),
        feePercent: Number(tier.feePercent || 0),
      }));

    setSaving(true);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RETENTION_STORAGE_KEY, retentionDays);
      }
      await saveFinanceSettings({
        ...(user?.role === "SUPER_ADMIN" ? { agencyId } : {}),
        gstRate: gst,
        gstAfterDiscount,
        commissionType,
        commissionValue: comm,
        softDeleteRetentionDays: Number(retentionDays) || 180,
        childWithSeatRatePercent: withSeat,
        childWithoutSeatRatePercent: withoutSeat,
        tiers: validTiers,
      });
      await saveBookingDiscountCap({
        type: discountType,
        value: disc,
        enabled: discountEnabled,
      });
      setSavedNotice(t("Software controls saved"));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Unable to save software controls"),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="settings-card" onSubmit={handleSave}>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
          {t("Software controls")}
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: 13, opacity: 0.75 }}>
          {t(
            "Configure recovery time for deleted items, tax (GST), staff commission, discount limits, and cancellation fees.",
          )}
        </p>
      </div>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="state-message state-success" role="status">
          {savedNotice}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        <div>
          <nav
            className="settings-pill-tabs"
            role="tablist"
            aria-label={t("Software controls")}
            style={{ marginBottom: 20 }}
          >
            {ADVANCED_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={subTab === item.id}
                className={`settings-pill-tab${subTab === item.id ? " is-active" : ""}`}
                onClick={() => setSubTab(item.id)}
              >
                {t(item.label)}
              </button>
            ))}
          </nav>

          {/* 1. Deleted records retention */}
          {subTab === "retention" && (
            <section>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>
                {t("Deleted records recovery")}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: 12.5, opacity: 0.7 }}>
                {t(
                  "How long deleted bookings, tours, customers, buses, drivers, and staff can be restored before permanent removal.",
                )}
              </p>
              <label className="settings-field is-full">
                <span>{t("Keep deleted records recoverable for")}</span>
                <CustomSelect
                  value={retentionDays}
                  onChange={(event) => setRetentionDays(event.target.value)}
                >
                  <option value="30">{t("30 days (1 month)")}</option>
                  <option value="90">{t("90 days (3 months)")}</option>
                  <option value="180">{t("180 days (6 months)")}</option>
                  <option value="365">{t("365 days (1 year)")}</option>
                </CustomSelect>
              </label>
            </section>
          )}

          {/* 2. Child pricing */}
          {subTab === "childPricing" && (
            <section>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>
                {t("Child fare percentages")}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: 12.5, opacity: 0.7 }}>
                {t(
                  "Set what percentage of the adult fare is charged for children with a seat and children without a seat.",
                )}
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 12,
                }}
              >
                <label className="settings-field">
                  <span>{t("Children with seat (% of adult fare)")}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={childWithSeatRate}
                    onChange={(event) =>
                      setChildWithSeatRate(event.target.value)
                    }
                    placeholder="100"
                  />
                </label>
                <label className="settings-field">
                  <span>{t("Children without seat (% of adult fare)")}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={childWithoutSeatRate}
                    onChange={(event) =>
                      setChildWithoutSeatRate(event.target.value)
                    }
                    placeholder="50"
                  />
                </label>
              </div>
            </section>
          )}

          {/* 2. Tax & GST */}
          {subTab === "gst" && (
            <section>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>
                {t("Tax & GST")}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: 12.5, opacity: 0.7 }}>
                {t("Default GST applied to ticket bookings and invoices.")}
              </p>
              <div className="settings-form-grid">
                <label className="settings-field">
                  <span>{t("GST percentage (%)")}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="e.g. 5"
                    value={gstRate}
                    onChange={(event) => setGstRate(event.target.value)}
                  />
                </label>

                <label className="settings-field">
                  <span>{t("Apply GST on")}</span>
                  <CustomSelect
                    value={String(gstAfterDiscount)}
                    onChange={(event) =>
                      setGstAfterDiscount(event.target.value === "true")
                    }
                  >
                    <option value="true">{t("Price after discount")}</option>
                    <option value="false">
                      {t("Original price before discount")}
                    </option>
                  </CustomSelect>
                </label>
              </div>
            </section>
          )}

          {/* 3. Staff Commission */}
          {subTab === "commission" && (
            <section>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>
                {t("Staff commission")}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: 12.5, opacity: 0.7 }}>
                {t(
                  "Default commission earned by team members when they confirm a booking.",
                )}
              </p>
              <div className="settings-form-grid">
                <label className="settings-field">
                  <span>{t("Commission calculation type")}</span>
                  <CustomSelect
                    value={commissionType}
                    onChange={(event) =>
                      setCommissionType(
                        event.target.value as "PERCENTAGE" | "FIXED",
                      )
                    }
                  >
                    <option value="PERCENTAGE">
                      {t("Percentage of ticket fare (%)")}
                    </option>
                    <option value="FIXED">
                      {t("Fixed amount per seat (₹)")}
                    </option>
                  </CustomSelect>
                </label>

                <label className="settings-field">
                  <span>
                    {commissionType === "PERCENTAGE"
                      ? t("Commission rate (%)")
                      : t("Commission per seat (₹)")}
                  </span>
                  <input
                    type="number"
                    min="0"
                    max={commissionType === "PERCENTAGE" ? 100 : 10000}
                    step="0.01"
                    placeholder={
                      commissionType === "PERCENTAGE" ? "e.g. 5" : "e.g. 100"
                    }
                    value={commissionValue}
                    onChange={(event) => setCommissionValue(event.target.value)}
                  />
                </label>
              </div>
            </section>
          )}

          {/* 4. Booking Discount Limit */}
          {subTab === "discount" && (
            <section>
              <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>
                {t("Booking discount limit")}
              </h3>
              <p style={{ margin: "0 0 12px", fontSize: 12.5, opacity: 0.7 }}>
                {t(
                  "Maximum discount a staff member can give when creating a ticket.",
                )}
              </p>
              <div className="settings-form-grid">
                <label
                  className={`settings-field${discountEnabled ? "" : " is-full"}`}
                >
                  <span>{t("Discount rule")}</span>
                  <CustomSelect
                    value={discountEnabled ? discountType : "DISABLED"}
                    onChange={(event) => {
                      const val = event.target.value;
                      if (val === "DISABLED") {
                        setDiscountEnabled(false);
                      } else {
                        setDiscountEnabled(true);
                        setDiscountType(val as "PERCENTAGE" | "FIXED");
                      }
                    }}
                  >
                    <option value="DISABLED">{t("No discount limit")}</option>
                    <option value="PERCENTAGE">
                      {t("Percentage limit (%)")}
                    </option>
                    <option value="FIXED">{t("Fixed amount limit (₹)")}</option>
                  </CustomSelect>
                </label>

                {discountEnabled && (
                  <label className="settings-field">
                    <span>
                      {discountType === "PERCENTAGE"
                        ? t("Maximum discount (%)")
                        : t("Maximum discount (₹)")}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={discountType === "PERCENTAGE" ? 100 : 100000}
                      step="0.01"
                      placeholder={
                        discountType === "PERCENTAGE" ? "e.g. 10" : "e.g. 500"
                      }
                      value={discountValue}
                      onChange={(event) => setDiscountValue(event.target.value)}
                    />
                  </label>
                )}
              </div>
            </section>
          )}

          {/* 5. Cancellation Charges */}
          {subTab === "cancellation" && (
            <section>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <div>
                  <h3
                    style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}
                  >
                    {t("Cancellation charges")}
                  </h3>
                  <p style={{ margin: 0, fontSize: 12.5, opacity: 0.7 }}>
                    {t(
                      "Fee deducted from refund based on how many hours before departure the ticket is cancelled.",
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  className="settings-photo-btn"
                  style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                  onClick={() =>
                    setTiers((prev) => [
                      ...prev,
                      { hoursBeforeDeparture: "24", feePercent: "10" },
                    ])
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>{t("Add rule")}</span>
                </button>
              </div>

              {tiers.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>
                  {t(
                    "No cancellation fee rules set. Click Add rule to charge a fee on cancellations.",
                  )}
                </p>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {tiers.map((tier, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr auto",
                        gap: 10,
                        alignItems: "end",
                      }}
                    >
                      <label className="settings-field">
                        <span>{t("Hours before departure")}</span>
                        <input
                          type="number"
                          min="0"
                          placeholder="e.g. 24"
                          value={tier.hoursBeforeDeparture}
                          onChange={(event) =>
                            setTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      hoursBeforeDeparture: event.target.value,
                                    }
                                  : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="settings-field">
                        <span>{t("Cancellation fee (%)")}</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          placeholder="e.g. 10"
                          value={tier.feePercent}
                          onChange={(event) =>
                            setTiers((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, feePercent: event.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="icon-action-btn is-danger"
                        aria-label={t("Remove rule")}
                        onClick={() =>
                          setTiers((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <div className="settings-actions-row" style={{ marginTop: 22 }}>
        <button
          type="submit"
          className="settings-primary-pill"
          disabled={loading || saving}
        >
          <Check size={16} aria-hidden="true" />
          <span>{saving ? t("Saving…") : t("Save software controls")}</span>
        </button>
      </div>
    </form>
  );
}
