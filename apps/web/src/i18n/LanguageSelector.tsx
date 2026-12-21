"use client";

import { useRouter } from "next/navigation";
import {
  languageNames,
  loadGeneratedTranslations,
  locales,
  type Locale,
} from "./dictionaries";
import { useLocale, useTranslations } from "./LocaleProvider";
import { CustomSelect } from "../ui/CustomSelect";

function GoogleTranslateIcon() {
  return (
    <img
      src="/google-translate.png"
      alt=""
      width={18}
      height={18}
      aria-hidden="true"
      style={{ flexShrink: 0, display: "block" }}
    />
  );
}

export function LanguageSelector({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations();
  const router = useRouter();

  function choose(next: Locale) {
    if (next === locale) return;
    if (next !== "en") {
      void loadGeneratedTranslations();
    }
    document.cookie = `digol_locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = next;
    window.dispatchEvent(
      new CustomEvent("digol-locale-change", { detail: next }),
    );
    router.refresh();
  }

  return (
    <div className={`language-selector ${className}`}>
      <GoogleTranslateIcon />
      <span className="visually-hidden">{t("Language")}</span>
      <CustomSelect
        aria-label={t("Language")}
        value={locale}
        onChange={(event) => choose(event.target.value as Locale)}
      >
        {locales.map((item) => (
          <option value={item} key={item}>
            {languageNames[item]}
          </option>
        ))}
      </CustomSelect>
    </div>
  );
}
