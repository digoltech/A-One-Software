"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  GlassWater,
  Layers,
  Lightbulb,
  MapPin,
  Plug,
  Tv,
  Wifi,
} from "lucide-react";

const AMENITY_OPTIONS = [
  { label: "Wi-Fi", Icon: Wifi },
  { label: "USB charging", Icon: Plug },
  { label: "Reading lights", Icon: Lightbulb },
  { label: "Water bottle", Icon: GlassWater },
  { label: "Blanket", Icon: Layers },
  { label: "Entertainment", Icon: Tv },
  { label: "GPS tracking", Icon: MapPin },
] as const;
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
  packBusSeatConfig,
  parseBusComplianceDates,
  parseBusSeatConfig,
  payloadFromBusPreset,
  type BusSeatConfig,
  type BusTypePreset,
} from "./fleet-formatters";
import { BusSeatLayoutSection } from "./BusSeatLayoutSection";
import "../../styles/fleet-hub.css";
import { RequiredMark } from "../../ui/RequiredMark";
import { CustomSelect } from "../../ui/CustomSelect";
import { AddOperatorModal } from "./AddOperatorModal";
import { isValidBusNumber, sanitizeBusNumberInput } from "@traos/shared";
import {
  deleteEntityDraft,
  getEntityDraft,
  useAutoSaveEntityDraft,
} from "../../ui/entity-drafts";

export function FleetBusForm({
  busId,
  initialOperatorId,
  returnTo,
  onCreated,
  onCancel,
}: {
  busId?: string;
  initialOperatorId?: string;
  returnTo?: string;
  onCreated?: (bus: {
    id: string;
    busNumber: string;
    registrationNumber?: string | null;
  }) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draftId") ?? undefined;
  const savedRef = useRef(false);
  const t = useTranslations();
  const { user } = useAuth();
  const { branches } = useAgencyBranchesAndEmployees();
  const initialDraft =
    !busId && !onCancel && draftId
      ? getEntityDraft<{
          busNumber?: string;
          preset?: BusTypePreset;
          totalSeats?: string;
          climate?: "AC" | "NON_AC";
          make?: string;
          model?: string;
          year?: string;
          color?: string;
          amenitiesInput?: string;
          operatorId?: string;
        }>("buses", draftId)?.data
      : undefined;

  const [busNumber, setBusNumber] = useState(initialDraft?.busNumber ?? "");
  const [preset, setPreset] = useState<BusTypePreset>(
    initialDraft?.preset ?? "SEATER",
  );
  const [totalSeats, setTotalSeats] = useState(
    initialDraft?.totalSeats ?? "40",
  );
  const [climate, setClimate] = useState<"AC" | "NON_AC">(
    initialDraft?.climate ?? "AC",
  );
  const [make, setMake] = useState(initialDraft?.make ?? "");
  const [model, setModel] = useState(initialDraft?.model ?? "");
  const [year, setYear] = useState(initialDraft?.year ?? "");
  const [color, setColor] = useState(initialDraft?.color ?? "");
  const [amenitiesInput, setAmenitiesInput] = useState(
    initialDraft?.amenitiesInput ?? "",
  );
  const [insuranceExpiry, setInsuranceExpiry] = useState("");
  const [permitExpiry, setPermitExpiry] = useState("");
  const [operatorId, setOperatorId] = useState(
    initialOperatorId ?? initialDraft?.operatorId ?? "",
  );
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [existingNotes, setExistingNotes] = useState("");
  const [branchId, setBranchId] = useState("");
  const [seatConfig, setSeatConfig] = useState<BusSeatConfig>({
    pattern: "2+2",
    seatRules: {},
  });
  const [showLayoutEditor, setShowLayoutEditor] = useState(false);

  const [operators, setOperators] = useState<Operator[]>([]);
  const [addOperatorOpen, setAddOperatorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  useAutoSaveEntityDraft({
    resource: "buses",
    draftId,
    enabled: !busId && !onCancel,
    savedRef,
    getDraft: () => {
      if (!busNumber.trim() && !make.trim() && !model.trim()) {
        return null;
      }
      return {
        title: busNumber.trim().toUpperCase() || make.trim() || "Untitled bus",
        subtitle:
          [make.trim(), model.trim()].filter(Boolean).join(" ") || undefined,
        data: {
          busNumber,
          preset,
          totalSeats,
          climate,
          make,
          model,
          year,
          color,
          amenitiesInput,
          operatorId,
        },
      };
    },
  });

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

  useEffect(() => {
    let active = true;
    void getOperators({ limit: "100" })
      .then((res) => {
        if (active) setOperators(res.data);
      })
      .finally(() => {
        if (!active) return;
        try {
          const raw = sessionStorage.getItem("aone_bus_form_snapshot");
          const createdOperatorId = sessionStorage.getItem(
            "aone_bus_form_created_operator",
          );
          if (raw) {
            const parsed = JSON.parse(raw) as {
              key?: string;
              busNumber?: string;
              preset?: BusTypePreset;
              totalSeats?: string;
              climate?: "AC" | "NON_AC";
              make?: string;
              model?: string;
              year?: string;
              color?: string;
              amenitiesInput?: string;
              insuranceExpiry?: string;
              permitExpiry?: string;
              operatorId?: string;
              status?: "ACTIVE" | "INACTIVE";
              branchId?: string;
              existingNotes?: string;
            };
            if (parsed.key === (busId || "new")) {
              if (parsed.busNumber !== undefined)
                setBusNumber(parsed.busNumber);
              if (parsed.preset) setPreset(parsed.preset);
              if (parsed.totalSeats !== undefined)
                setTotalSeats(parsed.totalSeats);
              if (parsed.climate) setClimate(parsed.climate);
              if (parsed.make !== undefined) setMake(parsed.make);
              if (parsed.model !== undefined) setModel(parsed.model);
              if (parsed.year !== undefined) setYear(parsed.year);
              if (parsed.color !== undefined) setColor(parsed.color);
              if (parsed.amenitiesInput !== undefined)
                setAmenitiesInput(parsed.amenitiesInput);
              if (parsed.insuranceExpiry !== undefined)
                setInsuranceExpiry(parsed.insuranceExpiry);
              if (parsed.permitExpiry !== undefined)
                setPermitExpiry(parsed.permitExpiry);
              if (createdOperatorId) setOperatorId(createdOperatorId);
              else if (parsed.operatorId !== undefined)
                setOperatorId(parsed.operatorId);
              if (parsed.status) setStatus(parsed.status);
              if (parsed.branchId !== undefined) setBranchId(parsed.branchId);
              if (parsed.existingNotes !== undefined)
                setExistingNotes(parsed.existingNotes);
            }
          }
          sessionStorage.removeItem("aone_bus_form_snapshot");
          sessionStorage.removeItem("aone_bus_form_created_operator");
        } catch {
          // Ignore storage errors
        }
      });
    return () => {
      active = false;
    };
  }, [busId]);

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
        setMake(bus.make ?? "");
        setModel(bus.model ?? "");
        setYear(bus.year ? String(bus.year) : "");
        setColor(bus.color ?? "");
        setAmenitiesInput((bus.amenities ?? []).join(", "));
        const compliance = parseBusComplianceDates(bus.description);
        const { seatConfig: parsedSeatConfig } = parseBusSeatConfig(
          bus.description,
        );
        setInsuranceExpiry(compliance.insuranceExpiry);
        setPermitExpiry(compliance.permitExpiry);
        setExistingNotes(compliance.notes);
        setSeatConfig(parsedSeatConfig);
        if (
          parsedSeatConfig.pattern !== "2+2" ||
          Object.keys(parsedSeatConfig.seatRules).length > 0
        ) {
          setShowLayoutEditor(true);
        }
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
  const numberValid = isValidBusNumber(busNumber);
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "";
  const backHref =
    safeReturnTo || (busId ? `/dashboard/buses/${busId}` : "/dashboard/buses");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedNumber = busNumber.trim().toUpperCase();
    if (!isValidBusNumber(cleanedNumber)) {
      setError(t("Enter a valid bus number (e.g. GJ-01-AB-1234)."));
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
    const parsedYear = year.trim() ? Number.parseInt(year.trim(), 10) : null;
    if (
      parsedYear !== null &&
      (!Number.isFinite(parsedYear) || parsedYear < 1950 || parsedYear > 2100)
    ) {
      setError(t("Enter a valid manufacturing year (1950–2100)."));
      return;
    }
    const parsedAmenities = amenitiesInput
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 30);
    const description = packBusSeatConfig(
      packBusComplianceDates(existingNotes, insuranceExpiry, permitExpiry),
      seatConfig,
    );

    setBusy(true);
    setError("");
    try {
      const payload = {
        branchId: effectiveBranchId,
        busNumber: cleanedNumber,
        registrationNumber: cleanedNumber,
        busType: mapped.busType,
        model: model.trim() || mapped.modelLabel,
        make: make.trim() || null,
        year: parsedYear,
        color: color.trim() || null,
        amenities: parsedAmenities,
        climate,
        totalSeats: seats,
        operatorId: operatorId && operatorId !== "self" ? operatorId : null,
        description: description || null,
        ...(busId ? { status } : {}),
      };

      const saved = busId
        ? await updateBus(busId, payload)
        : await createBus(payload);

      savedRef.current = true;
      deleteEntityDraft("buses", draftId);
      if (onCreated) {
        onCreated(saved);
        return;
      }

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
      {!onCancel && (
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
      )}

      <form onSubmit={submit} className="fleet-editor-card">
        {error && (
          <div
            ref={errorRef}
            className="state-message state-error"
            role="alert"
          >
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
                  setBusNumber(sanitizeBusNumberInput(event.target.value))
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
                max={100}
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
              {t("Brand name")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="text"
                maxLength={80}
                value={make}
                onChange={(event) => setMake(event.target.value)}
                placeholder="e.g. Ashok Leyland"
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Model")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="text"
                maxLength={80}
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="e.g. Volvo B11R"
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Manufacturing year")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="number"
                min={1950}
                max={2100}
                value={year}
                onChange={(event) => setYear(event.target.value)}
                placeholder="2024"
              />
            </div>
          </label>

          <label className="fleet-editor-field">
            <span className="fleet-field-caption">
              {t("Exterior color")} ({t("optional")})
            </span>
            <div className="fleet-input-shell">
              <input
                type="text"
                maxLength={60}
                value={color}
                onChange={(event) => setColor(event.target.value)}
                placeholder="e.g. White & Red"
              />
            </div>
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
                  setAddOperatorOpen(true);
                  return;
                }
                setOperatorId(event.target.value);
              }}
            >
              <option value="">{t("Self (Agency owned)")}</option>
              <option value="__add_new__">+ Add new operator</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
            </CustomSelect>
          </label>

          <div className="fleet-editor-field is-full">
            <span className="fleet-field-caption">
              {t("Facilities & amenities")} ({t("optional")})
            </span>
            {(() => {
              const selectedList = amenitiesInput
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
              const selectedLower = new Set(
                selectedList.map((item) => item.toLowerCase()),
              );
              const toggleAmenity = (label: string) => {
                const lower = label.toLowerCase();
                const next = selectedLower.has(lower)
                  ? selectedList.filter((item) => item.toLowerCase() !== lower)
                  : [...selectedList, label];
                setAmenitiesInput(next.join(", "));
              };
              return (
                <div
                  className="fleet-amenities-grid"
                  role="group"
                  aria-label={t("Facilities & amenities")}
                >
                  {AMENITY_OPTIONS.map(({ label, Icon }) => {
                    const checked = selectedLower.has(label.toLowerCase());
                    return (
                      <label
                        key={label}
                        className={`fleet-amenity-chip${checked ? " is-selected" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAmenity(label)}
                        />
                        <Icon size={16} aria-hidden="true" />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              );
            })()}
          </div>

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

          <div className="fleet-editor-field is-full">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: showLayoutEditor ? 12 : 0,
              }}
            >
              <div>
                <span className="fleet-field-caption">
                  {t("Seat layout & female seats")} ({t("optional")})
                </span>
                <p
                  className="muted"
                  style={{ margin: "2px 0 0", fontSize: 12 }}
                >
                  {t(
                    "Set row arrangement and mark seats for female passengers, seniors, or unavailable.",
                  )}
                </p>
              </div>
              <button
                type="button"
                className="bus-layout-pill"
                onClick={() => setShowLayoutEditor((open) => !open)}
              >
                {showLayoutEditor ? t("Hide layout") : t("Modify layout")}
              </button>
            </div>
            {showLayoutEditor && (
              <BusSeatLayoutSection
                busType={payloadFromBusPreset(preset).busType}
                totalSeats={Number.parseInt(totalSeats, 10) || 40}
                value={seatConfig}
                onChange={setSeatConfig}
              />
            )}
          </div>
        </div>

        <div className="fleet-editor-actions">
          <button type="submit" className="fleet-primary-pill" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? t("Loading…") : t("Save bus")}</span>
          </button>
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="fleet-cancel-pill"
            >
              {t("Cancel")}
            </button>
          ) : (
            <Link href={backHref} className="fleet-cancel-pill">
              {t("Cancel")}
            </Link>
          )}
        </div>
      </form>
      {addOperatorOpen && (
        <AddOperatorModal
          initialAgencyId={user?.agencyId ?? ""}
          onClose={() => setAddOperatorOpen(false)}
          onCreated={(created) => {
            setOperators((prev) =>
              prev.some((op) => op.id === created.id)
                ? prev
                : [...prev, created],
            );
            setOperatorId(created.id);
            setAddOperatorOpen(false);
          }}
        />
      )}
    </div>
  );
}
