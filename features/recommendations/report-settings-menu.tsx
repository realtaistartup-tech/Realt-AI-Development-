"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Settings } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";

/** Add a language name here whenever a locale is added to i18n/routing.ts. */
const LANGUAGE_NAMES: Record<AppLocale, string> = {
  en: "English",
  sv: "Svenska",
};

const THEMES = ["light", "dark", "system"] as const;
const THEME_KEYS = { light: "themeLight", dark: "themeDark", system: "themeSystem" } as const;

/**
 * Settings button on the decision report: change language and theme without
 * leaving the report, plus a link to the full settings page.
 */
export function ReportSettingsMenu() {
  const t = useTranslations("report.v2");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentTheme = mounted ? (theme ?? "system") : undefined;
  const itemClass =
    "flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";
  const headingClass = "px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground";

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-full"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("settings")}
        onClick={() => setOpen((value) => !value)}
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
      </Button>

      {open && (
        <div
          role="menu"
          aria-label={t("settings")}
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-border bg-popover p-1.5 shadow-lg"
        >
          <p className={headingClass}>{t("settingsLanguage")}</p>
          {routing.locales.map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={value === locale}
              className={itemClass}
              onClick={() => {
                setOpen(false);
                router.replace(pathname, { locale: value });
              }}
            >
              {LANGUAGE_NAMES[value]}
              {value === locale && <Check className="h-4 w-4" aria-hidden="true" />}
            </button>
          ))}

          <div className="my-1 h-px bg-border" />
          <p className={headingClass}>{t("settingsTheme")}</p>
          {THEMES.map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={value === currentTheme}
              className={itemClass}
              onClick={() => setTheme(value)}
            >
              {t(THEME_KEYS[value])}
              {value === currentTheme && <Check className="h-4 w-4" aria-hidden="true" />}
            </button>
          ))}

          <div className="my-1 h-px bg-border" />
          <Link href="/settings" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            {t("allSettings")}
          </Link>
        </div>
      )}
    </div>
  );
}
