"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, FileCheck2, Upload } from "lucide-react";
import {
  createDriver,
  getBuses,
  getDriver,
  getTrips,
  updateBus,
  updateDriver,
  updateTrip,
  type Bus,
  type Trip,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import {
  driverFullName,
  formatFleetPhoneSubmit,
  splitDriverName,
  stripFleetIndiaPrefix,
} from "./fleet-formatters";
import "../../styles/fleet-hub.css";
import { CustomSelect } from "../../ui/CustomSelect";
import { RequiredMark } from "../../ui/RequiredMark";

export function FleetDriverForm({
  driverId,
  initialOperatorId,
  returnTo,
}: {
  driverId?: string;
  initialOperatorId?: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [licenseExpiry, setLicenseExpiry] = useState("");
  const [licensePhotoName, setLicensePhotoName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [operatorId, setOperatorId] = useState(initialOperatorId ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [buses, setBuses] = useState<Bus[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [initialBusId, setInitialBusId] = useState("");
  const [selectedBusId, setSelectedBusId] = useState("");
  const [initialTripId, setInitialTripId] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!driverId) return;
    let active = true;
    void Promise.all([
      getDriver(driverId),
      getBuses({ limit: "100", status: "ACTIVE" }).catch(() => ({
        data: [] as Bus[],
      })),
      getTrips({ limit: "100" }).catch(() => ({ data: [] as Trip[] })),
      getTrips({ driverId, limit: "5" }).catch(() => ({ data: [] as Trip[] })),
    ])
      .then(([driver, busRes, tripRes, assignedTripRes]) => {
        if (!active) return;
        setName(driverFullName(driver));
        setPhone(stripFleetIndiaPrefix(driver.phone));
        setLicenseNumber(driver.licenseNumber);
        setLicenseExpiry(
          driver.licenseExpiryDate ? driver.licenseExpiryDate.slice(0, 10) : "",
        );
        setBranchId(driver.branch?.id ?? "");
        setOperatorId(driver.operatorId ?? "");
        setStatus(driver.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
        setBuses(busRes.data);
        setTrips(tripRes.data.filter((item) => item.status !== "CANCELLED"));
        const currentBusId = driver.assignedBus?.id ?? "";
        setInitialBusId(currentBusId);
        setSelectedBusId(currentBusId);
        const currentTrip =
          assignedTripRes.data.find((item) => item.status !== "CANCELLED") ??
          assignedTripRes.data[0] ??
          null;
        const currentTripId = currentTrip?.id ?? "";
        setInitialTripId(currentTripId);
        setSelectedTripId(currentTripId);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load driver",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [driverId]);

  const effectiveBranchId = branchId || user?.branchId || branches[0]?.id || "";
  const nameValid = name.trim().length >= 2;
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "";
  const backHref =
    safeReturnTo ||
    (driverId
      ? `/dashboard/drivers/${encodeURIComponent(driverId)}`
      : "/dashboard/drivers");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("Enter driver name."));
      return;
    }
    const formattedPhone = formatFleetPhoneSubmit(phone);
    if (formattedPhone.replace(/\D/g, "").length < 7) {
      setError(t("Enter a valid phone number."));
      return;
    }
    if (licenseNumber.trim().length < 2) {
      setError(t("Enter a valid license number."));
      return;
    }
    if (!effectiveBranchId) {
      setError(t("Select an active branch in your workspace first."));
      return;
    }

    const { firstName, lastName } = splitDriverName(name);
    setBusy(true);
    setError("");
    try {
      const payload = {
        branchId: effectiveBranchId,
        firstName,
        lastName,
        phone: formattedPhone,
        licenseNumber: licenseNumber.trim().toUpperCase(),
        licenseExpiryDate: licenseExpiry ? licenseExpiry : null,
        operatorId: operatorId && operatorId !== "self" ? operatorId : null,
        ...(driverId ? { status } : {}),
      };

      const saved = driverId
        ? await updateDriver(driverId, payload)
        : await createDriver(payload);

      if (driverId) {
        if (selectedBusId !== initialBusId) {
          if (initialBusId) {
            await updateBus(initialBusId, { driverId: null });
          }
          if (selectedBusId) {
            await updateBus(selectedBusId, { driverId: saved.id });
          }
        }
        if (selectedTripId !== initialTripId) {
          if (initialTripId) {
            await updateTrip(initialTripId, { driverId: null });
          }
          if (selectedTripId) {
            await updateTrip(selectedTripId, { driverId: saved.id });
          }
        }
      }

      if (safeReturnTo) {
        try {
          sessionStorage.setItem("aone_trip_wizard_created_driver", saved.id);
        } catch {
          // Ignore storage errors
        }
      }

      router.push(
        safeReturnTo || `/dashboard/drivers/${encodeURIComponent(saved.id)}`,
      );
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save driver",
      );
      setBusy(false);
    }
  }

  return (
    <div className="fleet-editor-shell">
      <div className="fleet-header-row">
        <div className="fleet-title-wrap">
          <Link
            href={backHref}
            className="fleet-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="fleet-title-group">
            <h1>{driverId ? t("Edit driver") : t("New driver")}</h1>
            <p className="fleet-subtitle">{t("Fill in details")}</p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="fleet-editor-card">
        {error && (
          <div className="state-message state-error" role="alert">
            {error}
          </div>
        )}

        <div className="fleet-editor-grid">
          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Name")}
              <RequiredMark required />
            </span>
            <div className={`fleet-input-shell ${nameValid ? "is-valid" : ""}`}>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                placeholder="Salim Bhai"
                autoComplete="name"
              />
              {nameValid && (
                <Check
                  size={16}
                  className="fleet-valid-check"
                  aria-hidden="true"
                />
              )}
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Phone")}
              <RequiredMark required />
            </span>
            <div className="fleet-input-shell">
              <span className="fleet-phone-prefix">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))
                }
                required
                placeholder="9825040011"
                autoComplete="tel-national"
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("License number")}
              <RequiredMark required />
            </span>
            <div className="fleet-input-shell">
              <input
                type="text"
                value={licenseNumber}
                onChange={(event) =>
                  setLicenseNumber(event.target.value.toUpperCase())
                }
                required
                placeholder="GJ23 2019 0012345"
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("License expiry")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="date"
                value={licenseExpiry}
                onChange={(event) => setLicenseExpiry(event.target.value)}
              />
            </div>
          </label>

          {driverId && (
            <>
              <label className="fleet-editor-field">
                <span className="fleet-field-caption">{t("Bus")}</span>
                <CustomSelect
                  className="fleet-editor-select"
                  value={selectedBusId}
                  onChange={(event) => setSelectedBusId(event.target.value)}
                >
                  <option value="">{t("No bus assigned")}</option>
                  {buses.map((bus) => (
                    <option key={bus.id} value={bus.id}>
                      {bus.busNumber}
                      {bus.model ? ` · ${bus.model}` : ""}
                    </option>
                  ))}
                </CustomSelect>
              </label>

              <label className="fleet-editor-field">
                <span className="fleet-field-caption">
                  {t("Today's tour package")}
                </span>
                <CustomSelect
                  className="fleet-editor-select"
                  value={selectedTripId}
                  onChange={(event) => setSelectedTripId(event.target.value)}
                >
                  <option value="">{t("No tour package assigned")}</option>
                  {trips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {trip.route?.name ?? trip.tripCode}
                    </option>
                  ))}
                </CustomSelect>
              </label>

              <label className="fleet-editor-field is-full">
                <span className="fleet-field-caption">{t("Status")}</span>
                <CustomSelect
                  className="fleet-editor-select"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as "ACTIVE" | "INACTIVE")
                  }
                >
                  <option value="ACTIVE">{t("Active")}</option>
                  <option value="INACTIVE">{t("On leave")}</option>
                </CustomSelect>
              </label>
            </>
          )}

          <div className="fleet-editor-field is-full">
            <label className="fleet-upload-zone">
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) setLicensePhotoName(file.name);
                }}
              />
              {licensePhotoName ? (
                <span className="fleet-upload-filename">
                  <FileCheck2 size={18} aria-hidden="true" />
                  <span>{licensePhotoName}</span>
                </span>
              ) : (
                <>
                  <Upload size={22} aria-hidden="true" />
                  <span>{t("Upload license photo")}</span>
                </>
              )}
            </label>
          </div>
        </div>

        <div className="fleet-editor-actions">
          <button type="submit" className="fleet-primary-pill" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save")}</span>
          </button>
          <Link href={backHref} className="fleet-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
