"use client";

import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { NearbyCategoryId, TravelMode } from "./categories";
import type { NearbyPlace, NearbyResult } from "./find-nearby";

export interface NearbyPanelProps {
  result: NearbyResult | null;
  loading: boolean;
  failed: boolean;
  pending: NearbyCategoryId[];
  unavailable: NearbyCategoryId[];
  mode: TravelMode;
  selected: NearbyPlace | null;
  onSelect: (place: NearbyPlace) => void;
}

/**
 * Bottom-left panel on the full-screen map: the nearest place in each
 * category the person cares about, closest first. Picking one shows the
 * route on the map.
 */
export function NearbyPanel({ result, loading, failed, pending, unavailable, mode, selected, onSelect }: NearbyPanelProps) {
  const t = useTranslations("report.v2.nearby");
  const locale = useLocale();
  const [open, setOpen] = useState(true);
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
    mall: t("categories.mall"),
    fuel: t("categories.fuel"),
    parking: t("categories.parking"),
    charging: t("categories.charging"),
  };
  const modeText = mode === "car" ? t("modes.car") : mode === "bike" ? t("modes.bike") : t("modes.foot");
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  function distance(place: NearbyPlace): string {
    const km = place.routeKm ?? place.straightKm;
    return km < 1 ? t("meters", { meters: Math.round((km * 1000) / 10) * 10 }) : t("km", { km: number.format(km) });
  }

  return (
    <section
      aria-label={t("title")}
      className="absolute bottom-3 left-3 right-3 z-10 max-h-[45vh] overflow-hidden rounded-2xl border border-border bg-background/95 shadow-lg backdrop-blur sm:bottom-6 sm:left-6 sm:right-auto sm:max-h-[60vh] sm:w-80"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span>
          <span className="block text-sm font-semibold">{t("title")}</span>
          <span className="block text-xs text-muted-foreground">{t("subtitle", { mode: modeText })}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <div className="max-h-[calc(45vh-3.5rem)] overflow-y-auto border-t border-border p-1.5 sm:max-h-[calc(60vh-3.5rem)]">
          {loading && (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t("loading")}
            </p>
          )}
          {failed && !loading && <p className="px-3 py-3 text-sm text-muted-foreground">{t("error")}</p>}

          {result && !loading && (
            <ul className="space-y-0.5">
              {result.places.map((place) => {
                const Icon = place.category.icon;
                const isSelected = selected?.category.id === place.category.id;
                return (
                  <li key={place.category.id}>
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
                        <span className="block text-sm font-medium">{labels[place.category.id]}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {place.name || labels[place.category.id]}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs">
                        <span className="block font-medium">{distance(place)}</span>
                        {place.routeMinutes !== null && (
                          <span className="block text-muted-foreground">
                            {t("minutes", { minutes: Math.max(1, Math.round(place.routeMinutes)) })}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
              {result.missing.map((category) => (
                <li key={category.id} className="flex items-center gap-3 px-3 py-2.5 text-muted-foreground">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border">
                    <category.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium text-foreground">{labels[category.id]}</span>
                    <span className="flex items-center gap-1.5 text-xs">
                      {pending.includes(category.id) ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          {t("searching")}
                        </>
                      ) : unavailable.includes(category.id) ? (
                        t("unavailable")
                      ) : (
                        t("noneWithin", { km: result.searchRadiusKm })
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
