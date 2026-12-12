import { createElement, type ComponentType } from "react";
import {
  Bell,
  Briefcase,
  Building2,
  Bus,
  CreditCard,
  Home,
  Route,
  Shield,
  Ticket,
  Users,
  type LucideProps,
} from "lucide-react";
import type { AuthUser } from "../features/auth/types";

export type WorkspaceNavIcon = ComponentType<LucideProps>;

function SteeringWheelIcon({
  size = 18,
  className,
  "aria-hidden": ariaHidden = true,
}: LucideProps) {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.85,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      className,
      "aria-hidden": ariaHidden,
    },
    createElement("circle", { cx: 12, cy: 12, r: 9 }),
    createElement("circle", { cx: 12, cy: 12, r: 2 }),
    createElement("path", { d: "M12 14v7" }),
    createElement("path", { d: "M10.1 11.4 3.5 9.6" }),
    createElement("path", { d: "M13.9 11.4 20.5 9.6" }),
  );
}

export type WorkspaceNavItem = {
  label: string;
  path: string;
  icon: WorkspaceNavIcon;
  permission?: string;
};
export const mobilePrimaryPaths = [
  "/dashboard/home",
  "/dashboard/bookings",
  "/dashboard/tours",
  "/dashboard/finance",
];

const navGroups: { label: string; items: WorkspaceNavItem[] }[] = [
  {
    label: "",
    items: [
      { label: "Home", path: "/dashboard/home", icon: Home },
      {
        label: "Tickets",
        path: "/dashboard/bookings",
        icon: Ticket,
        permission: "booking:read",
      },
      {
        label: "Tours",
        path: "/dashboard/tours",
        icon: Bus,
        permission: "trip:read",
      },
      {
        label: "Finance",
        path: "/dashboard/finance",
        icon: CreditCard,
        permission: "finance:read",
      },
    ],
  },
  {
    label: "More",
    items: [
      {
        label: "Customers",
        path: "/dashboard/customers",
        icon: Users,
        permission: "booking:read",
      },
      {
        label: "Buses & Drivers",
        path: "/dashboard/buses",
        icon: SteeringWheelIcon,
        permission: "bus:read",
      },
      {
        label: "Routes",
        path: "/dashboard/routes",
        icon: Route,
        permission: "route:read",
      },
      {
        label: "Operators",
        path: "/dashboard/operators",
        icon: Briefcase,
        permission: "bus:read",
      },
      {
        label: "Branches",
        path: "/dashboard/branches",
        icon: Building2,
        permission: "branch:read",
      },
      {
        label: "Team & Roles",
        path: "/dashboard/team",
        icon: Shield,
        permission: "agent:read",
      },
      {
        label: "Notifications",
        path: "/dashboard/notifications",
        icon: Bell,
      },
    ],
  },
];

export function getWorkspaceNavigation(user: AuthUser | null) {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items
        .filter(
          (item) =>
            ((item.path !== "/dashboard/branches" &&
              item.path !== "/dashboard/team") ||
              user?.role === "ADMIN" ||
              user?.role === "AGENCY_ADMIN" ||
              user?.role === "SUPER_ADMIN") &&
            (!item.permission ||
              user?.role === "ADMIN" ||
              user?.role === "SUPER_ADMIN" ||
              user?.permissions.includes(item.permission)),
        )
        .map((item) => ({
          ...item,
          path:
            item.path === "/dashboard/home" && user?.role === "SUPER_ADMIN"
              ? "/dashboard/superadmin"
              : item.path,
        })),
    }))
    .filter((group) => group.items.length > 0);
}

const within = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);
export function isWorkspaceNavActive(pathname: string, path: string) {
  const aliases: Record<string, string[]> = {
    "/dashboard/bookings": ["/dashboard/bookings", "/dashboard/cancellations"],
    "/dashboard/routes": ["/dashboard/routes", "/dashboard/stops"],
    "/dashboard/buses": [
      "/dashboard/buses",
      "/dashboard/drivers",
      "/dashboard/seat-layout",
    ],
    "/dashboard/team": [
      "/dashboard/team",
      "/dashboard/agents",
      "/dashboard/roles",
    ],
    "/dashboard/extra": [
      "/dashboard/extra",
      "/dashboard/data",
      "/dashboard/privacy",
    ],
  };
  return (aliases[path] ?? [path]).some((base) => within(pathname, base));
}
