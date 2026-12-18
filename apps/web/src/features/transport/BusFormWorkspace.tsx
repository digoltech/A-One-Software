"use client";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";

import "../../styles/transport.css";
import "../../styles/trip-wizard.css";
import "../../styles/bus-wizard.css";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { CustomSelect } from "../../ui/CustomSelect";
import { useStepFocus } from "../../ui/useStepFocus";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BusFront,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  Upload,
  Snowflake,
  Sun,
  LayoutGrid,
  LoaderCircle,
  Trash2,
  Armchair,
  BedDouble,
  Wifi,
  Plug,
  Lightbulb,
  GlassWater,
  Tv,
  MapPin,
  Layers,
} from "lucide-react";
import {
  useConfirmation,
  confirmStatusChange,
} from "../../ui/ConfirmationModal";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { RecordPage } from "../../ui/RecordPage";
import { RecordSkeleton } from "../../ui/Skeleton";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { cn } from "../../lib/utils";
import { isValidBusNumber } from "@traos/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createBus,
  busPhotoUrl,
  getAgencies,
  getBranches,
  getBusById,
  getOperator,
  getOperators,
  uploadBusPhoto,
  updateBus,
  type Branch,
  type Bus,
  type Operator,
} from "../auth/services/api-client";
import { AddOperatorModal } from "./AddOperatorModal";

const steps = [
  {
    title: "Bus details",
    description: "Identity and assignment",
    icon: BusFront,
  },
  {
    title: "Seats & coach",
    description: "Capacity and arrangement",
    icon: LayoutGrid,
  },
  {
    title: "Features & photos",
    description: "Optional fleet information",
    icon: ImagePlus,
  },
  { title: "Review", description: "Check before saving", icon: ClipboardList },
];
const amenityIcons = [Wifi, Plug, Lightbulb, GlassWater, Layers, Tv, MapPin];
const amenitiesOptions = [
  "Wi-Fi",
  "USB charging",
  "Reading lights",
  "Water bottle",
  "Blanket",
  "Entertainment",
  "GPS tracking",
];

type BusForm = {
  busNumber: string;
  operatorId: string;
  busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
  climate: "AC" | "NON_AC";
  totalSeats: string;
  branchId: string;
  branchIds: string[];
  status: string;
  make: string;
  model: string;
  year: string;
  color: string;
  description: string;
  amenities: string[];
  photos: string[];
};
const emptyForm: BusForm = {
  busNumber: "",
  operatorId: "",
  busType: "SEATER",
  climate: "AC",
  totalSeats: "40",
  branchId: "",
  branchIds: [],
  status: "ACTIVE",
  make: "",
  model: "",
  year: "",
  color: "",
  description: "",
  amenities: [],
  photos: [],
};

const inputClass = "bus-form-input";
const labelClass = "bus-form-label";

export function BusFormWorkspace({
  busId,
  initialStep = 0,
  initialAgencyId,
  initialBranchId,
  initialOperatorId,
  onSaved,
  onCancel,
}: {
  busId?: string;
  initialStep?: number;
  initialAgencyId?: string;
  initialBranchId?: string;
  initialOperatorId?: string;
  onSaved?: (bus: Bus) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const confirm = useConfirmation();
  const [originalStatus, setOriginalStatus] = useState<string>();
  const { user } = useAuth();
  const canCreateOperator =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("bus:create"));
  const editing = Boolean(busId);
  const [form, setForm] = useState<BusForm>({
    ...emptyForm,
    operatorId:
      initialOperatorId && initialOperatorId.toLowerCase() !== "self"
        ? initialOperatorId
        : "",
    branchId: initialBranchId ?? user?.branchId ?? "",
    branchIds: [initialBranchId ?? user?.branchId ?? ""].filter(Boolean),
  });
  const [createdBusId, setCreatedBusId] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [showAddOperator, setShowAddOperator] = useState(false);
  const [selectedAgencyId, setSelectedAgencyId] = useState(
    initialAgencyId ?? "",
  );
  const [step, setStepState] = useState(Math.max(0, Math.min(3, initialStep)));
  const [error, setError] = useState("");
  useEffect(() => {
    const agencyId = selectedAgencyId || user?.agencyId;
    let active = true;
    if (!agencyId) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setOperators([]);
        setOperatorsLoading(false);
      });
      return () => {
        active = false;
      };
    }
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setOperators([]);
      setOperatorsLoading(true);
      const rows: Operator[] = [];
      let page = 1;
      let totalPages: number;
      do {
        const result = await getOperators({
          agencyId,
          page: String(page),
          limit: "100",
        });
        rows.push(...result.data);
        totalPages = result.meta.totalPages;
        page++;
      } while (page <= totalPages && active);
      if (active) setOperators(rows);
    })()
      .catch(() => {
        if (active) setError("Unable to load operators.");
      })
      .finally(() => {
        if (active) setOperatorsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAgencyId, user?.agencyId]);
  const [draftReady, setDraftReady] = useState(false);
  const draftCompleted = useRef(false);
  const draftKey = `traos:bus-draft:${user?.id ?? ""}`;
  const standaloneNew = !editing && !onSaved;
  const setStep = (next: number | ((current: number) => number)) => {
    const target = typeof next === "function" ? next(step) : next;
    setStepState(target);
    if (standaloneNew) {
      const url = new URL(window.location.href);
      url.searchParams.set("step", String(target + 1));
      window.history.pushState(null, "", url);
    }
  };

  useEffect(() => {
    if (!standaloneNew || !user?.id) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (draft) {
        // Restore a persisted browser draft when the wizard mounts.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setForm({
          ...draft.form,
          branchIds: Array.isArray(draft.form?.branchIds)
            ? draft.form.branchIds
            : draft.form?.branchId
              ? [draft.form.branchId]
              : [],
        });
        setSelectedAgencyId(draft.selectedAgencyId || "");
        setCreatedBusId(draft.createdBusId || "");
      }
      const requested = Number(
        new URL(window.location.href).searchParams.get("step"),
      );
      if (
        draft &&
        Number.isInteger(requested) &&
        requested >= 1 &&
        requested <= steps.length
      )
        setStepState(requested - 1);
      else {
        const url = new URL(window.location.href);
        url.searchParams.set("step", "1");
        window.history.replaceState(null, "", url);
      }
    } catch {
      sessionStorage.removeItem(draftKey);
    }
    setDraftReady(true);
    const onPopState = () => {
      const requested = Number(
        new URL(window.location.href).searchParams.get("step"),
      );
      if (
        Number.isInteger(requested) &&
        requested >= 1 &&
        requested <= steps.length
      )
        setStepState(requested - 1);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [standaloneNew, user?.id, draftKey]);

  useEffect(() => {
    if (!standaloneNew || !draftReady || draftCompleted.current) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ form, selectedAgencyId, createdBusId }),
      );
    } catch {
      // Report browser storage failures to the person filling this draft.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(
        "Unable to save your draft in this browser. Your changes may be lost if you refresh.",
      );
    }
  }, [
    standaloneNew,
    draftReady,
    draftKey,
    form,
    selectedAgencyId,
    createdBusId,
  ]);
  const panelRef = useStepFocus(step);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [draggingPhotos, setDraggingPhotos] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        if (user?.role === "SUPER_ADMIN") {
          const rows = (await getAgencies()) as { id: string; name: string }[];
          if (!active) return;
          setAgencies(rows);
          setSelectedAgencyId(
            (current) => current || initialAgencyId || rows[0]?.id || "",
          );
          const branchLists = await Promise.all(
            rows.map((agency) => getBranches(agency.id)),
          );
          if (active) setBranches(branchLists.flat() as Branch[]);
        } else if (user?.agencyId) {
          const rows = await getBranches(user.agencyId);
          if (active) setBranches(rows as Branch[]);
        }
      } catch {
        if (active) {
          setBranches([]);
          setError(
            "Unable to load branch options. Refresh the page to try again.",
          );
        }
      }
    }
    void loadOptions();
    return () => {
      active = false;
    };
  }, [user?.agencyId, user?.role, initialAgencyId]);

  useEffect(() => {
    if (
      !initialOperatorId ||
      editing ||
      initialOperatorId.toLowerCase() === "self"
    )
      return;
    let active = true;
    getOperator(initialOperatorId)
      .then((operator) => {
        if (!active) return;
        setForm((current) => ({ ...current, operatorId: operator.id }));
        if (user?.role === "SUPER_ADMIN")
          setSelectedAgencyId(operator.agencyId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialOperatorId, editing, user?.role]);

  useEffect(() => {
    if (!busId) return;
    let active = true;
    getBusById(busId)
      .then((bus) => {
        if (!active) return;
        setSelectedAgencyId(bus.branch.agencyId ?? user?.agencyId ?? "");
        setOriginalStatus(bus.status);
        setForm({
          busNumber: bus.busNumber,
          operatorId: bus.operatorId ?? "",
          busType: bus.busType as BusForm["busType"],
          climate: bus.climate ?? "AC",
          totalSeats: String(bus.totalSeats),
          branchId: bus.branch.id,
          branchIds: bus.branchIds?.length ? bus.branchIds : [bus.branch.id],
          status: bus.status,
          make: bus.make ?? "",
          model: bus.model ?? "",
          year: bus.year ? String(bus.year) : "",
          color: bus.color ?? "",
          description: bus.description ?? "",
          amenities: bus.amenities ?? [],
          photos: (bus.photos ?? []).map(busPhotoUrl),
        });
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load bus details"),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [busId, user?.agencyId]);

  const availableBranches = useMemo(
    () =>
      branches.filter(
        (branch) =>
          user?.role !== "SUPER_ADMIN" || branch.agencyId === selectedAgencyId,
      ),
    [branches, selectedAgencyId, user?.role],
  );
  const defaultBranch =
    availableBranches.find(
      (branch) => branch.id === user?.branchId && branch.status !== "INACTIVE",
    ) ?? availableBranches.find((branch) => branch.status !== "INACTIVE");
  const effectiveBranchId =
    (form.branchId &&
    availableBranches.some((branch) => branch.id === form.branchId)
      ? form.branchId
      : defaultBranch?.id) ?? "";
  const validSelectedBranchIds = form.branchIds.filter((id) =>
    availableBranches.some((branch) => branch.id === id),
  );
  const effectiveBranchIds = validSelectedBranchIds.length
    ? validSelectedBranchIds
    : effectiveBranchId
      ? [effectiveBranchId]
      : [];
  const setField = <K extends keyof BusForm>(key: K, value: BusForm[K]) => {
    setError("");
    setForm((current) => ({ ...current, [key]: value }));
  };

  function validateDetails() {
    if (operatorsLoading) {
      setError("Wait for operator options to load.");
      return false;
    }
    if (
      form.operatorId &&
      !operators.some((operator) => operator.id === form.operatorId)
    ) {
      setError("Select an operator from this agency or choose Self.");
      return false;
    }
    const missing = [
      [form.busNumber, "Bus number"],
      [form.totalSeats, "Seat count"],
    ].find(([value]) => !value.trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return false;
    }
    if (!isValidBusNumber(form.busNumber)) {
      setError(localizeText("Enter a valid bus number (e.g. GJ-01-AB-1234)."));
      return false;
    }
    if (!effectiveBranchIds.length) {
      setError(
        "No branch is available for this agency. Add an active branch before saving a bus.",
      );
      return false;
    }
    if (
      Number(form.totalSeats) < 1 ||
      !Number.isInteger(Number(form.totalSeats)) ||
      Number(form.totalSeats) > 100
    ) {
      setError(localizeText("Enter a valid seat count."));
      return false;
    }
    setError("");
    return true;
  }

  function validateFeatures() {
    if (
      form.year &&
      (!Number.isInteger(Number(form.year)) ||
        Number(form.year) < 1950 ||
        Number(form.year) > 2100)
    ) {
      setError(localizeText("Enter a valid manufacturing year."));
      return false;
    }
    return true;
  }

  function nextStep() {
    if (step === 0 && (!validateDetails() || !validateFeatures())) return;
    if (step === 1 && !validateDetails()) return;
    if (step === 2 && !validateFeatures()) return;
    setError("");
    setStep((current) => Math.min(steps.length - 1, current + 1));
  }

  async function uploadPhotos(files: FileList | File[]) {
    const images = Array.from(files);
    if (!images.length) return;
    if (form.photos.length + images.length > 12) {
      setError("You can add up to 12 bus photos.");
      return;
    }
    if (
      images.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 8 * 1024 * 1024,
      )
    ) {
      setError("Use JPEG, PNG, or WebP images up to 8 MB each.");
      return;
    }
    setUploadingPhotos(true);
    setError("");
    try {
      const uploaded: string[] = [];
      for (const file of images) uploaded.push(await uploadBusPhoto(file));
      setField("photos", [...form.photos, ...uploaded]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed.");
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function save() {
    if (
      saving ||
      !(
        user?.role === "SUPER_ADMIN" ||
        user?.permissions.includes(editing ? "bus:update" : "bus:create")
      )
    )
      return;
    if (!validateDetails()) {
      setStep(0);
      return;
    }
    if (!validateFeatures()) {
      setStep(0);
      return;
    }
    if (
      !(await confirmStatusChange(
        confirm,
        form.busNumber,
        originalStatus,
        form.status,
      ))
    )
      return;
    setSaving(true);
    setError("");
    const payload = {
      busNumber: (editing
        ? form.busNumber
        : form.busNumber.toUpperCase()
      ).trim(),
      operatorId: form.operatorId || null,
      busType: form.busType,
      climate: form.climate,
      totalSeats: Number(form.totalSeats),
      branchId: effectiveBranchId,
      branchIds: effectiveBranchIds,
      status: form.status,
      ...(user?.role === "SUPER_ADMIN" ? { agencyId: selectedAgencyId } : {}),
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      description: form.description.trim() || null,
      amenities: form.amenities,
      photos: form.photos.map(busPhotoUrl),
    };
    try {
      let savedId = busId || createdBusId;
      let savedBus: Bus | undefined;
      if (savedId) savedBus = await updateBus(savedId, payload);
      else {
        savedBus = await createBus(payload);
        savedId = savedBus.id;
        setCreatedBusId(savedId);
      }
      if (standaloneNew) {
        draftCompleted.current = true;
        sessionStorage.removeItem(draftKey);
      }
      if (onSaved) {
        onSaved(await getBusById(savedId!));
        return;
      }
      router.push(`/dashboard/buses/${savedId}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save bus"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes(editing ? "bus:update" : "bus:create")
  ))
    return (
      <Card>
        <p>You do not have permission to change this record.</p>
        <Link className="text-link" href="/dashboard/buses">
          Back to buses
        </Link>
      </Card>
    );

  if (loading)
    return (
      <Card>
        <RecordSkeleton />
      </Card>
    );

  return (
    <RecordPage
      title={editing ? "Edit bus" : "Add a bus"}
      description={
        editing
          ? "Update vehicle information, photos, or passenger layout."
          : "Set up the vehicle, add optional fleet details, then map its seats."
      }
      backHref={busId ? `/dashboard/buses/${busId}` : "/dashboard/buses"}
      backLabel={busId ? "Back to details" : "Back to list"}
      eyebrow={editing ? "Edit vehicle" : "New vehicle"}
      hideHero
    >
      <Card
        className="bus-form-style-218 bus-form-workspace"
        data-standalone={onSaved ? "false" : "true"}
      >
        <StepProgress
          steps={steps}
          current={step}
          label="Bus setup steps"
          busy={saving}
          onStepChange={(index) => {
            if (index > step && (!validateDetails() || !validateFeatures()))
              return;
            if (index > 2 && !validateFeatures()) return;
            setError("");
            setStep(index);
          }}
        />
        <div ref={panelRef} className="bus-form-style-237 step-form-panel">
          <ValidatedForm
            key={step}
            onSubmit={(event) => {
              event.preventDefault();
              if (step < 5) nextStep();
              else void save();
            }}
          >
            <FormError message={error} />
            {step === 0 && (
              <section
                className="bus-form-style-241"
                aria-labelledby="bus-details-heading"
              >
                <div>
                  <h2 id="bus-details-heading" className="bus-form-style-242">
                    <Translate text={"Bus details"} />
                  </h2>
                  <p className="bus-form-style-242-2">
                    <Translate
                      text={"Enter the basic information about the bus."}
                    />
                  </p>
                </div>
                <div className="bus-details-card">
                  {user?.role === "SUPER_ADMIN" && (
                    <label className={labelClass}>
                      <Translate text={"Agency"} />{" "}
                      <span className="bus-form-style-243">*</span>
                      <CustomSelect
                        required
                        className={inputClass}
                        value={selectedAgencyId}
                        onChange={(event) => {
                          setSelectedAgencyId(event.target.value);
                          setField("branchId", "");
                          setField("branchIds", []);
                          setField("operatorId", "");
                        }}
                      >
                        <option value="">
                          <Translate text={"Select agency"} />
                        </option>
                        {agencies.map((agency) => (
                          <option key={agency.id} value={agency.id}>
                            {agency.name}
                          </option>
                        ))}
                      </CustomSelect>
                    </label>
                  )}
                  <div className="bus-form-style-244">
                    <label className={labelClass}>
                      <Translate text={"Bus number"} />{" "}
                      <span className="bus-form-style-245">*</span>
                      <input
                        required
                        className={inputClass}
                        value={form.busNumber}
                        onChange={(event) =>
                          setField(
                            "busNumber",
                            editing
                              ? event.target.value
                              : event.target.value.toUpperCase(),
                          )
                        }
                        placeholder="e.g. AT-204"
                        autoComplete="off"
                      />
                    </label>
                    <label className={labelClass}>
                      <Translate text={"Operator"} />
                      <CustomSelect
                        className={inputClass}
                        value={form.operatorId}
                        disabled={operatorsLoading}
                        onChange={(event) => {
                          if (event.target.value === "__add_operator__") {
                            setShowAddOperator(true);
                            return;
                          }
                          setField("operatorId", event.target.value);
                        }}
                      >
                        <option value="">Self (our fleet)</option>
                        {canCreateOperator && (
                          <option value="__add_operator__">
                            + {t("Add operator")}
                          </option>
                        )}
                        {operators.map((operator) => (
                          <option key={operator.id} value={operator.id}>
                            {operator.name}
                          </option>
                        ))}
                      </CustomSelect>
                    </label>
                    <div className="bus-form-branch-field">
                      <BranchMultiSelect
                        className="bus-branch-picker"
                        branches={availableBranches
                          .filter(
                            (branch) =>
                              branch.status !== "INACTIVE" ||
                              effectiveBranchIds.includes(branch.id),
                          )
                          .map((branch) => ({
                            id: branch.id,
                            name:
                              branch.status === "INACTIVE"
                                ? `${branch.name} (Inactive)`
                                : branch.name,
                          }))}
                        selectedIds={effectiveBranchIds}
                        onChange={(ids) =>
                          setForm((current) => ({
                            ...current,
                            branchIds: ids,
                            branchId: ids.includes(current.branchId)
                              ? current.branchId
                              : (ids[0] ?? ""),
                          }))
                        }
                        currentBranchId={user?.branchId ?? undefined}
                        label="Branches"
                        required
                      />
                    </div>
                    {editing && (
                      <label className={labelClass}>
                        <Translate text={"Status"} />
                        <CustomSelect
                          className={inputClass}
                          value={form.status}
                          onChange={(event) =>
                            setField("status", event.target.value)
                          }
                        >
                          <option value="ACTIVE">
                            <Translate text={"Active"} />
                          </option>
                          <option value="INACTIVE">
                            <Translate text={"Inactive"} />
                          </option>
                        </CustomSelect>
                      </label>
                    )}
                  </div>
                </div>
                <div className="bus-vehicle-card">
                  <div className="bus-card-heading">
                    <span>
                      <BusFront size={18} />
                    </span>
                    <div>
                      <strong>Vehicle information</strong>
                      <small>Add the bus vehicle details (optional).</small>
                    </div>
                  </div>
                  <div className="bus-form-style-259">
                    <label className={labelClass}>
                      <Translate text={"Manufacturer"} />
                      <input
                        className={inputClass}
                        value={form.make}
                        onChange={(event) =>
                          setField("make", event.target.value)
                        }
                        placeholder="Volvo"
                      />
                    </label>
                    <label className={labelClass}>
                      <Translate text={"Model"} />
                      <input
                        className={inputClass}
                        value={form.model}
                        onChange={(event) =>
                          setField("model", event.target.value)
                        }
                        placeholder="9400 B8R"
                      />
                    </label>
                    <label className={labelClass}>
                      <Translate text={"Year"} />
                      <input
                        className={inputClass}
                        type="number"
                        min="1950"
                        max="2100"
                        value={form.year}
                        onChange={(event) =>
                          setField("year", event.target.value)
                        }
                        placeholder="2025"
                      />
                    </label>
                    <label className={labelClass}>
                      <Translate text={"Color"} />
                      <input
                        className={inputClass}
                        value={form.color}
                        onChange={(event) =>
                          setField("color", event.target.value)
                        }
                        placeholder="White / blue"
                      />
                    </label>
                  </div>
                  <label className={labelClass}>
                    <Translate text={"Description"} />{" "}
                    <span className="bus-form-style-265">
                      <Translate text={"Optional"} />
                    </span>
                    <textarea
                      aria-label={`${t("Description")} (${t("Optional")})`}
                      className={cn(inputClass, "bus-form-style-265-2")}
                      maxLength={2000}
                      value={form.description}
                      onChange={(event) =>
                        setField("description", event.target.value)
                      }
                      placeholder="Notes about the vehicle, configuration, or service class"
                    />
                  </label>
                </div>
              </section>
            )}

            {step === 1 && (
              <section
                className="bus-form-style-257"
                aria-label="Seat and coach configuration"
              >
                <div className="bus-coach-grid">
                  <div className="bus-coach-controls">
                    <div className="bus-coach-row">
                      <fieldset className="bus-climate-field">
                        <legend>Bus comfort</legend>
                        <div className="bus-climate-options">
                          {(["AC", "NON_AC"] as const).map((climate) => (
                            <button
                              key={climate}
                              type="button"
                              aria-pressed={form.climate === climate}
                              className={
                                form.climate === climate ? "active" : ""
                              }
                              onClick={() => setField("climate", climate)}
                            >
                              {climate === "AC" ? (
                                <Snowflake size={18} />
                              ) : (
                                <Sun size={18} />
                              )}
                              {climate === "AC" ? "AC" : "Non-AC"}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <fieldset className="bus-climate-field">
                        <legend>Seat arrangement</legend>
                        <div className="bus-climate-options">
                          <button
                            type="button"
                            aria-pressed={form.busType === "SEATER"}
                            className={
                              form.busType === "SEATER" ? "active" : ""
                            }
                            onClick={() => setField("busType", "SEATER")}
                          >
                            <Armchair size={16} /> Seater
                          </button>
                          <button
                            type="button"
                            aria-pressed={form.busType === "SLEEPER"}
                            className={
                              form.busType === "SLEEPER" ? "active" : ""
                            }
                            onClick={() => setField("busType", "SLEEPER")}
                          >
                            <BedDouble size={16} /> Sleeper
                          </button>
                          <button
                            type="button"
                            aria-pressed={form.busType === "SEATER_SLEEPER"}
                            className={
                              form.busType === "SEATER_SLEEPER" ? "active" : ""
                            }
                            onClick={() =>
                              setField("busType", "SEATER_SLEEPER")
                            }
                          >
                            <Layers size={16} /> Seater + sleeper
                          </button>
                        </div>
                      </fieldset>
                    </div>
                    <div className="bus-coach-capacity-row">
                      <div className="bus-seating-config bus-coach-capacity-input">
                        <label className={labelClass}>
                          Total seats / berths
                          <input
                            className={inputClass}
                            type="number"
                            min="1"
                            max="100"
                            value={form.totalSeats}
                            onChange={(event) => {
                              const raw = event.target.value;
                              const num = Number.parseInt(raw, 10);
                              setField(
                                "totalSeats",
                                raw !== "" && Number.isFinite(num) && num > 100
                                  ? "100"
                                  : raw,
                              );
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {step === 2 && (
              <section
                className="bus-form-style-257"
                aria-labelledby="bus-features-heading"
              >
                <div>
                  <h2 id="bus-features-heading" className="bus-form-style-258">
                    <Translate text={"Features & photos"} />
                  </h2>
                  <p className="bus-form-style-258-2">
                    <Translate
                      text={
                        "Add optional amenities and photos to help identify the bus."
                      }
                    />
                  </p>
                </div>
                <fieldset className="bus-amenities-card">
                  <legend className="visually-hidden">
                    <Translate text={"Amenities"} />
                  </legend>
                  <div className="bus-card-heading">
                    <span>
                      <Wifi size={18} />
                    </span>
                    <div>
                      <strong>
                        <Translate text={"Amenities"} />
                      </strong>
                      <small>
                        <Translate text={"Optional"} />
                      </small>
                    </div>
                  </div>
                  <div className="bus-form-style-268">
                    {amenitiesOptions.map((amenity, index) => {
                      const Icon = amenityIcons[index];
                      return (
                        <label
                          key={amenity}
                          className={cn(
                            "bus-form-style-269",
                            form.amenities.includes(amenity)
                              ? "bus-form-style-269-2"
                              : "bus-form-style-269-3",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="bus-form-style-269-4"
                            checked={form.amenities.includes(amenity)}
                            onChange={(event) =>
                              setField(
                                "amenities",
                                event.target.checked
                                  ? [...form.amenities, amenity]
                                  : form.amenities.filter(
                                      (item) => item !== amenity,
                                    ),
                              )
                            }
                          />
                          <Icon size={16} aria-hidden="true" /> {amenity}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="bus-form-style-272 bus-photos-card">
                  <div className="bus-card-heading">
                    <span>
                      <ImagePlus size={18} />
                    </span>
                    <div>
                      <strong>Bus photos</strong>
                      <small>
                        Upload clear photos of the bus exterior and interior.
                      </small>
                    </div>
                  </div>
                  <label
                    htmlFor="bus-photo-files"
                    className="bus-photo-dropzone"
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDraggingPhotos(true);
                    }}
                    onDragLeave={() => setDraggingPhotos(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDraggingPhotos(false);
                      void uploadPhotos(event.dataTransfer.files);
                    }}
                    data-dragging={draggingPhotos}
                  >
                    <Upload size={24} />
                    <strong>
                      {uploadingPhotos
                        ? "Uploading photos…"
                        : "Drop bus photos here or choose files"}
                    </strong>
                    <span>
                      JPEG, PNG, or WebP · up to 8 MB each · 12 photos maximum
                    </span>
                    <input
                      id="bus-photo-files"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploadingPhotos}
                      onChange={(event) => {
                        if (event.target.files)
                          void uploadPhotos(event.target.files);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  {form.photos.length > 0 ? (
                    <div className="bus-form-style-275">
                      {form.photos.map((photo, index) => (
                        <figure
                          key={photo}
                          className="group bus-form-style-275-2"
                        >
                          <img
                            loading="lazy"
                            decoding="async"
                            src={busPhotoUrl(photo)}
                            alt={`Bus photo ${index + 1}`}
                            className="bus-form-style-275-3"
                          />
                          <figcaption className="bus-form-style-275-4">
                            <Translate text={"Photo"} /> {index + 1}
                          </figcaption>
                          <button
                            type="button"
                            aria-label={`Remove bus photo ${index + 1}`}
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: "Remove photo?",
                                  description: `Remove photo ${index + 1} from this bus? Save the bus to apply this change.`,
                                  confirmLabel: "Remove",
                                  destructive: true,
                                })
                              )
                                setField(
                                  "photos",
                                  form.photos.filter(
                                    (value) => value !== photo,
                                  ),
                                );
                            }}
                            className="bus-form-style-275-5 button-destructive"
                            style={{
                              background: "#dc2626",
                              color: "#fff",
                              borderColor: "#b91c1c",
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </figure>
                      ))}
                    </div>
                  ) : (
                    <div className="bus-form-style-275-6">
                      <ImagePlus size={18} />{" "}
                      <Translate text={"No bus photos added"} />
                    </div>
                  )}
                </div>
              </section>
            )}

            {step === 3 && (
              <section
                className="bus-form-style-283"
                aria-label="Review bus information and seat map"
              >
                <div className="bus-review-intro">
                  <div>
                    <h2>
                      <Translate text={"Review"} />
                    </h2>
                    <p>
                      <Translate text={"Check before saving"} />
                    </p>
                  </div>
                  <span className="bus-review-plate">
                    {form.busNumber || "—"}
                  </span>
                </div>
                <div className="bus-review-grid">
                  <div className="bus-review-details">
                    <div className="bus-form-style-285">
                      <div className="bus-form-style-286">
                        <div className="bus-form-style-286-2">
                          <div>
                            <p className="bus-form-style-286-3">
                              <Translate text={"Vehicle"} />
                            </p>
                            <h3 className="bus-form-style-286-4">
                              {form.busNumber || "Bus number not set"}
                            </h3>
                          </div>
                          <Badge>{form.status}</Badge>
                        </div>
                        <dl className="bus-form-style-286-5">
                          <div>
                            <dt className="bus-form-style-286-8">
                              <Translate text={"Type"} />
                            </dt>
                            <dd className="bus-form-style-286-9">
                              {form.climate === "AC" ? "AC" : "Non-AC"} ·{" "}
                              {form.busType.replaceAll("_", " + ")}
                            </dd>
                          </div>
                          <div>
                            <dt className="bus-form-style-286-12">
                              <Translate text={"Branches"} />
                            </dt>
                            <dd className="bus-form-style-286-13">
                              {availableBranches
                                .filter((branch) =>
                                  effectiveBranchIds.includes(branch.id),
                                )
                                .map((branch) => branch.name)
                                .join(", ") || "—"}
                            </dd>
                          </div>
                          <div>
                            <dt className="bus-form-style-286-14">
                              <Translate text={"Brand / model"} />
                            </dt>
                            <dd className="bus-form-style-286-15">
                              {[form.make, form.model]
                                .filter(Boolean)
                                .join(" ") || "—"}
                            </dd>
                          </div>
                          <div>
                            <dt className="bus-form-style-286-16">
                              <Translate text={"Year / color"} />
                            </dt>
                            <dd className="bus-form-style-286-17">
                              {[form.year, form.color]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </dd>
                          </div>
                        </dl>
                      </div>
                      <div className="bus-form-style-287">
                        <p className="bus-form-style-287-2">
                          <Translate text={"Seat plan"} />
                        </p>
                        <div className="bus-form-style-287-3">
                          <strong className="bus-form-style-287-4">
                            {form.totalSeats}
                          </strong>
                          <span className="bus-form-style-287-5">
                            <Translate text={"seats / berths"} />
                          </span>
                        </div>
                        <p className="bus-form-style-287-6">
                          {form.busType.replaceAll("_", " + ")} ·{" "}
                          {form.climate === "AC" ? "AC" : "Non-AC"}
                        </p>
                        <p className="bus-form-style-287-8">
                          {form.photos.length}{" "}
                          <LocalizedValue
                            value={
                              form.photos.length === 1
                                ? "bus photo"
                                : "bus photos"
                            }
                          />
                        </p>
                      </div>
                    </div>

                    <div className="bus-review-amenities">
                      <div className="bus-card-heading">
                        <span>
                          <Wifi size={17} />
                        </span>
                        <div>
                          <strong>Amenities & photos</strong>
                          <small>
                            {form.amenities.length
                              ? "Selected for this bus"
                              : "No amenities added"}{" "}
                            · {form.photos.length}{" "}
                            {form.photos.length === 1 ? "photo" : "photos"}
                          </small>
                        </div>
                      </div>
                      {form.amenities.length > 0 && (
                        <div className="bus-review-chips">
                          {form.amenities.map((amenity) => (
                            <span key={amenity}>{amenity}</span>
                          ))}
                        </div>
                      )}
                      {form.photos.length > 0 && (
                        <div className="bus-form-style-289">
                          {form.photos.map((photo, index) => (
                            <img
                              loading="lazy"
                              decoding="async"
                              key={photo}
                              src={busPhotoUrl(photo)}
                              alt={`Bus photo ${index + 1}`}
                              className="bus-form-style-289-2"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="bus-form-style-290">
                  <CheckCircle2 size={17} />{" "}
                  <LocalizedValue
                    value={
                      editing
                        ? "Changes will update this bus record."
                        : "The bus will be saved to your fleet."
                    }
                  />
                </div>
              </section>
            )}

            <div className="bus-form-style-294 bus-wizard-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  step === 0
                    ? onCancel
                      ? onCancel()
                      : router.push(
                          busId
                            ? `/dashboard/buses/${busId}`
                            : "/dashboard/buses",
                        )
                    : setStep((current) => current - 1)
                }
                disabled={saving}
              >
                <ArrowLeft size={16} />{" "}
                <LocalizedValue value={step === 0 ? "Cancel" : "Back"} />
              </Button>
              <div className="bus-form-style-296">
                {step < steps.length - 1 ? (
                  <Button type="submit">
                    <LocalizedValue
                      value={
                        step === 0
                          ? "Continue to seats"
                          : step === 1
                            ? "Continue to features"
                            : "Review"
                      }
                    />{" "}
                    <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <LoaderCircle
                          className="bus-form-style-297"
                          size={16}
                        />{" "}
                        <Translate text={"Saving bus…"} />
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />{" "}
                        <LocalizedValue
                          value={editing ? "Save bus changes" : "Save bus"}
                        />
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </ValidatedForm>
        </div>
        {showAddOperator && (
          <AddOperatorModal
            initialAgencyId={selectedAgencyId || user?.agencyId || ""}
            onClose={() => setShowAddOperator(false)}
            onCreated={(operator) => {
              if (
                user?.role === "SUPER_ADMIN" &&
                operator.agencyId !== selectedAgencyId
              ) {
                setSelectedAgencyId(operator.agencyId);
                setField("branchId", "");
                setField("branchIds", []);
              }
              setOperators((current) =>
                [
                  ...current.filter((item) => item.id !== operator.id),
                  operator,
                ].sort((left, right) => left.name.localeCompare(right.name)),
              );
              setField("operatorId", operator.id);
              setShowAddOperator(false);
            }}
          />
        )}
      </Card>
    </RecordPage>
  );
}
