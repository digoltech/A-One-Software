"use client";

import { useEffect, useState } from "react";
import { UnifiedDeleteModal } from "../../ui/UnifiedDeleteModal";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BusFront, Pencil, Trash2 } from "lucide-react";
import {
  deleteTransportRecord,
  getDeletionPreview,
  getDriver,
  getTrips,
  type Driver,
  type Trip,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { formatLocalizedDate } from "../../i18n/dictionaries";
import { useLocale, useTranslations } from "../../i18n/LocaleProvider";
import { driverFullName, formatFleetPhone } from "./fleet-formatters";
import { RecordSkeleton } from "../../ui/Skeleton";
import "../../styles/fleet-hub.css";

export function DriverProfileView({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { user } = useAuth();

  const [driver, setDriver] = useState<(Driver & { agencyId: string }) | null>(
    null,
  );
  const [todaysTrip, setTodaysTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("driver:create"));
  const canDelete =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    Boolean(user?.permissions.includes("driver:delete"));

  useEffect(() => {
    let active = true;
    void Promise.all([
      getDriver(id),
      getTrips({ driverId: id, limit: "5" }).catch(() => ({
        data: [] as Trip[],
      })),
    ])
      .then(([driverRes, tripRes]) => {
        if (!active) return;
        setDriver(driverRes);
        const upcoming =
          tripRes.data.find((trip) => trip.status !== "CANCELLED") ??
          tripRes.data[0] ??
          null;
        setTodaysTrip(upcoming);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load driver.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function confirmRemoveDriver() {
    if (!driver || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const preview = await getDeletionPreview("drivers", driver.id);
      await deleteTransportRecord("drivers", driver.id, preview.version);
      router.push("/dashboard/drivers");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to remove driver.",
      );
      setDeleting(false);
      setConfirmOpen(false);
    }
  }

  const fullName = driver ? driverFullName(driver) : t("Driver");
  const isActive = driver?.status === "ACTIVE";
  const expiryLabel = driver?.licenseExpiryDate
    ? formatLocalizedDate(locale, driver.licenseExpiryDate, {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";

  const tripDisplayName =
    todaysTrip?.route?.name ?? todaysTrip?.tripCode ?? "—";

  return (
    <div className="fleet-shell">
      <header className="fleet-header-row">
        <div className="fleet-title-wrap">
          <Link
            href="/dashboard/drivers"
            className="fleet-back-circle"
            aria-label={t("Back to list")}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="fleet-title-group">
            <h1>{fullName || "—"}</h1>
            <p className="fleet-subtitle">{t("Driver")}</p>
          </div>
        </div>

        {driver && (
          <span
            className={`fleet-status-pill ${isActive ? "is-active" : "is-warn"}`}
          >
            {isActive ? t("Active") : t("On leave")}
          </span>
        )}
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        driver && (
          <div className="fleet-detail-grid">
            <div className="fleet-detail-card">
              <div className="fleet-detail-meta">
                <div className="fleet-detail-item">
                  <span className="fleet-detail-label">{t("Phone")}</span>
                  <span className="fleet-detail-value">
                    {formatFleetPhone(driver.phone)}
                  </span>
                </div>

                <div className="fleet-detail-item">
                  <span className="fleet-detail-label">{t("Bus")}</span>
                  {driver.assignedBus ? (
                    <Link
                      href={`/dashboard/buses/${encodeURIComponent(driver.assignedBus.id)}`}
                      className="fleet-detail-value"
                    >
                      {driver.assignedBus.busNumber}
                    </Link>
                  ) : (
                    <span className="fleet-detail-value">—</span>
                  )}
                </div>

                <div className="fleet-detail-item">
                  <span className="fleet-detail-label">
                    {t("License number")}
                  </span>
                  <span className="fleet-detail-value">
                    {driver.licenseNumber || "—"}
                  </span>
                </div>

                <div className="fleet-detail-item">
                  <span className="fleet-detail-label">
                    {t("License expiry")}
                  </span>
                  <span className="fleet-detail-value">{expiryLabel}</span>
                </div>

                <div className="fleet-detail-item is-full">
                  <span className="fleet-detail-label">
                    {t("Today's tour package")}
                  </span>
                  {todaysTrip ? (
                    <Link
                      href={`/dashboard/tours/${encodeURIComponent(todaysTrip.id)}`}
                      className="fleet-detail-value"
                    >
                      {tripDisplayName}
                    </Link>
                  ) : (
                    <span className="fleet-detail-value">—</span>
                  )}
                </div>
              </div>
            </div>

            <aside className="fleet-next-card">
              <h2>{t("What's next?")}</h2>

              {canManage && (
                <Link
                  href={`/dashboard/drivers/${encodeURIComponent(driver.id)}/edit`}
                  className="fleet-next-btn"
                >
                  <Pencil size={15} aria-hidden="true" />
                  <span>{t("Edit details")}</span>
                </Link>
              )}

              <Link
                href="/dashboard/tours"
                className="fleet-next-btn is-soft-pink"
              >
                <BusFront size={16} aria-hidden="true" />
                <span>{t("Assign to tour package")}</span>
              </Link>

              {canDelete && (
                <button
                  type="button"
                  className="fleet-next-btn is-danger-outline"
                  disabled={deleting}
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>{t("Remove driver")}</span>
                </button>
              )}
            </aside>
          </div>
        )
      )}

      <UnifiedDeleteModal
        open={confirmOpen && Boolean(driver)}
        title="Delete driver?"
        name={fullName || driver?.licenseNumber}
        kind="driver"
        message="Tours and bookings stay intact. Unused drivers are removed safely."
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={() => void confirmRemoveDriver()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
