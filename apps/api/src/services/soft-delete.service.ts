import { randomUUID } from "node:crypto";

export type Visibility = "active" | "deleted" | "all";

export function visibilityWhere(visibility: Visibility = "active") {
  return visibility === "all"
    ? {
        purgedAt: null,
        NOT: {
          AND: [{ deletedAt: { not: null } }, { purgeAt: { lte: new Date() } }],
        },
      }
    : visibility === "deleted"
      ? {
          deletedAt: { not: null },
          purgedAt: null,
          purgeAt: { gt: new Date() },
        }
      : { deletedAt: null, purgedAt: null };
}

let configuredRetentionDays: number | undefined;

export function setConfiguredRetentionDays(days?: number) {
  configuredRetentionDays =
    typeof days === "number" && Number.isFinite(days) && days >= 1
      ? Math.round(days)
      : undefined;
}

export function getConfiguredRetentionDays() {
  return configuredRetentionDays ?? 180;
}

export function purgeDeadline(deletedAt: Date, retentionDays?: number): Date {
  const days = retentionDays ?? configuredRetentionDays;
  if (
    typeof days === "number" &&
    Number.isFinite(days) &&
    days >= 1 &&
    days !== 180
  ) {
    return new Date(deletedAt.getTime() + days * 86_400_000);
  }
  const year = deletedAt.getUTCFullYear();
  const month = deletedAt.getUTCMonth() + 6;
  const day = deletedAt.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(day, lastDay),
      deletedAt.getUTCHours(),
      deletedAt.getUTCMinutes(),
      deletedAt.getUTCSeconds(),
      deletedAt.getUTCMilliseconds(),
    ),
  );
}

export function deletionData(
  now = new Date(),
  groupId: string = randomUUID(),
  retentionDays?: number,
) {
  return {
    deletedAt: now,
    purgeAt: purgeDeadline(now, retentionDays),
    deletionGroupId: groupId,
  };
}

export function restoreData() {
  return { deletedAt: null, purgeAt: null, deletionGroupId: null };
}
