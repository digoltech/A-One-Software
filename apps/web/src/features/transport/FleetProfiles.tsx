"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import {
  Activity,
  Armchair,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BarChart3,
  BedDouble,
  BusFront,
  CalendarClock,
  Check,
  Eye,
  Info,
  Layers,
  Pencil,
  Plus,
  Power,
  Route as RouteIcon,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  getBusById,
  busPhotoUrl,
  getOperator,
  getBuses,
  getDrivers,
  getTrips,
  deactivateBusById,
  deactivateDriverById,
  updateBus,
  updateDriver,
  updateOperator,
  uploadBusPhoto,
  type Bus,
  type Operator,
  type Driver,
  type Trip,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  RecordFields,
  RecordSection,
  ViewRecordLink,
} from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import "../../styles/bus-detail.css";
import "../../styles/fleet-hub.css";
import "../../styles/icon-actions.css";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/fleet-profiles.css";
import { DeleteRecordButton } from "../../ui/DeleteRecordButton";
import { DeactivateRecordModal } from "../management/DeactivateRecordModal";
import { CustomSelect } from "../../ui/CustomSelect";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { packOperatorMeta, parseOperatorMeta } from "./operator-formatters";

export function OperatorProfile({ name }: { name: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const isSelf = name.toLowerCase() === "self";
  const agencyIdParam = searchParams?.get("agencyId") || "";
  const targetAgencyId =
    agencyIdParam || (user?.role !== "SUPER_ADMIN" ? user?.agencyId : "");

  const [operator, setOperator] = useState<Operator | null>(null);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [activeTab, setActiveTab] = useState<
    "buses" | "drivers" | "contact" | "stats" | "updates"
  >("buses");
  const [busSearch, setBusSearch] = useState("");
  const [busBranchFilter, setBusBranchFilter] = useState("");
  const [busStatusFilter, setBusStatusFilter] = useState("");
  const [driverSearch, setDriverSearch] = useState("");
  const [driverBranchFilter, setDriverBranchFilter] = useState("");
  const [driverStatusFilter, setDriverStatusFilter] = useState("");
  const [linkedTrips, setLinkedTrips] = useState<Trip[]>([]);
  const [quickView, setQuickView] = useState<{
    kind: "bus" | "driver";
    id: string;
  } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const confirm = useConfirmation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (isSelf) {
          const fetchAgencyId =
            agencyIdParam ||
            (user?.role !== "SUPER_ADMIN" ? user?.agencyId : undefined);
          const busList = await fetchAllPages((page) =>
            getBuses({
              limit: "100",
              page: String(page),
              operatorId: "self",
              ...(fetchAgencyId ? { agencyId: fetchAgencyId } : {}),
            }),
          );

          if (active) setBuses(busList);

          const tripResults = await Promise.all(
            busList.map((bus) =>
              fetchAllPages((page) =>
                getTrips({ busId: bus.id, limit: "100", page: String(page) }),
              ),
            ),
          );
          const trips = tripResults.flat();
          const tripById = new Map(trips.map((trip) => [trip.id, trip]));
          const uniqueTrips = Array.from(tripById.values());
          const matchedDrivers = await fetchAllPages((page) =>
            getDrivers({
              limit: "100",
              page: String(page),
              operatorId: "self",
              ...(fetchAgencyId ? { agencyId: fetchAgencyId } : {}),
            }),
          );

          if (active) {
            setDrivers(matchedDrivers);
            setLinkedTrips(uniqueTrips);
          }
        } else {
          const operatorRecord = await getOperator(name);
          if (active) setOperator(operatorRecord);
          const busList = await fetchAllPages((page) =>
            getBuses({ limit: "100", page: String(page), operatorId: name }),
          );

          if (active) setBuses(busList);

          const tripResults = await Promise.all(
            busList.map((bus) =>
              fetchAllPages((page) =>
                getTrips({ busId: bus.id, limit: "100", page: String(page) }),
              ),
            ),
          );
          const trips = tripResults.flat();
          const tripById = new Map(trips.map((trip) => [trip.id, trip]));
          const uniqueTrips = Array.from(tripById.values());
          const matchedDrivers = await fetchAllPages((page) =>
            getDrivers({
              limit: "100",
              page: String(page),
              operatorId: name,
              agencyId: operatorRecord.agencyId,
            }),
          );

          if (active) {
            setDrivers(matchedDrivers);
            setLinkedTrips(uniqueTrips);
          }
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load operator details",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [name, isSelf, agencyIdParam, user?.agencyId, user?.role]);

  useEffect(() => {
    if (!quickView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickView(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [quickView]);

  const operatorName = isSelf ? "Self" : (operator?.name ?? "Operator");

  const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
  const totalSeats = buses.reduce((sum, bus) => sum + bus.totalSeats, 0);
  const distinctBranches = Array.from(
    new Set(
      [
        ...buses.map((bus) => bus.branch?.name),
        ...drivers.map((driver) => driver.branch?.name),
      ].filter((branchName): branchName is string => Boolean(branchName)),
    ),
  );

  async function deactivateFleetRecord(kind: "bus" | "driver", id: string) {
    const bus = buses.find((row) => row.id === id);
    const driver = drivers.find((row) => row.id === id);
    const recordName =
      kind === "bus"
        ? bus?.busNumber
        : `${driver?.firstName ?? ""} ${driver?.lastName ?? ""}`.trim();
    if (!recordName || savingId) return;
    const associations =
      kind === "bus"
        ? linkedTrips.filter((trip) => trip.bus?.id === id)
        : linkedTrips.filter((trip) => trip.driver?.id === id);
    const bookingCount = associations.reduce(
      (sum, trip) => sum + (trip._count?.bookings ?? 0),
      0,
    );
    const linkedDescription = associations.length
      ? associations
          .map(
            (trip) =>
              `${trip.tripCode} (${trip._count?.bookings ?? 0} bookings)`,
          )
          .join(", ")
      : "no tours or bookings";
    const confirmed = await confirm({
      title: `Deactivate ${kind}?`,
      description: `${recordName} is linked to ${associations.length} trip(s) and ${bookingCount} booking(s). Linked trips: ${linkedDescription}. Deactivation does not delete these records. Continue?`,
      confirmLabel: "Deactivate",
      destructive: true,
    });
    if (!confirmed) return;
    setSavingId(id);
    setError("");
    try {
      if (kind === "bus") {
        await deactivateBusById(id);
        setBuses((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, status: "INACTIVE" } : row,
          ),
        );
      } else {
        await deactivateDriverById(id);
        setDrivers((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, status: "INACTIVE" } : row,
          ),
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : `Unable to deactivate ${kind}`,
      );
    } finally {
      setSavingId(null);
    }
  }

  async function deactivateOperatorFleet() {
    setSavingId(name);
    setError("");
    try {
      const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
      const activeDrivers = drivers.filter(
        (driver) => driver.status === "ACTIVE",
      );
      const nextNotes = packOperatorMeta({
        ...parseOperatorMeta(operator?.notes),
        paused: true,
      });
      await Promise.all([
        ...activeBuses.map((bus) => deactivateBusById(bus.id)),
        ...activeDrivers.map((driver) => deactivateDriverById(driver.id)),
        ...(!isSelf ? [updateOperator(name, { notes: nextNotes })] : []),
      ]);
      if (!isSelf) {
        setOperator((prev) => (prev ? { ...prev, notes: nextNotes } : prev));
      }
      setBuses((rows) => rows.map((bus) => ({ ...bus, status: "INACTIVE" })));
      setDrivers((rows) =>
        rows.map((driver) => ({ ...driver, status: "INACTIVE" })),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to deactivate operator fleet",
      );
      throw cause;
    } finally {
      setSavingId(null);
    }
  }

  async function activateOperatorFleet() {
    setSavingId(name);
    setError("");
    try {
      const inactiveBuses = buses.filter((bus) => bus.status !== "ACTIVE");
      const inactiveDrivers = drivers.filter(
        (driver) => driver.status !== "ACTIVE",
      );
      const nextNotes = packOperatorMeta({
        ...parseOperatorMeta(operator?.notes),
        paused: false,
      });
      await Promise.all([
        ...inactiveBuses.map((bus) => updateBus(bus.id, { status: "ACTIVE" })),
        ...inactiveDrivers.map((driver) =>
          updateDriver(driver.id, { status: "ACTIVE" }),
        ),
        ...(!isSelf ? [updateOperator(name, { notes: nextNotes })] : []),
      ]);
      if (!isSelf) {
        setOperator((prev) => (prev ? { ...prev, notes: nextNotes } : prev));
      }
      setBuses((rows) => rows.map((bus) => ({ ...bus, status: "ACTIVE" })));
      setDrivers((rows) =>
        rows.map((driver) => ({ ...driver, status: "ACTIVE" })),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to activate operator fleet",
      );
    } finally {
      setSavingId(null);
    }
  }

  const hasActiveFleet =
    buses.some((bus) => bus.status === "ACTIVE") ||
    drivers.some((driver) => driver.status === "ACTIVE");
  const isOperatorInactive =
    !isSelf &&
    (parseOperatorMeta(operator?.notes).paused ||
      ((buses.length > 0 || drivers.length > 0) && !hasActiveFleet));

  const updatedRecords = [
    ...buses.map((record) => ({
      id: record.id,
      kind: "Bus",
      name: record.busNumber,
      updatedAt: record.updatedAt,
      href: `/dashboard/buses/${record.id}`,
    })),
    ...drivers.map((record) => ({
      id: record.id,
      kind: "Driver",
      name: `${record.firstName} ${record.lastName}`,
      updatedAt: record.updatedAt,
      href: `/dashboard/drivers/${record.id}`,
    })),
  ]
    .filter((record) => record.updatedAt)
    .sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!));

  return (
    <div className="bus-detail-page">
      <header className="bus-detail-header">
        <div className="bus-detail-title-wrap">
          <Link
            href="/dashboard/operators"
            className="bus-detail-back"
            aria-label={t("Back to operators")}
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="bus-detail-title-copy">
            <div className="bus-detail-title-row">
              <h1>{operatorName}</h1>
              <span
                className={`bus-detail-status ${isOperatorInactive ? "is-inactive" : "is-active"}`}
              >
                {isSelf
                  ? t("Own Fleet")
                  : isOperatorInactive
                    ? t("Inactive")
                    : t("Fleet Operator")}
              </span>
            </div>
            <p>
              {isSelf
                ? t("Buses and drivers managed directly by your agency.")
                : t("Operator profile, approved buses, and drivers")}
            </p>
          </div>
        </div>

        <div className="bus-detail-actions">
          {(user?.role === "SUPER_ADMIN" ||
            user?.permissions.includes("bus:create")) && (
            <Link
              href={
                isSelf
                  ? `/dashboard/buses/new?operatorId=self${targetAgencyId ? `&agencyId=${encodeURIComponent(targetAgencyId)}` : ""}`
                  : `/dashboard/buses/new?operatorId=${encodeURIComponent(name)}`
              }
              className="bus-detail-secondary-btn"
            >
              <Plus size={15} /> {t("Add bus")}
            </Link>
          )}
          {(user?.role === "SUPER_ADMIN" ||
            user?.permissions.includes("driver:create")) && (
            <Link
              href={
                isSelf
                  ? `/dashboard/drivers/new?operatorId=self${targetAgencyId ? `&agencyId=${encodeURIComponent(targetAgencyId)}` : ""}`
                  : `/dashboard/drivers/new?operatorId=${encodeURIComponent(name)}&agencyId=${encodeURIComponent(operator?.agencyId ?? "")}`
              }
              className="bus-detail-secondary-btn"
            >
              <Plus size={15} /> {t("Add driver")}
            </Link>
          )}
          {!isSelf &&
            (user?.role === "SUPER_ADMIN" ||
              user?.role === "AGENCY_ADMIN" ||
              user?.permissions.includes("bus:update")) && (
              <Link
                href={`/dashboard/operators/${encodeURIComponent(name)}/edit`}
                className="bus-detail-edit-btn"
              >
                <Pencil size={14} aria-hidden="true" />
                <span>{t("Edit")}</span>
              </Link>
            )}
          {!isSelf &&
            !loading &&
            (user?.role === "SUPER_ADMIN" ||
              user?.role === "AGENCY_ADMIN" ||
              user?.permissions.includes("bus:update")) &&
            (isOperatorInactive ? (
              <button
                type="button"
                className="bus-detail-secondary-btn"
                disabled={savingId !== null}
                onClick={() => void activateOperatorFleet()}
              >
                <Power size={14} aria-hidden="true" />
                <span>{t("Activate")}</span>
              </button>
            ) : (
              <button
                type="button"
                className="bus-detail-secondary-btn"
                disabled={savingId !== null}
                onClick={() => setDeactivateModalOpen(true)}
              >
                <Ban size={14} aria-hidden="true" />
                <span>{t("Deactivate")}</span>
              </button>
            ))}
          {!isSelf &&
            !loading &&
            (user?.role === "SUPER_ADMIN" ||
              user?.role === "AGENCY_ADMIN" ||
              user?.permissions.includes("bus:delete")) && (
              <DeleteRecordButton
                resource="operators"
                id={name}
                returnHref="/dashboard/operators"
              />
            )}
        </div>
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        <>
          <div className="bus-detail-stats">
            <div className="bus-detail-stat-card">
              <span>{t("Total fleet")}</span>
              <strong>{buses.length} buses</strong>
            </div>
            <div className="bus-detail-stat-card">
              <span>{t("Active fleet")}</span>
              <strong>{activeBuses.length} active</strong>
            </div>
            <div className="bus-detail-stat-card">
              <span>{t("Total capacity")}</span>
              <strong>{totalSeats} seats</strong>
            </div>
            <div className="bus-detail-stat-card">
              <span>{t("Assigned drivers")}</span>
              <strong>{drivers.length} drivers</strong>
            </div>
            <div className="bus-detail-stat-card">
              <span>{t("Branches")}</span>
              <strong>{distinctBranches.length}</strong>
            </div>
          </div>

          <nav className="fleet-tabs" aria-label="Operator sections">
            <button
              type="button"
              className={activeTab === "buses" ? "active" : ""}
              aria-current={activeTab === "buses" ? "page" : undefined}
              onClick={() => setActiveTab("buses")}
            >
              <BusFront size={15} />
              {isSelf ? t("Buses") : t("Approved buses")}
              <span>{buses.length}</span>
            </button>
            <button
              type="button"
              className={activeTab === "drivers" ? "active" : ""}
              aria-current={activeTab === "drivers" ? "page" : undefined}
              onClick={() => setActiveTab("drivers")}
            >
              <Users size={15} />
              {t("Drivers")}
              <span>{drivers.length}</span>
            </button>
            {!isSelf && (
              <button
                type="button"
                className={activeTab === "contact" ? "active" : ""}
                aria-current={activeTab === "contact" ? "page" : undefined}
                onClick={() => setActiveTab("contact")}
              >
                <Info size={15} />
                {t("Contact & business")}
              </button>
            )}
            <button
              type="button"
              className={activeTab === "stats" ? "active" : ""}
              aria-current={activeTab === "stats" ? "page" : undefined}
              onClick={() => setActiveTab("stats")}
            >
              <Activity size={15} />
              {t("Stats")}
            </button>
            <button
              type="button"
              className={activeTab === "updates" ? "active" : ""}
              aria-current={activeTab === "updates" ? "page" : undefined}
              onClick={() => setActiveTab("updates")}
            >
              <CalendarClock size={15} />
              {t("Recent updates")}
            </button>
          </nav>

          {activeTab === "buses" &&
            (() => {
              const filteredBuses = buses.filter((bus) => {
                const q = busSearch.trim().toLowerCase();
                if (q) {
                  const hay =
                    `${bus.busNumber} ${bus.registrationNumber ?? ""} ${bus.branch?.name ?? ""} ${bus.busType} ${bus.addedBy ?? ""}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                if (busBranchFilter && bus.branch?.name !== busBranchFilter)
                  return false;
                if (busStatusFilter && bus.status !== busStatusFilter)
                  return false;
                return true;
              });
              const busBranches = Array.from(
                new Set(buses.map((b) => b.branch?.name).filter(Boolean)),
              ).sort();
              const hasBusFilter = Boolean(
                busSearch.trim() || busBranchFilter || busStatusFilter,
              );
              return (
                <div className="fleet-shell">
                  <div className="fleet-toolbar">
                    <div className="fleet-search-box">
                      <Search size={16} aria-hidden="true" />
                      <input
                        type="search"
                        className="fleet-search-input"
                        value={busSearch}
                        onChange={(e) => setBusSearch(e.target.value)}
                        aria-label={t(
                          "Search bus number, registration or branch",
                        )}
                        placeholder={t(
                          "Search bus number, registration or branch",
                        )}
                      />
                    </div>
                  </div>
                  <div className="fleet-dropdown-row">
                    <CustomSelect
                      aria-label={t("Status")}
                      className={`fleet-dropdown ${busStatusFilter ? "is-active" : ""}`}
                      value={busStatusFilter}
                      onChange={(e) => setBusStatusFilter(e.target.value)}
                    >
                      <option value="">{t("All statuses")}</option>
                      <option value="ACTIVE">{t("Active")}</option>
                      <option value="INACTIVE">{t("Inactive")}</option>
                    </CustomSelect>
                    <CustomSelect
                      aria-label={t("Branch")}
                      className={`fleet-dropdown ${busBranchFilter ? "is-active" : ""}`}
                      value={busBranchFilter}
                      onChange={(e) => setBusBranchFilter(e.target.value)}
                    >
                      <option value="">{t("All branches")}</option>
                      {busBranches.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </CustomSelect>
                    {hasBusFilter && (
                      <button
                        type="button"
                        className="fleet-reset-btn"
                        onClick={() => {
                          setBusSearch("");
                          setBusBranchFilter("");
                          setBusStatusFilter("");
                        }}
                      >
                        {t("Clear filters")}
                      </button>
                    )}
                  </div>

                  <div className="fleet-table-card">
                    {filteredBuses.length === 0 ? (
                      <div className="fleet-empty">
                        <BusFront size={24} aria-hidden="true" />
                        <strong>{t("No buses found")}</strong>
                        <p>
                          {hasBusFilter
                            ? t(
                                "Try clearing filters or searching another bus number.",
                              )
                            : isSelf
                              ? t("No buses registered under your own fleet.")
                              : t(
                                  "No approved buses registered under this operator yet.",
                                )}
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="fleet-table-scroll">
                          <table className="fleet-table">
                            <thead>
                              <tr>
                                <th>{t("Bus number")}</th>
                                <th>{t("Registration")}</th>
                                <th>{t("Type & seats")}</th>
                                <th>{t("Branch · Added by")}</th>
                                <th>{t("Status")}</th>
                                <th aria-label={t("Actions")} />
                              </tr>
                            </thead>
                            <tbody>
                              {filteredBuses.map((bus) => {
                                const isActive = bus.status === "ACTIVE";
                                return (
                                  <tr key={bus.id}>
                                    <td>
                                      <button
                                        type="button"
                                        className="fleet-primary-link"
                                        style={{
                                          background: "none",
                                          border: 0,
                                          padding: 0,
                                          cursor: "pointer",
                                          font: "inherit",
                                        }}
                                        onClick={() =>
                                          setQuickView({
                                            kind: "bus",
                                            id: bus.id,
                                          })
                                        }
                                      >
                                        {bus.busNumber}
                                      </button>
                                    </td>
                                    <td>{bus.registrationNumber || "—"}</td>
                                    <td>
                                      {bus.busType.replaceAll("_", " ")} ·{" "}
                                      {bus.totalSeats} {t("seats")}
                                    </td>
                                    <td>
                                      <RecordOwnershipCell
                                        branchNames={bus.branchNames}
                                        branchName={bus.branch?.name}
                                        addedBy={bus.addedBy}
                                      />
                                    </td>
                                    <td>
                                      <span
                                        className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
                                      >
                                        {t(bus.status)}
                                      </span>
                                    </td>
                                    <td>
                                      <div className="icon-actions-group">
                                        <Link
                                          href={`/dashboard/buses/${encodeURIComponent(bus.id)}`}
                                          className="icon-action-btn is-view"
                                          title={t("View")}
                                          aria-label={`${t("View")} ${bus.busNumber}`}
                                        >
                                          <Eye size={15} aria-hidden="true" />
                                        </Link>
                                        {isActive &&
                                          (user?.role === "SUPER_ADMIN" ||
                                            user?.permissions.includes(
                                              "bus:update",
                                            )) && (
                                            <button
                                              type="button"
                                              className="icon-action-btn is-danger"
                                              disabled={savingId === bus.id}
                                              title={t("Deactivate")}
                                              aria-label={`${t("Deactivate")} ${bus.busNumber}`}
                                              onClick={() =>
                                                void deactivateFleetRecord(
                                                  "bus",
                                                  bus.id,
                                                )
                                              }
                                            >
                                              <Power
                                                size={15}
                                                aria-hidden="true"
                                              />
                                            </button>
                                          )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="fleet-mobile-list">
                          {filteredBuses.map((bus) => {
                            const isActive = bus.status === "ACTIVE";
                            return (
                              <article
                                key={bus.id}
                                className="fleet-mobile-card-row"
                              >
                                <div className="fleet-mobile-card-body">
                                  <div className="fleet-mobile-card-top">
                                    <button
                                      type="button"
                                      className="fleet-primary-link"
                                      style={{
                                        background: "none",
                                        border: 0,
                                        padding: 0,
                                        cursor: "pointer",
                                        font: "inherit",
                                      }}
                                      onClick={() =>
                                        setQuickView({
                                          kind: "bus",
                                          id: bus.id,
                                        })
                                      }
                                    >
                                      {bus.busNumber}
                                    </button>
                                    <span
                                      className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
                                    >
                                      {t(bus.status)}
                                    </span>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Type & seats")}</span>
                                    <strong>
                                      {bus.busType.replaceAll("_", " ")} ·{" "}
                                      {bus.totalSeats} {t("seats")}
                                    </strong>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Registration")}</span>
                                    <strong>
                                      {bus.registrationNumber || "—"}
                                    </strong>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Branch")}</span>
                                    <strong>{bus.branch?.name || "—"}</strong>
                                  </div>
                                  <div className="icon-actions-group">
                                    <Link
                                      href={`/dashboard/buses/${encodeURIComponent(bus.id)}`}
                                      className="icon-action-btn is-view"
                                      title={t("View")}
                                    >
                                      <Eye size={15} aria-hidden="true" />
                                    </Link>
                                    {isActive &&
                                      (user?.role === "SUPER_ADMIN" ||
                                        user?.permissions.includes(
                                          "bus:update",
                                        )) && (
                                        <button
                                          type="button"
                                          className="icon-action-btn is-danger"
                                          disabled={savingId === bus.id}
                                          title={t("Deactivate")}
                                          onClick={() =>
                                            void deactivateFleetRecord(
                                              "bus",
                                              bus.id,
                                            )
                                          }
                                        >
                                          <Power size={15} aria-hidden="true" />
                                        </button>
                                      )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

          {activeTab === "drivers" &&
            (() => {
              const filteredDrivers = drivers.filter((driver) => {
                const q = driverSearch.trim().toLowerCase();
                if (q) {
                  const hay =
                    `${driver.firstName} ${driver.lastName} ${driver.licenseNumber} ${driver.phone} ${driver.branch?.name ?? ""} ${driver.addedBy ?? ""}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                if (
                  driverBranchFilter &&
                  driver.branch?.name !== driverBranchFilter
                )
                  return false;
                if (driverStatusFilter && driver.status !== driverStatusFilter)
                  return false;
                return true;
              });
              const driverBranches = Array.from(
                new Set(drivers.map((d) => d.branch?.name).filter(Boolean)),
              ).sort();
              const hasDriverFilter = Boolean(
                driverSearch.trim() || driverBranchFilter || driverStatusFilter,
              );
              return (
                <div className="fleet-shell">
                  <div className="fleet-toolbar">
                    <div className="fleet-search-box">
                      <Search size={16} aria-hidden="true" />
                      <input
                        type="search"
                        className="fleet-search-input"
                        value={driverSearch}
                        onChange={(e) => setDriverSearch(e.target.value)}
                        aria-label={t(
                          "Search driver, licence, phone or branch",
                        )}
                        placeholder={t(
                          "Search driver, licence, phone or branch",
                        )}
                      />
                    </div>
                  </div>
                  <div className="fleet-dropdown-row">
                    <CustomSelect
                      aria-label={t("Status")}
                      className={`fleet-dropdown ${driverStatusFilter ? "is-active" : ""}`}
                      value={driverStatusFilter}
                      onChange={(e) => setDriverStatusFilter(e.target.value)}
                    >
                      <option value="">{t("All statuses")}</option>
                      <option value="ACTIVE">{t("Active")}</option>
                      <option value="INACTIVE">{t("Inactive")}</option>
                    </CustomSelect>
                    <CustomSelect
                      aria-label={t("Branch")}
                      className={`fleet-dropdown ${driverBranchFilter ? "is-active" : ""}`}
                      value={driverBranchFilter}
                      onChange={(e) => setDriverBranchFilter(e.target.value)}
                    >
                      <option value="">{t("All branches")}</option>
                      {driverBranches.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </CustomSelect>
                    {hasDriverFilter && (
                      <button
                        type="button"
                        className="fleet-reset-btn"
                        onClick={() => {
                          setDriverSearch("");
                          setDriverBranchFilter("");
                          setDriverStatusFilter("");
                        }}
                      >
                        {t("Clear filters")}
                      </button>
                    )}
                  </div>

                  <div className="fleet-table-card">
                    {filteredDrivers.length === 0 ? (
                      <div className="fleet-empty">
                        <Users size={24} aria-hidden="true" />
                        <strong>{t("No drivers found")}</strong>
                        <p>
                          {hasDriverFilter
                            ? t(
                                "Try clearing filters or searching another driver.",
                              )
                            : isSelf
                              ? t("No drivers are assigned to your own fleet.")
                              : t("No drivers are assigned to this operator.")}
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="fleet-table-scroll">
                          <table className="fleet-table">
                            <thead>
                              <tr>
                                <th>{t("Driver")}</th>
                                <th>{t("Licence")}</th>
                                <th>{t("Phone")}</th>
                                <th>{t("Branch · Added by")}</th>
                                <th>{t("Linked tours")}</th>
                                <th>{t("Status")}</th>
                                <th aria-label={t("Actions")} />
                              </tr>
                            </thead>
                            <tbody>
                              {filteredDrivers.map((driver) => {
                                const isActive = driver.status === "ACTIVE";
                                const tourCount = linkedTrips.filter(
                                  (trip) => trip.driver?.id === driver.id,
                                ).length;
                                return (
                                  <tr key={driver.id}>
                                    <td>
                                      <button
                                        type="button"
                                        className="fleet-primary-link"
                                        style={{
                                          background: "none",
                                          border: 0,
                                          padding: 0,
                                          cursor: "pointer",
                                          font: "inherit",
                                        }}
                                        onClick={() =>
                                          setQuickView({
                                            kind: "driver",
                                            id: driver.id,
                                          })
                                        }
                                      >
                                        {driver.firstName} {driver.lastName}
                                      </button>
                                    </td>
                                    <td>{driver.licenseNumber || "—"}</td>
                                    <td>{driver.phone}</td>
                                    <td>
                                      <RecordOwnershipCell
                                        branchNames={driver.branchNames}
                                        branchName={driver.branch?.name}
                                        addedBy={driver.addedBy}
                                      />
                                    </td>
                                    <td>{tourCount}</td>
                                    <td>
                                      <span
                                        className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
                                      >
                                        {t(driver.status)}
                                      </span>
                                    </td>
                                    <td>
                                      <div className="icon-actions-group">
                                        <Link
                                          href={`/dashboard/drivers/${encodeURIComponent(driver.id)}`}
                                          className="icon-action-btn is-view"
                                          title={t("View")}
                                          aria-label={`${t("View")} ${driver.firstName}`}
                                        >
                                          <Eye size={15} aria-hidden="true" />
                                        </Link>
                                        {isActive &&
                                          (user?.role === "SUPER_ADMIN" ||
                                            user?.permissions.includes(
                                              "driver:update",
                                            )) && (
                                            <button
                                              type="button"
                                              className="icon-action-btn is-danger"
                                              disabled={savingId === driver.id}
                                              title={t("Deactivate")}
                                              aria-label={`${t("Deactivate")} ${driver.firstName}`}
                                              onClick={() =>
                                                void deactivateFleetRecord(
                                                  "driver",
                                                  driver.id,
                                                )
                                              }
                                            >
                                              <Power
                                                size={15}
                                                aria-hidden="true"
                                              />
                                            </button>
                                          )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="fleet-mobile-list">
                          {filteredDrivers.map((driver) => {
                            const isActive = driver.status === "ACTIVE";
                            return (
                              <article
                                key={driver.id}
                                className="fleet-mobile-card-row"
                              >
                                <div className="fleet-mobile-card-body">
                                  <div className="fleet-mobile-card-top">
                                    <button
                                      type="button"
                                      className="fleet-primary-link"
                                      style={{
                                        background: "none",
                                        border: 0,
                                        padding: 0,
                                        cursor: "pointer",
                                        font: "inherit",
                                      }}
                                      onClick={() =>
                                        setQuickView({
                                          kind: "driver",
                                          id: driver.id,
                                        })
                                      }
                                    >
                                      {driver.firstName} {driver.lastName}
                                    </button>
                                    <span
                                      className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
                                    >
                                      {t(driver.status)}
                                    </span>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Phone")}</span>
                                    <strong>{driver.phone}</strong>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Licence")}</span>
                                    <strong>
                                      {driver.licenseNumber || "—"}
                                    </strong>
                                  </div>
                                  <div className="fleet-mobile-kv">
                                    <span>{t("Branch")}</span>
                                    <strong>
                                      {driver.branch?.name || "—"}
                                    </strong>
                                  </div>
                                  <div className="icon-actions-group">
                                    <Link
                                      href={`/dashboard/drivers/${encodeURIComponent(driver.id)}`}
                                      className="icon-action-btn is-view"
                                      title={t("View")}
                                    >
                                      <Eye size={15} aria-hidden="true" />
                                    </Link>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

          {activeTab === "contact" && !isSelf && (
            <div className="bus-detail-grid">
              <article className="bus-detail-card">
                <div className="bus-detail-card-head">
                  <h2>{t("Contact details")}</h2>
                </div>
                <div className="bus-detail-kv-list">
                  <div className="bus-detail-kv">
                    <span>{t("Contact person")}</span>
                    <strong>{operator?.contactPerson || "Not provided"}</strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("Primary phone")}</span>
                    <strong>
                      {operator?.contactPhone ? (
                        <a href={`tel:${operator.contactPhone}`}>
                          {operator.contactPhone}
                        </a>
                      ) : (
                        "Not provided"
                      )}
                    </strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("Alternate phone")}</span>
                    <strong>
                      {operator?.alternatePhone ? (
                        <a href={`tel:${operator.alternatePhone}`}>
                          {operator.alternatePhone}
                        </a>
                      ) : (
                        "Not provided"
                      )}
                    </strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("Email")}</span>
                    <strong>
                      {operator?.email ? (
                        <a href={`mailto:${operator.email}`}>
                          {operator.email}
                        </a>
                      ) : (
                        "Not provided"
                      )}
                    </strong>
                  </div>
                </div>
              </article>

              <article className="bus-detail-card">
                <div className="bus-detail-card-head">
                  <h2>{t("Business & address")}</h2>
                </div>
                <div className="bus-detail-kv-list">
                  <div className="bus-detail-kv">
                    <span>{t("GSTIN")}</span>
                    <strong>{operator?.gstin || "Not provided"}</strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("PAN")}</span>
                    <strong>{operator?.pan || "Not provided"}</strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("Website")}</span>
                    <strong>
                      {operator?.website &&
                      /^https?:\/\//i.test(operator.website) ? (
                        <a
                          href={operator.website}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {operator.website}
                        </a>
                      ) : (
                        operator?.website || "Not provided"
                      )}
                    </strong>
                  </div>
                  <div className="bus-detail-kv">
                    <span>{t("Address")}</span>
                    <strong>{operator?.address || "Not provided"}</strong>
                  </div>
                  {operator?.notes && (
                    <div className="bus-detail-kv">
                      <span>{t("Internal notes")}</span>
                      <strong>{operator.notes}</strong>
                    </div>
                  )}
                </div>
              </article>
            </div>
          )}

          {activeTab === "stats" && (
            <div className="fleet-stats-tab">
              <div className="fleet-stats-cards-grid">
                <div className="fleet-stats-metric-card">
                  <span className="label">{t("Total buses")}</span>
                  <span className="value">{buses.length}</span>
                  <span className="sub">{activeBuses.length} active</span>
                </div>
                <div className="fleet-stats-metric-card">
                  <span className="label">{t("Drivers")}</span>
                  <span className="value">{drivers.length}</span>
                  <span className="sub">
                    {distinctBranches.length} branches
                  </span>
                </div>
                <div className="fleet-stats-metric-card">
                  <span className="label">{t("Fleet capacity")}</span>
                  <span className="value">{totalSeats}</span>
                  <span className="sub">{t("Total seats")}</span>
                </div>
                <div className="fleet-stats-metric-card">
                  <span className="label">{t("Tours operated")}</span>
                  <span className="value">{linkedTrips.length}</span>
                  <span className="sub">
                    {
                      linkedTrips.filter((trip) => trip.status === "SCHEDULED")
                        .length
                    }{" "}
                    upcoming
                  </span>
                </div>
              </div>

              <div className="operator-stats-panels">
                <div className="operator-stat-panel">
                  <h3>{t("Bus status")}</h3>
                  {["ACTIVE", "INACTIVE"].map((status) => {
                    const count = buses.filter(
                      (bus) => bus.status === status,
                    ).length;
                    return (
                      <div className="operator-stat-row" key={status}>
                        <span>{t(status)}</span>
                        <div className="operator-stat-track">
                          <span
                            style={{
                              width: `${buses.length ? (count / buses.length) * 100 : 0}%`,
                            }}
                          />
                        </div>
                        <strong>{count}</strong>
                      </div>
                    );
                  })}
                </div>
                <div className="operator-stat-panel">
                  <h3>{t("Fleet composition")}</h3>
                  {Array.from(new Set(buses.map((bus) => bus.busType))).map(
                    (type) => {
                      const count = buses.filter(
                        (bus) => bus.busType === type,
                      ).length;
                      return (
                        <div className="operator-stat-row" key={type}>
                          <span>{type.replaceAll("_", " ")}</span>
                          <div className="operator-stat-track">
                            <span
                              style={{
                                width: `${buses.length ? (count / buses.length) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <strong>{count}</strong>
                        </div>
                      );
                    },
                  )}
                  {!buses.length && <p>{t("No fleet data yet.")}</p>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "updates" && (
            <div className="fleet-table-card">
              {updatedRecords.length === 0 ? (
                <div className="fleet-empty">
                  <CalendarClock size={24} aria-hidden="true" />
                  <strong>{t("No recent updates")}</strong>
                  <p>
                    {isSelf
                      ? t(
                          "No update timestamps are available for your fleet yet.",
                        )
                      : t(
                          "No update timestamps are available for this operator's fleet yet.",
                        )}
                  </p>
                </div>
              ) : (
                <div className="fleet-table-scroll">
                  <table className="fleet-table">
                    <thead>
                      <tr>
                        <th>{t("Record")}</th>
                        <th>{t("Last updated")}</th>
                        <th aria-label={t("Actions")} />
                      </tr>
                    </thead>
                    <tbody>
                      {updatedRecords.map((row) => (
                        <tr key={`${row.kind}-${row.id}`}>
                          <td>
                            <span>
                              {row.kind}: <strong>{row.name}</strong>
                            </span>
                          </td>
                          <td>
                            {new Date(row.updatedAt!).toLocaleString(locale)}
                          </td>
                          <td>
                            <div className="icon-actions-group">
                              <Link
                                href={row.href}
                                className="icon-action-btn is-view"
                                title={t("View")}
                                aria-label={`${t("View")} ${row.name}`}
                              >
                                <Eye size={15} aria-hidden="true" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {quickView &&
            (() => {
              const bus =
                quickView.kind === "bus"
                  ? buses.find((row) => row.id === quickView.id)
                  : undefined;
              const driver =
                quickView.kind === "driver"
                  ? drivers.find((row) => row.id === quickView.id)
                  : undefined;
              if (!bus && !driver) return null;
              const title =
                bus?.busNumber ?? `${driver?.firstName} ${driver?.lastName}`;
              const viewHref = bus
                ? `/dashboard/buses/${bus.id}`
                : `/dashboard/drivers/${driver!.id}`;
              return (
                <div
                  className="operator-quickview-backdrop"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget)
                      setQuickView(null);
                  }}
                >
                  <section
                    className="operator-quickview"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="operator-quickview-title"
                  >
                    <button
                      type="button"
                      className="operator-quickview-close"
                      aria-label="Close"
                      onClick={() => setQuickView(null)}
                    >
                      <X size={18} />
                    </button>
                    <h2 id="operator-quickview-title">{title}</h2>
                    <div className="operator-quickview-fields">
                      {bus ? (
                        <>
                          <span>Registration</span>
                          <strong>{bus.registrationNumber || "—"}</strong>
                          <span>Type</span>
                          <strong>{bus.busType.replaceAll("_", " ")}</strong>
                          <span>Capacity</span>
                          <strong>{bus.totalSeats} seats</strong>
                          <span>Branch</span>
                          <strong>{bus.branch.name}</strong>
                          <span>Status</span>
                          <strong>{t(bus.status)}</strong>
                        </>
                      ) : (
                        <>
                          <span>Licence</span>
                          <strong>{driver!.licenseNumber || "—"}</strong>
                          <span>Phone</span>
                          <strong>{driver!.phone}</strong>
                          <span>Branch</span>
                          <strong>{driver!.branch.name}</strong>
                          <span>Linked tours</span>
                          <strong>
                            {
                              linkedTrips.filter(
                                (trip) => trip.driver?.id === driver!.id,
                              ).length
                            }
                          </strong>
                          <span>Status</span>
                          <strong>{t(driver!.status)}</strong>
                        </>
                      )}
                    </div>
                    <div className="operator-quickview-actions">
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setQuickView(null)}
                      >
                        Close
                      </button>
                      <Link
                        className="button button-primary"
                        href={viewHref}
                        prefetch={false}
                      >
                        View all <ArrowUpRight size={15} />
                      </Link>
                    </div>
                  </section>
                </div>
              );
            })()}
        </>
      )}
      {deactivateModalOpen && !isSelf && (
        <DeactivateRecordModal
          open={deactivateModalOpen}
          resource="operators"
          id={name}
          recordName={operatorName}
          onClose={() => setDeactivateModalOpen(false)}
          onConfirm={deactivateOperatorFleet}
        />
      )}
    </div>
  );
}
const VALID_BUS_TABS = ["info", "seat-layout", "journeys", "stats"] as const;
type BusTabKey = (typeof VALID_BUS_TABS)[number];
type SeatArrangement = "2+2" | "2+1" | "1+1" | "3+2";

function buildDeckRows(
  count: number,
  leftCols: number,
  rightCols: number,
  prefix: string,
  sleeper: boolean,
) {
  const perRow = leftCols + rightCols;
  const rowCount = Math.ceil(count / perRow);
  const rows: Array<{
    left: Array<{ code: string; sleeper: boolean }>;
    right: Array<{ code: string; sleeper: boolean }>;
  }> = [];
  let cursor = 1;
  for (let r = 0; r < rowCount; r += 1) {
    const left: Array<{ code: string; sleeper: boolean }> = [];
    const right: Array<{ code: string; sleeper: boolean }> = [];
    for (let c = 0; c < leftCols && cursor <= count; c += 1) {
      left.push({ code: `${prefix}${cursor}`, sleeper });
      cursor += 1;
    }
    for (let c = 0; c < rightCols && cursor <= count; c += 1) {
      right.push({ code: `${prefix}${cursor}`, sleeper });
      cursor += 1;
    }
    rows.push({ left, right });
  }
  return rows;
}

export function BusProfile({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  // Tab state synced with URL search params
  const tabParam = searchParams.get("tab") as BusTabKey | null;
  const initialTab: BusTabKey =
    tabParam && VALID_BUS_TABS.includes(tabParam) ? tabParam : "info";
  const [tab, setTab] = useState<BusTabKey>(initialTab);

  useEffect(() => {
    const currentParam = searchParams.get("tab") as BusTabKey | null;
    if (
      currentParam &&
      VALID_BUS_TABS.includes(currentParam) &&
      currentParam !== tab
    ) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setTab(currentParam);
      });
      return () => {
        active = false;
      };
    }
  }, [searchParams, tab]);

  function handleTabChange(nextTab: BusTabKey) {
    setTab(nextTab);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", nextTab);
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  const [bus, setBus] = useState<Bus | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);

  const [layoutBusType, setLayoutBusType] = useState<
    "SEATER" | "SLEEPER" | "SEATER_SLEEPER"
  >("SEATER");
  const [layoutPattern, setLayoutPattern] = useState<SeatArrangement>("2+2");
  const [layoutTotalSeats, setLayoutTotalSeats] = useState("40");
  const [layoutSaving, setLayoutSaving] = useState(false);
  const [layoutSaved, setLayoutSaved] = useState(false);
  const [journeySearch, setJourneySearch] = useState("");
  const [journeyStatus, setJourneyStatus] = useState("");

  const canEdit =
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:update");
  const canDelete =
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete");

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getBusById(id),
      getTrips({ busId: id, limit: "100" }),
    ]).then(([vehicle, journeys]) => {
      if (!active) return;
      if (vehicle.status === "fulfilled") {
        const loaded = vehicle.value;
        setBus(loaded);
        const normalizedType =
          loaded.busType === "SLEEPER"
            ? "SLEEPER"
            : loaded.busType === "SEATER_SLEEPER"
              ? "SEATER_SLEEPER"
              : "SEATER";
        setLayoutBusType(normalizedType);
        setLayoutPattern(
          normalizedType === "SLEEPER"
            ? "1+1"
            : normalizedType === "SEATER_SLEEPER"
              ? "2+1"
              : "2+2",
        );
        setLayoutTotalSeats(String(loaded.totalSeats || 40));
      } else
        setError(
          vehicle.reason instanceof Error
            ? vehicle.reason.message
            : "Unable to load bus",
        );

      if (journeys.status === "fulfilled") setTrips(journeys.value.data);
      else
        setError(
          journeys.reason instanceof Error
            ? journeys.reason.message
            : "Unable to load tours",
        );

      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [id]);

  async function handleUploadPhotos(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || !bus) return;
    const current = bus.photos ?? [];
    if (current.length + files.length > 12) {
      setError("You can add up to 12 bus photos.");
      return;
    }
    setUploadingPhotos(true);
    setError("");
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        uploaded.push(await uploadBusPhoto(file));
      }
      const nextPhotos = [...current, ...uploaded].map(busPhotoUrl);
      const updated = await updateBus(bus.id, { photos: nextPhotos });
      setBus((prev) =>
        prev ? { ...prev, photos: updated.photos ?? nextPhotos } : prev,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to upload photos",
      );
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function handleRemovePhoto(indexToRemove: number) {
    if (!bus) return;
    const nextPhotos = (bus.photos ?? [])
      .filter((_, idx) => idx !== indexToRemove)
      .map(busPhotoUrl);
    setSaving(true);
    setError("");
    try {
      const updated = await updateBus(bus.id, { photos: nextPhotos });
      setBus((prev) =>
        prev ? { ...prev, photos: updated.photos ?? nextPhotos } : prev,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove photo",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSeatLayout() {
    if (!bus) return;
    const parsedSeats = Number.parseInt(layoutTotalSeats, 10);
    if (!Number.isFinite(parsedSeats) || parsedSeats < 1 || parsedSeats > 100) {
      setError("Enter total seats between 1 and 100.");
      return;
    }
    setLayoutSaving(true);
    setLayoutSaved(false);
    setError("");
    try {
      const updated = await updateBus(bus.id, {
        busType: layoutBusType,
        totalSeats: parsedSeats,
      });
      setBus((prev) =>
        prev
          ? {
              ...prev,
              busType: updated.busType ?? layoutBusType,
              totalSeats: updated.totalSeats ?? parsedSeats,
            }
          : prev,
      );
      setLayoutSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save seat layout",
      );
    } finally {
      setLayoutSaving(false);
    }
  }

  async function handleDeactivateBus() {
    setSaving(true);
    try {
      await deactivateBusById(id);
      setBus((prev) => (prev ? { ...prev, status: "INACTIVE" } : null));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to deactivate bus",
      );
      throw cause;
    } finally {
      setSaving(false);
    }
  }

  // Pre-calculated stats
  const completedTrips = trips.filter((t) => t.status === "COMPLETED");
  const scheduledTrips = trips.filter((t) =>
    ["SCHEDULED", "BOARDING", "IN_TRANSIT"].includes(t.status),
  );
  const cancelledTrips = trips.filter((t) => t.status === "CANCELLED");
  const distinctRoutes = Array.from(
    new Set(trips.map((t) => `${t.route.source} ➔ ${t.route.destination}`)),
  );

  return (
    <section className="bus-detail-page" aria-labelledby="bus-detail-title">
      <header className="bus-detail-header">
        <div className="bus-detail-title-wrap">
          <Link
            href="/dashboard/buses"
            className="bus-detail-back"
            aria-label="Back to buses"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div className="bus-detail-title-copy">
            <div className="bus-detail-title-row">
              <h1 id="bus-detail-title">{bus?.busNumber ?? "Bus details"}</h1>
              {bus && (
                <span
                  className={`bus-detail-status ${
                    bus.status === "ACTIVE" ? "is-active" : "is-inactive"
                  }`}
                >
                  {t(bus.status)}
                </span>
              )}
            </div>
            <p>
              {bus
                ? [bus.registrationNumber, bus.branch.name]
                    .filter(Boolean)
                    .join(" · ")
                : "Vehicle information, facilities, seat layout and related journeys."}
            </p>
          </div>
        </div>

        {bus && (
          <div className="bus-detail-actions">
            {canEdit && (
              <Link
                href={`/dashboard/buses/${id}/edit`}
                className="bus-detail-edit-btn"
              >
                <Pencil size={14} aria-hidden="true" />
                <span>{t("Edit")}</span>
              </Link>
            )}
            {canDelete && bus.status === "ACTIVE" && (
              <button
                type="button"
                className="bus-detail-secondary-btn"
                disabled={saving}
                onClick={() => setDeactivateModalOpen(true)}
              >
                <Ban size={14} aria-hidden="true" />
                <span>{t("Deactivate")}</span>
              </button>
            )}
            {canDelete && (
              <DeleteRecordButton
                resource="buses"
                id={id}
                returnHref="/dashboard/buses"
              />
            )}
          </div>
        )}
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        bus && (
          <>
            <div className="bus-detail-stats">
              <div className="bus-detail-stat-card">
                <span>Registration number</span>
                <strong>{bus.registrationNumber || "—"}</strong>
              </div>
              <div className="bus-detail-stat-card">
                <span>Bus type</span>
                <strong>{t(bus.busType.replaceAll("_", " "))}</strong>
              </div>
              <div className="bus-detail-stat-card">
                <span>Total seats</span>
                <strong>{bus.totalSeats}</strong>
              </div>
              <div className="bus-detail-stat-card">
                <span>Branch</span>
                <strong>{bus.branch.name}</strong>
              </div>
            </div>
            {/* Tabs Navigation */}
            <nav className="fleet-tabs" aria-label="Bus profile sections">
              <button
                type="button"
                className={tab === "info" ? "active" : ""}
                onClick={() => handleTabChange("info")}
                aria-current={tab === "info" ? "page" : undefined}
              >
                <Info size={15} />
                {t("Info")}
              </button>

              <button
                type="button"
                className={tab === "seat-layout" ? "active" : ""}
                onClick={() => handleTabChange("seat-layout")}
                aria-current={tab === "seat-layout" ? "page" : undefined}
              >
                <Armchair size={15} />
                {t("Seat Layout")}
                <span>{bus.totalSeats}</span>
              </button>

              <button
                type="button"
                className={tab === "journeys" ? "active" : ""}
                onClick={() => handleTabChange("journeys")}
                aria-current={tab === "journeys" ? "page" : undefined}
              >
                <RouteIcon size={15} />
                {t("Journey")}
                <span>{trips.length}</span>
              </button>

              <button
                type="button"
                className={tab === "stats" ? "active" : ""}
                onClick={() => handleTabChange("stats")}
                aria-current={tab === "stats" ? "page" : undefined}
              >
                <BarChart3 size={15} />
                {t("Stats")}
              </button>
            </nav>

            {/* TAB 1: INFO */}
            {tab === "info" && (
              <div className="bus-detail-grid">
                <article className="bus-detail-card">
                  <div className="bus-detail-card-head">
                    <h2>{t("Vehicle details")}</h2>
                  </div>
                  <div className="bus-detail-kv-list">
                    <div className="bus-detail-kv">
                      <span>{t("Registration plate")}</span>
                      <strong>{bus.registrationNumber || "—"}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Bus type")}</span>
                      <strong>{t(bus.busType.replaceAll("_", " "))}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Total seats")}</span>
                      <strong>{bus.totalSeats} seats</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Climate")}</span>
                      <strong>
                        {bus.climate === "AC"
                          ? "Air Conditioned (AC)"
                          : "Non-AC"}
                      </strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Make")}</span>
                      <strong>{bus.make || "—"}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Model")}</span>
                      <strong>{bus.model || "—"}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Manufacturing year")}</span>
                      <strong>{bus.year || "—"}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Exterior color")}</span>
                      <strong>{bus.color || "—"}</strong>
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Operator")}</span>
                      {bus.operatorId ? (
                        <Link href={`/dashboard/operators/${bus.operatorId}`}>
                          {bus.operator?.name ?? bus.operatorName}
                        </Link>
                      ) : (
                        <Link href="/dashboard/operators/self">
                          Self (our fleet)
                        </Link>
                      )}
                    </div>
                    <div className="bus-detail-kv">
                      <span>{t("Operating branch")}</span>
                      <strong>{bus.branch.name}</strong>
                    </div>
                  </div>
                  {bus.description && (
                    <p className="bus-detail-desc">{bus.description}</p>
                  )}
                </article>

                <article className="bus-detail-card">
                  <div className="bus-detail-card-head">
                    <h2>{t("Facilities & amenities")}</h2>
                  </div>
                  {bus.amenities?.length ? (
                    <div className="bus-detail-amenities">
                      {bus.amenities.map((item) => (
                        <span key={item} className="bus-detail-amenity-pill">
                          {t(item)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="bus-detail-empty">
                      {t("No facilities or amenities added yet.")}
                    </p>
                  )}
                </article>

                <article className="bus-detail-card bus-detail-card-full">
                  <div className="bus-detail-card-head">
                    <h2>
                      {t("Bus photos")} ({bus.photos?.length || 0})
                    </h2>
                    {canEdit && (bus.photos?.length ?? 0) < 12 && (
                      <label className="bus-photo-upload-btn">
                        <Plus size={14} aria-hidden="true" />
                        <span>
                          {uploadingPhotos
                            ? t("Uploading...")
                            : t("Add photos")}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          disabled={uploadingPhotos}
                          onChange={handleUploadPhotos}
                        />
                      </label>
                    )}
                  </div>

                  {bus.photos?.length ? (
                    <div className="fleet-gallery-grid">
                      {bus.photos.map((src, index) => (
                        <div
                          key={`${src}-${index}`}
                          className="fleet-gallery-card"
                          onClick={() => setSelectedPhoto(busPhotoUrl(src))}
                          role="button"
                          tabIndex={0}
                          aria-label={`View photo ${index + 1}`}
                        >
                          {canEdit && (
                            <button
                              type="button"
                              className="bus-photo-remove-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRemovePhoto(index);
                              }}
                              aria-label={`Remove photo ${index + 1}`}
                            >
                              <X size={14} />
                            </button>
                          )}
                          <Image
                            src={busPhotoUrl(src)}
                            alt={`${bus.busNumber} · Photo ${index + 1}`}
                            width={480}
                            height={300}
                            unoptimized
                          />
                          <span className="fleet-gallery-badge">
                            Photo {index + 1} of {bus.photos!.length}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="bus-detail-empty">
                      {t("No vehicle photos uploaded yet.")}
                    </p>
                  )}

                  {selectedPhoto && (
                    <div
                      className="operator-quickview-backdrop"
                      onClick={() => setSelectedPhoto(null)}
                      role="dialog"
                      aria-modal="true"
                    >
                      <div
                        style={{
                          position: "relative",
                          maxWidth: "90vw",
                          maxHeight: "90vh",
                          background: "#0f172a",
                          borderRadius: "16px",
                          overflow: "hidden",
                          padding: "8px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          style={{
                            position: "absolute",
                            top: "16px",
                            right: "16px",
                            background: "rgba(0,0,0,0.6)",
                            color: "white",
                            border: "none",
                            borderRadius: "50%",
                            width: "36px",
                            height: "36px",
                            cursor: "pointer",
                            display: "grid",
                            placeItems: "center",
                            zIndex: 10,
                          }}
                          onClick={() => setSelectedPhoto(null)}
                          aria-label="Close photo"
                        >
                          <X size={20} />
                        </button>
                        <img
                          src={selectedPhoto}
                          alt="Enlarged bus photo"
                          style={{
                            maxWidth: "85vw",
                            maxHeight: "85vh",
                            objectFit: "contain",
                            borderRadius: "10px",
                          }}
                        />
                      </div>
                    </div>
                  )}
                </article>
              </div>
            )}

            {/* TAB 2: SEAT LAYOUT */}
            {tab === "seat-layout" &&
              (() => {
                const totalCount = Math.min(
                  100,
                  Math.max(
                    1,
                    Number.parseInt(layoutTotalSeats, 10) ||
                      bus.totalSeats ||
                      1,
                  ),
                );
                const [leftStr, rightStr] = layoutPattern.split("+");
                const leftCols = Number(leftStr) || 2;
                const rightCols = Number(rightStr) || 2;
                const isMixed = layoutBusType === "SEATER_SLEEPER";
                const isSleeper = layoutBusType === "SLEEPER";
                const lowerCount =
                  isMixed || isSleeper ? Math.ceil(totalCount / 2) : totalCount;
                const upperCount =
                  isMixed || isSleeper ? totalCount - lowerCount : 0;
                const lowerRows = buildDeckRows(
                  lowerCount,
                  leftCols,
                  rightCols,
                  isSleeper ? "L" : "S",
                  isSleeper,
                );
                const upperRows = upperCount
                  ? buildDeckRows(upperCount, leftCols, rightCols, "U", true)
                  : [];

                return (
                  <div className="fleet-seat-layout-tab">
                    <article className="bus-detail-card">
                      <div className="bus-detail-card-head">
                        <h2>{t("Seat configuration & layout")}</h2>
                        {canEdit && (
                          <button
                            type="button"
                            className="bus-layout-save-btn"
                            disabled={layoutSaving}
                            onClick={handleSaveSeatLayout}
                          >
                            {layoutSaved ? (
                              <>
                                <Check size={14} /> {t("Saved")}
                              </>
                            ) : layoutSaving ? (
                              t("Saving...")
                            ) : (
                              t("Save layout")
                            )}
                          </button>
                        )}
                      </div>

                      <div className="bus-layout-controls">
                        <div className="bus-layout-control-group">
                          <span className="bus-layout-control-label">
                            {t("Bus type")}
                          </span>
                          <div className="bus-layout-pills">
                            <button
                              type="button"
                              className={`bus-layout-pill ${layoutBusType === "SEATER" ? "is-active" : ""}`}
                              disabled={!canEdit}
                              onClick={() => {
                                setLayoutBusType("SEATER");
                                setLayoutSaved(false);
                              }}
                            >
                              <Armchair size={14} /> {t("Seater")}
                            </button>
                            <button
                              type="button"
                              className={`bus-layout-pill ${layoutBusType === "SLEEPER" ? "is-active" : ""}`}
                              disabled={!canEdit}
                              onClick={() => {
                                setLayoutBusType("SLEEPER");
                                setLayoutSaved(false);
                              }}
                            >
                              <BedDouble size={14} /> {t("Sleeper")}
                            </button>
                            <button
                              type="button"
                              className={`bus-layout-pill ${layoutBusType === "SEATER_SLEEPER" ? "is-active" : ""}`}
                              disabled={!canEdit}
                              onClick={() => {
                                setLayoutBusType("SEATER_SLEEPER");
                                setLayoutSaved(false);
                              }}
                            >
                              <Layers size={14} /> {t("Seater + Sleeper")}
                            </button>
                          </div>
                        </div>

                        <div className="bus-layout-control-group">
                          <span className="bus-layout-control-label">
                            {t("Row arrangement")}
                          </span>
                          <div className="bus-layout-pills">
                            {(["2+2", "2+1", "1+1", "3+2"] as const).map(
                              (pattern) => (
                                <button
                                  key={pattern}
                                  type="button"
                                  className={`bus-layout-pill ${layoutPattern === pattern ? "is-active" : ""}`}
                                  disabled={!canEdit}
                                  onClick={() => setLayoutPattern(pattern)}
                                >
                                  {pattern}
                                </button>
                              ),
                            )}
                          </div>
                        </div>

                        <label className="bus-layout-control-group">
                          <span className="bus-layout-control-label">
                            {t("Total seats / berths")}
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            disabled={!canEdit}
                            className="bus-layout-seats-input"
                            value={layoutTotalSeats}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const num = Number.parseInt(raw, 10);
                              setLayoutTotalSeats(
                                raw !== "" && Number.isFinite(num) && num > 100
                                  ? "100"
                                  : raw,
                              );
                              setLayoutSaved(false);
                            }}
                          />
                        </label>
                      </div>

                      <div className="bus-seatmap-decks">
                        <div className="bus-seatmap-deck">
                          <div className="bus-seatmap-deck-head">
                            <strong>
                              {isSleeper || isMixed
                                ? t("Lower deck")
                                : t("Main deck")}
                            </strong>
                            <span>
                              {lowerCount}{" "}
                              {isSleeper ? t("berths") : t("seats")} ·{" "}
                              {t("Front / Driver")}
                            </span>
                          </div>
                          <div className="bus-seatmap-rows">
                            {lowerRows.map((row, rowIndex) => (
                              <div
                                key={`lower-${rowIndex}`}
                                className="bus-seatmap-row"
                              >
                                <div className="bus-seatmap-side">
                                  {row.left.map((seat) => (
                                    <span
                                      key={seat.code}
                                      className={`bus-seatmap-tile ${seat.sleeper ? "is-sleeper" : ""}`}
                                    >
                                      {seat.sleeper ? (
                                        <BedDouble size={13} />
                                      ) : (
                                        <Armchair size={13} />
                                      )}
                                      <span>{seat.code}</span>
                                    </span>
                                  ))}
                                </div>
                                <span className="bus-seatmap-aisle" />
                                <div className="bus-seatmap-side">
                                  {row.right.map((seat) => (
                                    <span
                                      key={seat.code}
                                      className={`bus-seatmap-tile ${seat.sleeper ? "is-sleeper" : ""}`}
                                    >
                                      {seat.sleeper ? (
                                        <BedDouble size={13} />
                                      ) : (
                                        <Armchair size={13} />
                                      )}
                                      <span>{seat.code}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {upperRows.length > 0 && (
                          <div className="bus-seatmap-deck">
                            <div className="bus-seatmap-deck-head">
                              <strong>{t("Upper deck")}</strong>
                              <span>
                                {upperCount} {t("berths")}
                              </span>
                            </div>
                            <div className="bus-seatmap-rows">
                              {upperRows.map((row, rowIndex) => (
                                <div
                                  key={`upper-${rowIndex}`}
                                  className="bus-seatmap-row"
                                >
                                  <div className="bus-seatmap-side">
                                    {row.left.map((seat) => (
                                      <span
                                        key={seat.code}
                                        className="bus-seatmap-tile is-sleeper"
                                      >
                                        <BedDouble size={13} />
                                        <span>{seat.code}</span>
                                      </span>
                                    ))}
                                  </div>
                                  <span className="bus-seatmap-aisle" />
                                  <div className="bus-seatmap-side">
                                    {row.right.map((seat) => (
                                      <span
                                        key={seat.code}
                                        className="bus-seatmap-tile is-sleeper"
                                      >
                                        <BedDouble size={13} />
                                        <span>{seat.code}</span>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="bus-seatmap-legend">
                        <span className="bus-seatmap-legend-item">
                          <Armchair size={14} /> {t("Seater")}
                        </span>
                        <span className="bus-seatmap-legend-item">
                          <BedDouble size={14} /> {t("Sleeper berth")}
                        </span>
                        <span className="bus-seatmap-legend-item">
                          {t("Total")}: {totalCount}
                        </span>
                      </div>
                    </article>
                  </div>
                );
              })()}

            {/* TAB 4: JOURNEYS */}
            {tab === "journeys" &&
              (() => {
                const q = journeySearch.trim().toLowerCase();
                const filteredJourneys = trips.filter((row) => {
                  if (journeyStatus && row.status !== journeyStatus)
                    return false;
                  if (!q) return true;
                  const haystack =
                    `${row.tripCode} ${row.route.source} ${row.route.destination} ${row.route.name ?? ""} ${row.status}`.toLowerCase();
                  return haystack.includes(q);
                });
                return (
                  <article className="bus-detail-card">
                    <div className="bus-detail-card-head">
                      <h2>{t("Vehicle journeys & tours")}</h2>
                      <span className="bus-detail-amenity-pill">
                        {filteredJourneys.length}{" "}
                        {filteredJourneys.length === 1 ? t("tour") : t("tours")}
                      </span>
                    </div>

                    <div className="bus-journeys-toolbar">
                      <div className="bus-journeys-search">
                        <Search size={15} aria-hidden="true" />
                        <input
                          type="search"
                          placeholder={t(
                            "Search tour code, route, origin or destination...",
                          )}
                          value={journeySearch}
                          onChange={(e) => setJourneySearch(e.target.value)}
                        />
                      </div>
                      <CustomSelect
                        aria-label={t("Status")}
                        className="bus-journeys-filter"
                        value={journeyStatus}
                        onChange={(e) => setJourneyStatus(e.target.value)}
                      >
                        <option value="">{t("All statuses")}</option>
                        <option value="SCHEDULED">{t("Scheduled")}</option>
                        <option value="BOARDING">{t("Boarding")}</option>
                        <option value="IN_TRANSIT">{t("In Transit")}</option>
                        <option value="COMPLETED">{t("Completed")}</option>
                        <option value="CANCELLED">{t("Cancelled")}</option>
                      </CustomSelect>
                    </div>

                    {filteredJourneys.length === 0 ? (
                      <p className="bus-detail-empty">
                        {t(
                          "No journeys found matching your search or filters.",
                        )}
                      </p>
                    ) : (
                      <div className="bus-journeys-grid">
                        {filteredJourneys.map((row) => (
                          <div key={row.id} className="bus-journey-card">
                            <div className="bus-journey-card-top">
                              <span className="bus-journey-code">
                                {row.tripCode}
                              </span>
                              <Badge>{t(row.status)}</Badge>
                            </div>

                            <div className="bus-journey-route">
                              <strong>
                                {row.route.source} → {row.route.destination}
                              </strong>
                              {row.route.name && <span>{row.route.name}</span>}
                            </div>

                            <div className="bus-journey-meta">
                              <span className="bus-journey-date">
                                <CalendarClock size={14} aria-hidden="true" />
                                {new Date(row.travelDate).toLocaleDateString(
                                  locale,
                                )}
                                {row.departureTime
                                  ? ` · ${new Date(
                                      row.departureTime,
                                    ).toLocaleTimeString(locale, {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    })}`
                                  : ""}
                              </span>
                              <strong className="bus-journey-fare">
                                ₹{Number(row.fare || 0).toLocaleString(locale)}
                              </strong>
                            </div>

                            <div className="bus-journey-actions">
                              <ViewRecordLink
                                href={`/dashboard/tours/${encodeURIComponent(row.id)}`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })()}

            {/* TAB 5: STATS */}
            {tab === "stats" && (
              <div className="fleet-stats-tab">
                <div className="fleet-stats-cards-grid">
                  <div className="fleet-stats-metric-card">
                    <span className="label">Total Journeys</span>
                    <span className="value">{trips.length}</span>
                    <span className="sub">All-time assigned trips</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Completed Trips</span>
                    <span className="value" style={{ color: "#16a34a" }}>
                      {completedTrips.length}
                    </span>
                    <span className="sub">Successfully executed</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Active / Scheduled</span>
                    <span className="value" style={{ color: "#2563eb" }}>
                      {scheduledTrips.length}
                    </span>
                    <span className="sub">Upcoming service runs</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Cancelled Trips</span>
                    <span
                      className="value"
                      style={{
                        color:
                          cancelledTrips.length > 0 ? "#dc2626" : "var(--ink)",
                      }}
                    >
                      {cancelledTrips.length}
                    </span>
                    <span className="sub">Service cancellations</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Passenger Capacity</span>
                    <span className="value">{bus.totalSeats}</span>
                    <span className="sub">Seats per journey</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Potential Seats Scheduled</span>
                    <span className="value">
                      {(bus.totalSeats * trips.length).toLocaleString(locale)}
                    </span>
                    <span className="sub">Total passenger-seats offered</span>
                  </div>
                </div>

                <RecordSection
                  title="Routes served"
                  description="Distinct routes and service sectors operated by this bus."
                >
                  {distinctRoutes.length > 0 ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fill, minmax(260px, 1fr))",
                        gap: "12px",
                        marginTop: "10px",
                      }}
                    >
                      {distinctRoutes.map((routeStr) => {
                        const count = trips.filter(
                          (t) =>
                            `${t.route.source} ➔ ${t.route.destination}` ===
                            routeStr,
                        ).length;
                        return (
                          <div
                            key={routeStr}
                            style={{
                              padding: "14px",
                              border: "1px solid var(--line)",
                              borderRadius: "10px",
                              background: "var(--surface)",
                              color: "var(--ink)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div>
                              <strong>{routeStr}</strong>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "var(--muted)",
                                  marginTop: "2px",
                                }}
                              >
                                {count} {count === 1 ? "journey" : "journeys"}{" "}
                                scheduled
                              </div>
                            </div>
                            <Badge>{count}</Badge>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="record-help">
                      No routes recorded yet for this vehicle.
                    </p>
                  )}
                </RecordSection>

                <RecordSection
                  title="Vehicle specifications & operational status"
                  description="Hardware and fleet configuration profile."
                >
                  <RecordFields
                    fields={[
                      {
                        label: "Make & Model",
                        value:
                          [bus.make, bus.model].filter(Boolean).join(" ") ||
                          "—",
                      },
                      { label: "Manufacturing year", value: bus.year || "—" },
                      { label: "Exterior color", value: bus.color || "—" },
                      {
                        label: "Climate comfort",
                        value:
                          bus.climate === "AC"
                            ? "Air Conditioned (AC)"
                            : "Non-AC",
                      },
                      { label: "Operating branch", value: bus.branch.name },
                      {
                        label: "Operator attribution",
                        value: bus.operatorId
                          ? (bus.operator?.name ?? bus.operatorName)
                          : "Self (our fleet)",
                      },
                      { label: "Current status", value: bus.status },
                    ]}
                  />
                </RecordSection>
              </div>
            )}
          </>
        )
      )}

      {deactivateModalOpen && bus && (
        <DeactivateRecordModal
          open={deactivateModalOpen}
          resource="buses"
          id={id}
          recordName={bus.busNumber}
          onClose={() => setDeactivateModalOpen(false)}
          onConfirm={handleDeactivateBus}
        />
      )}
    </section>
  );
}
