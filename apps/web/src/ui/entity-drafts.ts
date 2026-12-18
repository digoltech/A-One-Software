"use client";

import { useEffect, useRef } from "react";

export type EntityDraftResource =
  | "customers"
  | "routes"
  | "buses"
  | "drivers"
  | "operators"
  | "branches"
  | "agents";

export type EntityDraft<T = Record<string, unknown>> = {
  id: string;
  resource: EntityDraftResource;
  title: string;
  subtitle?: string;
  updatedAt: string;
  data: T;
};

const STORAGE_PREFIX = "aone_entity_drafts_v1_";

function storageKey(resource: EntityDraftResource) {
  return `${STORAGE_PREFIX}${resource}`;
}

export function loadEntityDrafts<T = Record<string, unknown>>(
  resource: EntityDraftResource,
): EntityDraft<T>[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(resource));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EntityDraft<T>[]) : [];
  } catch {
    return [];
  }
}

export function getEntityDraft<T = Record<string, unknown>>(
  resource: EntityDraftResource,
  id: string,
): EntityDraft<T> | null {
  return loadEntityDrafts<T>(resource).find((item) => item.id === id) ?? null;
}

export function saveEntityDraft<T = Record<string, unknown>>(
  resource: EntityDraftResource,
  input: {
    id?: string;
    title: string;
    subtitle?: string;
    data: T;
  },
): string {
  const id =
    input.id || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (typeof window === "undefined") return id;
  try {
    const existing = loadEntityDrafts<T>(resource).filter(
      (item) => item.id !== id,
    );
    const next: EntityDraft<T> = {
      id,
      resource,
      title: input.title.trim() || "Untitled draft",
      subtitle: input.subtitle?.trim() || undefined,
      updatedAt: new Date().toISOString(),
      data: input.data,
    };
    window.localStorage.setItem(
      storageKey(resource),
      JSON.stringify([next, ...existing].slice(0, 25)),
    );
  } catch {
    // Ignore storage quota errors
  }
  return id;
}

export function deleteEntityDraft(
  resource: EntityDraftResource,
  id?: string | null,
) {
  if (typeof window === "undefined" || !id) return;
  try {
    const next = loadEntityDrafts(resource).filter((item) => item.id !== id);
    window.localStorage.setItem(storageKey(resource), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Automatically saves unsaved form progress into local drafts if the user
 * navigates away or closes the page without saving.
 */
export function useAutoSaveEntityDraft<T>({
  resource,
  draftId,
  enabled,
  savedRef,
  getDraft,
}: {
  resource: EntityDraftResource;
  draftId?: string;
  enabled: boolean;
  savedRef: React.MutableRefObject<boolean>;
  getDraft: () => { title: string; subtitle?: string; data: T } | null;
}) {
  const getDraftRef = useRef(getDraft);
  const activeDraftIdRef = useRef(draftId);

  useEffect(() => {
    getDraftRef.current = getDraft;
  }, [getDraft]);

  useEffect(() => {
    activeDraftIdRef.current = draftId;
  }, [draftId]);

  useEffect(() => {
    if (!enabled) return;

    const persistIfDirty = () => {
      if (savedRef.current) return;
      const payload = getDraftRef.current();
      if (!payload) return;
      activeDraftIdRef.current = saveEntityDraft(resource, {
        id: activeDraftIdRef.current,
        ...payload,
      });
    };

    window.addEventListener("beforeunload", persistIfDirty);
    return () => {
      window.removeEventListener("beforeunload", persistIfDirty);
      persistIfDirty();
    };
  }, [enabled, resource, savedRef]);
}
