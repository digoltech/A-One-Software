"use client";

import { CustomSelect } from "./CustomSelect";
import { useTranslations } from "../i18n/LocaleProvider";

export type RecordVisibility = "active" | "drafts" | "deleted" | "all";

/**
 * Unified dropdown filter for switching between Active records, Drafts,
 * Deleted records, and All records across every hub/list view.
 */
export function RecordVisibilitySelect({
  value,
  onChange,
  draftCount = 0,
  showDrafts = true,
  className = "",
  ariaLabel = "Filter records",
}: {
  value: RecordVisibility;
  onChange: (next: RecordVisibility) => void;
  draftCount?: number;
  showDrafts?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const t = useTranslations();

  return (
    <CustomSelect
      aria-label={t(ariaLabel)}
      className={className}
      value={value}
      onChange={(event) => onChange(event.target.value as RecordVisibility)}
    >
      <option value="active">{t("Active records")}</option>
      {showDrafts && (
        <option value="drafts">
          {draftCount > 0 ? `${t("Drafts")} (${draftCount})` : t("Drafts")}
        </option>
      )}
      <option value="deleted">{t("Deleted records")}</option>
      <option value="all">{t("All records")}</option>
    </CustomSelect>
  );
}
