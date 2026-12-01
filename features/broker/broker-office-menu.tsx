"use client";

import { useEffect, useRef, useState } from "react";
import { Check, LogOut, Settings } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { BrokerOfficeInfo } from "@/types/broker";

/** Add a language name here whenever a locale is added to i18n/routing.ts. */
const LANGUAGE_NAMES: Record<AppLocale, string> = {
  en: "English",
  sv: "Svenska",
};

const THEMES = ["light", "dark", "system"] as const;
const THEME_KEYS = { light: "themeLight", dark: "themeDark", system: "themeSystem" } as const;

/** Round badge with the agency's first letter, same look as the account avatar. */
function OfficeAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full border border-border bg-muted text-sm font-semibold text-foreground"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Bottom-left menu in Realt AI Work, built like the account menu in the home
 * seekers' chat: the agency's name, a menu with Settings (language, e.g.
 * English for a client from abroad, and theme) and Sign out.
 */
export function BrokerOfficeMenu({ office, onSignOut }: { office: BrokerOfficeInfo; onSignOut?: () => void }) {
  const t = useTranslations("assistant.brokerMenu");
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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

  const itemClass =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  return (
    <div ref={rootRef} className="relative">
      {open && (
        <div
          role="menu"
          aria-label={t("menuLabel")}
          className="absolute bottom-full left-0 right-0 z-50 mb-2 rounded-xl border border-border bg-background p-1.5 shadow-lg"
        >
          <div className="flex items-center gap-3 px-3 py-2">
            <OfficeAvatar name={office.name} />
            <span className="min-w-0 truncate text-sm font-medium">{office.name}</span>
          </div>
          <div className="my-1 h-px bg-border" />
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              setOpen(false);
              setSettingsOpen(true);
            }}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            {t("settings")}
          </button>
          {onSignOut && (
            <>
              <div className="my-1 h-px bg-border" />
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t("signOut")}
              </button>
            </>
          )}
        </div>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
      >
        <OfficeAvatar name={office.name} />
        <span className="min-w-0 truncate text-sm font-medium">{office.name}</span>
      </button>

      <BrokerSettingsDialog office={office} open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}

/** Settings for the agency's chat: language and theme, plus the agency's details. */
function BrokerSettingsDialog({
  office,
  open,
  onOpenChange,
}: {
  office: BrokerOfficeInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("assistant.brokerMenu");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const currentTheme = mounted ? (theme ?? "system") : undefined;

  const optionClass = (selected: boolean) =>
    cn(
      "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      selected ? "border-foreground bg-muted font-medium" : "border-border hover:bg-muted",
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settings")}</DialogTitle>
          <DialogDescription>{t("settingsDescription")}</DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-6">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("office")}</h3>
            <div className="flex items-center gap-3 rounded-xl border border-border px-4 py-3">
              <OfficeAvatar name={office.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{office.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{office.city}</span>
              </span>
            </div>
          </section>

          <section className="space-y-2">
            <h3 id="broker-language" className="text-sm font-semibold">
              {t("language")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("languageHint")}</p>
            <div role="radiogroup" aria-labelledby="broker-language" className="grid grid-cols-2 gap-2">
              {routing.locales.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={value === locale}
                  className={optionClass(value === locale)}
                  onClick={() => router.replace(pathname, { locale: value })}
                >
                  {LANGUAGE_NAMES[value]}
                  {value === locale && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h3 id="broker-theme" className="text-sm font-semibold">
              {t("theme")}
            </h3>
            <div role="radiogroup" aria-labelledby="broker-theme" className="grid gap-2 sm:grid-cols-3">
              {THEMES.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={value === currentTheme}
                  className={optionClass(value === currentTheme)}
                  onClick={() => setTheme(value)}
                >
                  {t(THEME_KEYS[value])}
                  {value === currentTheme && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
