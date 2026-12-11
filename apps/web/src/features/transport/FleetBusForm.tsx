"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import {
  createBus,
  getBusById,
  getOperators,
  updateBus,
  type Operator,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import {
  BUS_TYPE_PRESETS,
  busPresetFromRecord,
  packBusComplianceDates,
  parseBusComplianceDates,
  payloadFromBusPreset,
  type BusTypePreset,
} from "./fleet-formatters";
import "../../styles/fleet-hub.css";
import { RequiredMark } from "../../ui/RequiredMark";
import { CustomSelect } from "../../ui/CustomSelect";

export function FleetBusForm({
  busId,
  initialOperatorId,
  returnTo,
}: {
  busId?: string;
  initialOperatorId?: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();

  const [busNumber, setBusNumber] = useState("");
  const [preset, setPreset] = useState<BusTypePreset>("SEATER");
  const [totalSeats, setTotalSeats] = useState("40");
  const [climate, setClimate] = useState<"AC" | "NON_AC">("AC");
  const [insuranceExpiry, setInsuranceExpiry] = useState("");
  const [permitExpiry, setPermitExpiry] = useState("");
  const [operatorId, setOperatorId] = useState(initialOperatorId ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [existingNotes, setExistingNotes] = useState("");
  const [branchId, setBranchId] = useState("");

  const [operators, setOperators] = useState<Operator[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getOperators({ limit: "100" })
      .then((res) => {
        if (active) setOperators(res.data);
      })
      .catch(() => {
        // Non-fatal; bus can be created as agency-owned (Self).
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!busId) return;
    let active = true;
    void getBusById(busId)
      .then((bus) => {
        if (!active) return;
        setBusNumber(bus.busNumber);
        setPreset(busPresetFromRecord(bus));
        setTotalSeats(String(bus.totalSeats));
        setClimate(bus.climate);
        const compliance = parseBusComplianceDates(bus.description);
        setInsuranceExpiry(compliance.insuranceExpiry);
        setPermitExpiry(compliance.permitExpiry);
        setExistingNotes(compliance.notes);
        setOperatorId(bus.operatorId ?? "");
        setStatus(bus.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
        setBranchId(bus.branchId ?? bus.branch?.id ?? "");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load bus",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [busId]);

  const effectiveBranchId = branchId || user?.branchId || branches[0]?.id || "";
  const numberValid = busNumber.trim().length >= 4;
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "";
  const backHref =
    safeReturnTo || (busId ? `/dashboard/buses/${busId}` : "/dashboard/buses");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedNumber = busNumber.trim().toUpperCase();
    if (cleanedNumber.length < 2) {
      setError(t("Enter a valid bus number."));
      return;
    }
    const seats = Number.parseInt(totalSeats, 10);
    if (!Number.isFinite(seats) || seats < 1 || seats > 1000) {
      setError(t("Enter valid total seats."));
      return;
    }
    if (!effectiveBranchId) {
      setError(t("Select an active branch in your workspace first."));
      return;
    }

    const mapped = payloadFromBusPreset(preset);
    const description = packBusComplianceDates(
      existingNotes,
      insuranceExpiry,
      permitExpiry,
    );

    setBusy(true);
    setError("");
    try {
      const payload = {
        branchId: effectiveBranchId,
        busNumber: cleanedNumber,
        registrationNumber: cleanedNumber,
        busType: mapped.busType,
        model: mapped.modelLabel,
        climate,
        totalSeats: seats,
        operatorId: operatorId && operatorId !== "self" ? operatorId : null,
        description: description || null,
        ...(busId ? { status } : {}),
      };

      const saved = busId
        ? await updateBus(busId, payload)
        : await createBus(payload);

      if (safeReturnTo) {
        try {
          sessionStorage.setItem("aone_trip_wizard_created_bus", saved.id);
        } catch {
          // Ignore storage errors
        }
      }

      router.push(
        safeReturnTo || `/dashboard/buses/${encodeURIComponent(saved.id)}`,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save bus");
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
            <h1>{busId ? t("Edit bus") : t("New bus")}</h1>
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
              {t("Bus number")}
              <RequiredMark required />
            </span>
            <div
              className={`fleet-input-shell ${numberValid ? "is-valid" : ""}`}
            >
              <input
                type="text"
                value={busNumber}
                onChange={(event) =>
                  setBusNumber(event.target.value.toUpperCase())
                }
                required
                placeholder="GJ-23-AT-4417"
              />
              {numberValid && (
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
              {t("Type")}
              <RequiredMark required />
            </span>
            <CustomSelect
              className="fleet-editor-select"
              value={preset}
              onChange={(event) =>
                setPreset(event.target.value as BusTypePreset)
              }
            >
              {BUS_TYPE_PRESETS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </CustomSelect>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Total seats")}
              <RequiredMark required />
            </span>
            <div className="fleet-input-shell">
              <input
                type="number"
                min={1}
                max={200}
                value={totalSeats}
                onChange={(event) => setTotalSeats(event.target.value)}
                required
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">{t("AC")}</span>
            <CustomSelect
              className="fleet-editor-select"
              value={climate}
              onChange={(event) =>
                setClimate(event.target.value as "AC" | "NON_AC")
              }
            >
              <option value="AC">{t("Yes")}</option>
              <option value="NON_AC">{t("No")}</option>
            </CustomSelect>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Insurance expiry")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="date"
                value={insuranceExpiry}
                onChange={(event) => setInsuranceExpiry(event.target.value)}
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Permit expiry")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="date"
                value={permitExpiry}
                onChange={(event) => setPermitExpiry(event.target.value)}
              />
            </div>
          </label>

          <label className="fleet-editor-field is-full">
            <span className="fleet-field-caption">
              {t("Operator")} ({t("optional")})
            </span>
            <CustomSelect
              className="fleet-editor-select"
              value={operatorId}
              onChange={(event) => {
                if (event.target.value === "__add_new__") {
                  window.location.assign("/dashboard/operators/new");
                  return;
                }
                setOperatorId(event.target.value);
              }}
            >
              <option value="">{t("Self (Agency owned)")}</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
              <option value="__add_new__">+ Add new operator</option>
            </CustomSelect>
          </label>

          {busId && (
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
                <option value="INACTIVE">{t("In maintenance")}</option>
              </CustomSelect>
            </label>
          )}
        </div>

        <div className="fleet-editor-actions">
          <button type="submit" className="fleet-primary-pill" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save bus")}</span>
          </button>
          <Link href={backHref} className="fleet-cancel-pill">
            {t("Cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
