"use client";

import { useState } from "react";
import { Bike, Car, ChevronDown, Footprints, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { NearbyCategoryId, NearbyGroup, TravelMode } from "./categories";
import type { NearbyPlace } from "./find-nearby";
import type { NearbyItem } from "./use-nearby";

/** A turning ring, so it is clear the search is still running (also with reduced motion on). */
function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="motion-ok inline-block h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

export interface NearbyPanelProps {
  items: NearbyItem[];
  radiusKm: number;
  loading: boolean;
  failed: boolean;
  mode: TravelMode;
  onModeChange: (mode: TravelMode) => void;
  selectedId: string | null;
  onSelect: (place: NearbyPlace) => void;
}

/**
 * Bottom-left panel on the full-screen map, in two tabs: "Your picks" (hobbies,
 * work or school, family and friends) and "Essentials" (what everyone needs).
 * Closest first; picking a place shows the route on the map.
 */
export function NearbyPanel({
  items,
  radiusKm,
  loading,
  failed,
  mode,
  onModeChange,
  selectedId,
  onSelect,
}: NearbyPanelProps) {
  const t = useTranslations("report.v2.nearby");
  const locale = useLocale();
  const [open, setOpen] = useState(true);
  const hasMine = items.some((item) => item.category.group === "mine");
  const [tab, setTab] = useState<NearbyGroup | null>(null);
  const activeTab: NearbyGroup = tab ?? (hasMine ? "mine" : "essential");
  const shown = items.filter((item) => item.category.group === activeTab);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  const labels: Record<NearbyCategoryId, string> = {
    gym: t("categories.gym"),
    padel: t("categories.padel"),
    tennis: t("categories.tennis"),
    golf: t("categories.golf"),
    swimming: t("categories.swimming"),
    climbing: t("categories.climbing"),
    football: t("categories.football"),
    grocery: t("categories.grocery"),
    pharmacy: t("categories.pharmacy"),
    healthcare: t("categories.healthcare"),
    hospital: t("categories.hospital"),
    transit: t("categories.transit"),
    mall: t("categories.mall"),
    fuel: t("categories.fuel"),
    parking: t("categories.parking"),
    charging: t("categories.charging"),
    work: t("categories.work"),
    people: t("categories.people"),
    hobby: t("categories.hobby"),
  };
  const modes: { id: TravelMode; label: string; icon: LucideIcon }[] = [
    { id: "foot", label: t("modeButtons.foot"), icon: Footprints },
    { id: "bike", label: t("modeButtons.bike"), icon: Bike },
    { id: "car", label: t("modeButtons.car"), icon: Car },
  ];
  const tabs: { id: NearbyGroup; label: string }[] = [
    { id: "mine", label: t("tabs.mine") },
    { id: "essential", label: t("tabs.essential") },
  ];

  function distance(place: NearbyPlace): string {
    const km = place.routeKm;
    const text = km < 1 ? t("meters", { meters: Math.round((km * 1000) / 10) * 10 }) : t("km", { km: number.format(km) });
    return place.estimated ? t("approx", { value: text }) : text;
  }

  /** "12 min", or "1 h 5 min" / "2 h" from an hour up. */
  function duration(place: NearbyPlace): string {
    const total = Math.max(1, Math.round(place.routeMinutes));
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const text =
      hours === 0 ? t("minutes", { minutes }) : minutes === 0 ? t("hours", { hours }) : t("hoursMinutes", { hours, minutes });
    return place.estimated ? t("approx", { value: text }) : text;
  }

  function statusText(item: NearbyItem): string {
    if (item.status === "notFound") return t("notFound");
    if (item.status === "unavailable") return t("unavailable");
    return t("noneWithin", { km: radiusKm });
  }

  return (
    <section
      aria-label={t("title")}
      className="absolute bottom-3 left-3 right-3 z-10 flex max-h-[50vh] flex-col overflow-hidden rounded-2xl border border-border bg-background/95 shadow-lg backdrop-blur sm:bottom-6 sm:left-6 sm:right-auto sm:max-h-[65vh] sm:w-80"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full shrink-0 items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span>
          <span className="block text-sm font-semibold">{t("title")}</span>
          <span className="block text-xs text-muted-foreground">{t("subtitle")}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <>
          <div role="radiogroup" aria-label={t("modeLabel")} className="mx-3 mb-2 grid shrink-0 grid-cols-3 gap-1">
            {modes.map(({ id, label, icon: ModeIcon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mode === id}
                onClick={() => onModeChange(id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg border border-border px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  mode === id && "border-foreground bg-foreground text-background hover:text-background",
                )}
              >
                <ModeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <div role="tablist" aria-label={t("title")} className="mx-3 mb-2 grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activeTab === id && "bg-background text-foreground shadow-sm",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="min-h-0 overflow-y-auto border-t border-border p-1.5">
            {loading && shown.every((item) => item.status === "searching") && (
              <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground" role="status">
                <Spinner />
                {t("loading")}
              </p>
            )}
            {failed && <p className="px-3 py-3 text-sm text-muted-foreground">{t("error")}</p>}
            {activeTab === "mine" && !hasMine && (
              <p className="px-3 py-3 text-sm text-muted-foreground">{t("emptyMine")}</p>
            )}

            <ul className="space-y-0.5">
              {shown.map((item) => {
                const Icon = item.category.icon;
                const title = item.label || labels[item.category.id];
                const { place } = item;
                if (!place) {
                  if (item.status === "searching" && loading) return null;
                  return (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-2.5 text-muted-foreground">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block font-medium text-foreground">{title}</span>
                        <span className="flex items-center gap-1.5 text-xs">
                          {item.status === "searching" ? (
                            <>
                              <Spinner />
                              {t("searching")}
                            </>
                          ) : (
                            statusText(item)
                          )}
                        </span>
                      </span>
                    </li>
                  );
                }
                const isSelected = selectedId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelect(place)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                        isSelected && "bg-muted",
                      )}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{place.name || title}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs">
                        <span className="block font-medium">{distance(place)}</span>
                        <span className="block text-muted-foreground">{duration(place)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
