"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bus as BusIcon,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Route as RouteIcon,
  Users,
} from "lucide-react";
import {
  getAgents,
  getBranch,
  getBuses,
  getTrips,
  type Branch,
  type Bus,
  type Trip,
} from "../../../../../src/features/auth/services/api-client";
import { useAuth } from "../../../../../src/features/auth/components/AuthProvider";
import { Translate } from "../../../../../src/i18n/Translate";
import { RecordSkeleton } from "../../../../../src/ui/Skeleton";
import "../../../../../src/styles/branches-hub.css";

type BranchMember = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: string | null;
  role?: { name?: string | null; code?: string | null } | string | null;
};

type BranchProfile = Branch & {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  status: string;
  agency?: { id?: string; name: string } | null;
  _count?: { users: number };
};

export default function BranchProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [branch, setBranch] = useState<BranchProfile | null>(null);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [members, setMembers] = useState<BranchMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getBranch(id),
      getBuses({ branchId: id, limit: "100" }),
      getTrips({ branchId: id, limit: "5" }),
    ]).then(([branchResult, busResult, tripResult]) => {
      if (!active) return;
      if (branchResult.status === "fulfilled") {
        setBranch(branchResult.value);
        const agencyId = branchResult.value.agencyId || "default";
        void getAgents(agencyId, "", "", id)
          .then((list) => {
            if (!active) return;
            setMembers(Array.isArray(list) ? (list as BranchMember[]) : []);
          })
          .catch(() => {
            // Keep count fallback when team listing is unavailable
          });
      } else {
        setError(
          branchResult.reason instanceof Error
            ? branchResult.reason.message
            : "Unable to load branch",
        );
      }
      if (busResult.status === "fulfilled") setBuses(busResult.value.data);
      if (tripResult.status === "fulfilled") setTrips(tripResult.value.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const canEdit =
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("branch:update");

  const fullAddress = branch
    ? [branch.address, branch.city, branch.state, branch.country]
        .filter(Boolean)
        .join(", ")
    : "";

  return (
    <section
      className="branch-detail-page"
      aria-labelledby="branch-detail-title"
    >
      <header className="branch-detail-header">
        <div className="branch-detail-title-wrap">
          <Link
            href="/dashboard/branches"
            className="branches-back-circle"
            aria-label="Back to branches"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div className="branch-detail-title-copy">
            <div className="branch-detail-title-row">
              <h1 id="branch-detail-title">
                {branch?.name ?? (loading ? "Branch" : "Branch profile")}
              </h1>
              {branch && (
                <span
                  className={`branches-status-pill ${
                    branch.status === "ACTIVE" ? "is-active" : "is-inactive"
                  }`}
                >
                  {branch.status}
                </span>
              )}
            </div>
            <p>
              {branch
                ? [branch.agency?.name, branch.code]
                    .filter(Boolean)
                    .join(" · ") || "Branch"
                : "Branch details and assigned resources"}
            </p>
          </div>
        </div>

        {canEdit && (
          <Link
            href={`/dashboard/branches/${id}/edit`}
            className="branch-detail-edit-btn"
          >
            <Pencil size={14} aria-hidden="true" />
            <span>
              <Translate text="Edit" />
            </span>
          </Link>
        )}
      </header>

      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}

      {loading && !branch && <RecordSkeleton />}

      {branch && (
        <>
          <div className="branch-detail-stats">
            <Link
              href={`/dashboard/team?agencyId=${branch.agencyId}&branchId=${id}`}
              className="branch-detail-stat-card is-link"
            >
              <span>Team members</span>
              <strong>{branch._count?.users ?? 0}</strong>
            </Link>
            <Link
              href={`/dashboard/buses?branchId=${encodeURIComponent(id)}`}
              className="branch-detail-stat-card is-link"
            >
              <span>Buses</span>
              <strong>{buses.length}</strong>
            </Link>
            <div className="branch-detail-stat-card">
              <span>Status</span>
              <strong>{branch.status}</strong>
            </div>
            <div className="branch-detail-stat-card">
              <span>City</span>
              <strong>{branch.city || "—"}</strong>
            </div>
          </div>

          <div className="branch-detail-grid">
            <article className="branch-detail-card">
              <div className="branch-detail-card-head">
                <h2>Contact &amp; location</h2>
              </div>
              <div className="branch-detail-kv-list">
                <div className="branch-detail-kv">
                  <span>
                    <Mail size={14} aria-hidden="true" /> Email
                  </span>
                  <strong>{branch.email || "No email added"}</strong>
                </div>
                <div className="branch-detail-kv">
                  <span>
                    <Phone size={14} aria-hidden="true" /> Phone
                  </span>
                  <strong>{branch.phone || "No phone added"}</strong>
                </div>
                <div className="branch-detail-kv">
                  <span>
                    <MapPin size={14} aria-hidden="true" /> Address
                  </span>
                  <strong>{fullAddress || "No address added"}</strong>
                </div>
              </div>
            </article>

            <article className="branch-detail-card">
              <div className="branch-detail-card-head">
                <h2>
                  Branch team ({members.length || branch._count?.users || 0})
                </h2>
                <Link
                  href={`/dashboard/team?agencyId=${branch.agencyId}&branchId=${id}`}
                  className="branch-detail-link"
                >
                  View all <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {members.length > 0 ? (
                <div className="branch-detail-items">
                  {members.map((member) => {
                    const name =
                      `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim() ||
                      member.email ||
                      "Team member";
                    const roleLabel =
                      typeof member.role === "string"
                        ? member.role
                        : member.role?.name || member.role?.code || "";
                    const meta = [roleLabel, member.email, member.phone]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <Link
                        key={member.id}
                        href={`/dashboard/team/${encodeURIComponent(member.id)}`}
                        className="branch-detail-item"
                      >
                        <span className="branch-detail-item-icon">
                          <Users size={16} aria-hidden="true" />
                        </span>
                        <span className="branch-detail-item-copy">
                          <strong>{name}</strong>
                          <small>{meta || "Branch staff"}</small>
                        </span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <>
                  <p className="branch-detail-card-sub">
                    View staff members and roles assigned to this branch.
                  </p>
                  <Link
                    href={`/dashboard/team?agencyId=${branch.agencyId}&branchId=${id}`}
                    className="branch-detail-item"
                  >
                    <span className="branch-detail-item-icon">
                      <Users size={16} aria-hidden="true" />
                    </span>
                    <span className="branch-detail-item-copy">
                      <strong>{branch._count?.users ?? 0} team members</strong>
                      <small>Manage branch staff &amp; permissions</small>
                    </span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </>
              )}
            </article>

            <article className="branch-detail-card">
              <div className="branch-detail-card-head">
                <h2>Assigned buses ({buses.length})</h2>
                <Link
                  href={`/dashboard/buses?branchId=${encodeURIComponent(id)}`}
                  className="branch-detail-link"
                >
                  All buses <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {buses.length ? (
                <div className="branch-detail-items">
                  {buses.map((bus) => (
                    <Link
                      key={bus.id}
                      href={`/dashboard/buses/${bus.id}`}
                      className="branch-detail-item"
                    >
                      <span className="branch-detail-item-icon">
                        <BusIcon size={16} aria-hidden="true" />
                      </span>
                      <span className="branch-detail-item-copy">
                        <strong>{bus.busNumber}</strong>
                        <small>{bus.registrationNumber}</small>
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="branch-detail-empty">No buses assigned.</p>
              )}
            </article>

            <article className="branch-detail-card">
              <div className="branch-detail-card-head">
                <h2>Tours from this branch</h2>
                <Link
                  href={`/dashboard/tours?branchId=${encodeURIComponent(id)}`}
                  className="branch-detail-link"
                >
                  All tours <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {trips.length ? (
                <div className="branch-detail-items">
                  {trips.map((trip) => (
                    <Link
                      key={trip.id}
                      href={`/dashboard/tours/${trip.id}`}
                      className="branch-detail-item"
                    >
                      <span className="branch-detail-item-icon">
                        <RouteIcon size={16} aria-hidden="true" />
                      </span>
                      <span className="branch-detail-item-copy">
                        <strong>
                          {trip.route.source} → {trip.route.destination}
                        </strong>
                        <small>{trip.tripCode}</small>
                      </span>
                      <span
                        className={`branches-status-pill ${
                          trip.status === "CANCELLED"
                            ? "is-inactive"
                            : "is-active"
                        }`}
                      >
                        {trip.status}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="branch-detail-empty">No tours scheduled.</p>
              )}
            </article>
          </div>
        </>
      )}
    </section>
  );
}
