import type { Route } from "../auth/services/api-client";

export type RouteMeta = {
  distanceKm: string;
  durationHours: string;
  boardingPoint: string;
  branchId: string;
  notes: string;
};

export function parseRouteMeta(description?: string | null): RouteMeta {
  const raw = description ?? "";
  const distMatch = raw.match(/\[DIST:(\d+(?:\.\d+)?)\]/i);
  const durMatch = raw.match(/\[DUR:(\d+(?:\.\d+)?)\]/i);
  const boardMatch = raw.match(/\[BOARD:([^\]]+)\]/i);
  const branchMatch = raw.match(/\[BR:([^\]]+)\]/i);
  const notes = raw
    .replace(/\[DIST:[^\]]+\]/gi, "")
    .replace(/\[DUR:[^\]]+\]/gi, "")
    .replace(/\[BOARD:[^\]]+\]/gi, "")
    .replace(/\[BR:[^\]]+\]/gi, "")
    .trim();
  return {
    distanceKm: distMatch?.[1] ?? "",
    durationHours: durMatch?.[1] ?? "",
    boardingPoint: boardMatch?.[1]?.trim() ?? "",
    branchId: branchMatch?.[1]?.trim() ?? "",
    notes,
  };
}

export function packRouteMeta(meta: Partial<RouteMeta>): string {
  const cleanedNotes = (meta.notes ?? "")
    .replace(/\[DIST:[^\]]+\]/gi, "")
    .replace(/\[DUR:[^\]]+\]/gi, "")
    .replace(/\[BOARD:[^\]]+\]/gi, "")
    .replace(/\[BR:[^\]]+\]/gi, "")
    .trim();
  const tags: string[] = [];
  if (meta.distanceKm?.trim()) tags.push(`[DIST:${meta.distanceKm.trim()}]`);
  if (meta.durationHours?.trim())
    tags.push(`[DUR:${meta.durationHours.trim()}]`);
  if (meta.boardingPoint?.trim()) {
    tags.push(`[BOARD:${meta.boardingPoint.trim().replaceAll("]", "")}]`);
  }
  if (meta.branchId?.trim()) tags.push(`[BR:${meta.branchId.trim()}]`);
  if (cleanedNotes) tags.push(cleanedNotes);
  return tags.join(" ");
}

export function routeDisplayLabel(
  route: Pick<Route, "name" | "source" | "destination">,
): string {
  const from = route.source?.trim();
  const to = route.destination?.trim();
  if (from && to) return `${from} → ${to}`;
  return route.name || from || "—";
}
