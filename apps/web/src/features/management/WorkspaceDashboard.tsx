"use client";

import Link from "next/link";
import { Bus, CreditCard, Ticket, Users } from "lucide-react";
import { PageHeader } from "../../ui/PageHeader";
import { useAuth } from "../auth/components/AuthProvider";
import {
  formatPendingDuration,
  useFormattingLocale,
} from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import type { Trip } from "../auth/services/api-client";
import type {
  BookingDashboardSummary,
  HomeUpcomingPackageItem,
} from "./dashboard-data";
import "../../styles/dashboard.css";

function formatCompactInr(value: number, locale: string) {
  if (value >= 100000) {
    const lakhs = value / 100000;
    const formatted = Number.isInteger(lakhs)
      ? lakhs.toFixed(0)
      : lakhs.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
    return `₹${formatted} Lakh`;
  }
  return `₹${Math.round(value).toLocaleString(locale)}`;
}

function formatShortDate(dateValue: string, locale: string) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(locale || "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function mapFallbackPackages(trips: Trip[]): HomeUpcomingPackageItem[] {
  return trips.slice(0, 5).map((trip) => {
    const totalSeats = trip.capacity ?? trip.bus?.totalSeats ?? null;
    const routeName = trip.route?.name?.trim();
    const fallbackName =
      trip.route?.source && trip.route?.destination
        ? `${trip.route.source} → ${trip.route.destination}`
        : trip.tripCode;
    return {
      id: trip.id,
      tripCode: trip.tripCode,
      name: routeName || fallbackName,
      source: trip.route?.source ?? "",
      destination: trip.route?.destination ?? "",
      travelDate: trip.travelDate,
      totalSeats,
      availableSeats: totalSeats,
    };
  });
}

export function WorkspaceDashboard({
  summary,
  summaryError,
  trips,
  tripsError,
}: {
  summary: BookingDashboardSummary | null;
  summaryError?: string;
  trips: Trip[];
  tripsError?: string;
}) {
  const { user } = useAuth();
  const locale = useFormattingLocale();
  const t = useTranslations();
  const isPrivileged =
    user?.role === "ADMIN" ||
    user?.role === "AGENCY_ADMIN" ||
    user?.role === "SUPER_ADMIN";
  const can = (permission: string) =>
    isPrivileged || Boolean(user?.permissions.includes(permission));

  const todayFormatted = new Intl.DateTimeFormat(locale || "en-IN", {
    day: "numeric",
    month: "long",
  }).format(new Date());

  const branchLabel =
    summary?.activeBranchName ?? (isPrivileged ? "All branches" : "");

  const quickActions = [
    ...(can("booking:create")
      ? [
          {
            label: "New booking",
            href: "/dashboard/bookings/new",
            icon: Ticket,
            tone: "rose" as const,
          },
        ]
      : []),
    ...(can("trip:create")
      ? [
          {
            label: "New tour package",
            href: "/dashboard/tours/new",
            icon: Bus,
            tone: "blue" as const,
          },
        ]
      : []),
    ...(can("booking:create")
      ? [
          {
            label: "Add customer",
            href: "/dashboard/customers/new",
            icon: Users,
            tone: "green" as const,
          },
        ]
      : []),
    ...(can("finance:read")
      ? [
          {
            label: "Finance",
            href: "/dashboard/finance",
            icon: CreditCard,
            tone: "amber" as const,
          },
        ]
      : []),
  ];

  const upcomingPackages =
    summary?.upcomingPackages && summary.upcomingPackages.length > 0
      ? summary.upcomingPackages
      : mapFallbackPackages(trips);

  const todayBookingsList = summary?.recentTodayBookings ?? [];

  const kpiCards = [
    {
      key: "sales",
      label: "Today's sales",
      value:
        summary == null
          ? "—"
          : formatCompactInr(summary.todaySales ?? 0, locale),
      subtext:
        summary == null
          ? "Confirmed value"
          : `${summary.todayBookings ?? 0} ${summary.todayBookings === 1 ? "booking" : "bookings"}`,
      href: can("booking:read") ? "/dashboard/bookings" : undefined,
      hero: true,
    },
    {
      key: "pending-collection",
      label: "Pending collection",
      period: formatPendingDuration(summary?.pendingCollectionSince),
      value:
        summary == null
          ? "—"
          : `₹${(summary.pendingCollection ?? 0).toLocaleString(locale)}`,
      subtext:
        summary == null
          ? "Pending balance"
          : `${summary.pendingCollectionCustomers ?? 0} ${summary.pendingCollectionCustomers === 1 ? "customer" : "customers"}`,
      href: can("finance:read")
        ? "/dashboard/finance?tab=payments&due=due"
        : undefined,
      hero: false,
    },
    {
      key: "cancellations",
      label: "Cancellation requests",
      value: summary == null ? "—" : String(summary.pendingCancellations ?? 0),
      subtext: "Pending approval",
      href: can("finance:read")
        ? "/dashboard/finance?tab=cancellations"
        : undefined,
      hero: false,
    },
  ];

  return (
    <div className="home-overview">
      <PageHeader title="Home" description="Workspace daily overview." />

      <header className="home-header">
        <h1>
          <Translate text="Home" />
        </h1>
        <p className="home-subtitle">
          <Translate text="Today" /> · {todayFormatted}
          {branchLabel ? ` · ${branchLabel}` : ""}
        </p>
      </header>

      {summaryError && (
        <div className="state-message state-error home-alert" role="alert">
          {summaryError}
        </div>
      )}

      <section className="home-kpi-grid" aria-label="Today's summary metrics">
        {kpiCards.map((card) => {
          const inner = (
            <>
              <span className="home-kpi-label">
                <Translate text={card.label} />
                {card.period ? (
                  <span className="home-kpi-period">
                    <Translate text={card.period} />
                  </span>
                ) : null}
              </span>
              <strong className="home-kpi-value">
                <Translate text={card.value} />
              </strong>
              <span className="home-kpi-subtext">
                <Translate text={card.subtext} />
              </span>
            </>
          );
          if (card.href) {
            return (
              <Link
                key={card.key}
                href={card.href}
                className={`home-kpi-card${card.hero ? " is-hero" : ""}`}
              >
                {inner}
              </Link>
            );
          }
          return (
            <div
              key={card.key}
              className={`home-kpi-card${card.hero ? " is-hero" : ""}`}
            >
              {inner}
            </div>
          );
        })}
      </section>

      {quickActions.length > 0 && (
        <section className="home-actions-grid" aria-label={t("Quick actions")}>
          {quickActions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="home-action-pill"
            >
              <span
                className={`home-action-icon is-${action.tone}`}
                aria-hidden="true"
              >
                <action.icon size={18} />
              </span>
              <span className="home-action-label">
                <Translate text={action.label} />
              </span>
            </Link>
          ))}
        </section>
      )}

      <section
        className="home-tables-grid"
        aria-label={t("Upcoming packages and today's bookings")}
      >
        <div className="home-table-card">
          <div className="home-table-header">
            <h2>
              <Translate text="Upcoming tour packages" />
            </h2>
            {can("trip:read") && (
              <Link href="/dashboard/tours" className="home-view-all">
                <Translate text="View all" />
              </Link>
            )}
          </div>
          {tripsError ? (
            <div className="state-message state-error" role="alert">
              {tripsError}
            </div>
          ) : upcomingPackages.length === 0 ? (
            <div className="home-empty-state">
              <p>
                <Translate text="No upcoming tour packages scheduled yet." />
              </p>
              {can("trip:create") && (
                <Link href="/dashboard/tours/new" className="home-empty-link">
                  <Translate text="Create tour package" />
                </Link>
              )}
            </div>
          ) : (
            <div className="home-table-scroll">
              <table className="home-table">
                <thead>
                  <tr>
                    <th scope="col">
                      <Translate text="Package" />
                    </th>
                    <th scope="col">
                      <Translate text="Date" />
                    </th>
                    <th scope="col">
                      <Translate text="Seats" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingPackages.map((item) => {
                    const isFull =
                      item.totalSeats != null && item.availableSeats === 0;
                    return (
                      <tr key={item.id}>
                        <td>
                          <Link
                            href={`/dashboard/tours/${item.id}`}
                            className="home-row-link"
                          >
                            {item.name}
                          </Link>
                        </td>
                        <td data-label="Date" className="home-cell-muted">
                          {formatShortDate(item.travelDate, locale)}
                        </td>
                        <td data-label="Seats">
                          {isFull ? (
                            <span className="home-seats-full">
                              <Translate text="Full" />
                            </span>
                          ) : item.totalSeats != null &&
                            item.availableSeats != null ? (
                            <span className="home-cell-seats">
                              {item.availableSeats} left / {item.totalSeats}
                            </span>
                          ) : (
                            <span className="home-cell-muted">Open</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="home-table-card">
          <div className="home-table-header">
            <h2>
              <Translate text="Today's bookings" />
            </h2>
            {can("booking:read") && (
              <Link href="/dashboard/bookings" className="home-view-all">
                <Translate text="View all" />
              </Link>
            )}
          </div>
          {todayBookingsList.length === 0 ? (
            <div className="home-empty-state">
              <p>
                <Translate text="No bookings recorded today yet." />
              </p>
              {can("booking:create") && (
                <Link
                  href="/dashboard/bookings/new"
                  className="home-empty-link"
                >
                  <Translate text="New booking" />
                </Link>
              )}
            </div>
          ) : (
            <div className="home-table-scroll">
              <table className="home-table">
                <thead>
                  <tr>
                    <th scope="col">PNR</th>
                    <th scope="col">
                      <Translate text="Customer" />
                    </th>
                    <th scope="col" className="home-col-right">
                      <Translate text="Amount" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {todayBookingsList.map((booking) => (
                    <tr key={booking.id}>
                      <td>
                        <Link
                          href={`/dashboard/bookings/${encodeURIComponent(booking.pnr)}`}
                          className="home-row-link home-pnr"
                        >
                          {booking.pnr}
                        </Link>
                      </td>
                      <td data-label="Customer" className="home-cell-customer">
                        {booking.customerName}
                      </td>
                      <td data-label="Amount" className="home-cell-amount">
                        ₹{booking.totalAmount.toLocaleString(locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
