"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Map as MapIcon, MapPin, Maximize2, Satellite, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Property } from "@/types";

import { iconSvg } from "./map-poi";
import { travelMode, type LifestyleProfile, type TravelMode } from "./nearby/categories";
import { NearbyPanel } from "./nearby/nearby-panel";
import { useNearby } from "./nearby/use-nearby";
import type { MapRoute } from "./property-map";

const PropertyMap = dynamic(() => import("./property-map").then((mod) => mod.PropertyMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-secondary" aria-hidden="true" />,
});

/** Zoom for the small preview: shows the home and its neighborhood. */
const PREVIEW_ZOOM = 13;
/** Zoom when the full-screen map opens: street level around the home. */
const FULLSCREEN_ZOOM = 15;
/** Size in px of the icon inside the destination marker. */
const DESTINATION_ICON_SIZE = 18;

/**
 * The map tile on the decision report. Shows a preview centered on the home;
 * clicking it opens a full-screen map that starts at the home and can be
 * zoomed all the way out to the whole world, with the nearest places the
 * person cares about (from their chat answers) and a route to each.
 */
export function MapCard({ property, profile }: { property?: Property; profile?: LifestyleProfile }) {
  const t = useTranslations("report.v2");
  const locale = useLocale();
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme !== "light";
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [chosenMode, setChosenMode] = useState<TravelMode | null>(null);
  const mode = chosenMode ?? travelMode(profile);
  const nearby = useNearby(open, property?.latitude ?? 0, property?.longitude ?? 0, profile, mode);
  const found = nearby.items.flatMap((item) => (item.place ? [item.place] : []));
  // Default to the closest of the person's own picks, else the closest essential.
  const selected =
    found.find((place) => place.id === selectedId) ??
    found.find((place) => place.category.group === "mine") ??
    found[0] ??
    null;
  const unnamed = t("nearby.unnamed");

  const route = useMemo<MapRoute | null>(
    () =>
      selected
        ? {
            coordinates: selected.route ?? [[property?.longitude ?? 0, property?.latitude ?? 0], selected.position],
            estimated: selected.estimated,
            destination: selected.position,
            iconSvg: iconSvg(selected.category.icon, DESTINATION_ICON_SIZE, "currentColor", 2),
            label: selected.label || selected.name || unnamed,
          }
        : null,
    [selected, unnamed, property?.longitude, property?.latitude],
  );

  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [open]);

  const latitude = property?.latitude;
  const longitude = property?.longitude;

  if (!property || latitude === undefined || longitude === undefined) {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-border p-6 text-center text-muted-foreground">
        <MapIcon className="h-6 w-6" aria-hidden="true" />
        <span className="text-sm font-medium">{t("map")}</span>
        <span className="text-xs">{t("mapNoLocation")}</span>
      </div>
    );
  }

  const place = `${property.address}, ${property.city}`;

  return (
    <>
      <div className="relative aspect-square overflow-hidden rounded-3xl border border-border print:hidden">
        <PropertyMap
          latitude={latitude}
          longitude={longitude}
          label={t("mapLabel", { place })}
          zoom={PREVIEW_ZOOM}
          interactive={false}
          dark={dark}
          language={locale}
          labels={false}
        />
        <button
          ref={openerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("mapOpen", { place })}
          className="group absolute inset-0 z-[1000] flex items-end justify-end rounded-3xl p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 py-1.5 text-sm font-medium text-foreground shadow-sm backdrop-blur transition group-hover:bg-background">
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("mapExpand")}
          </span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("mapLabel", { place })}
          className="fixed inset-0 z-[1000] flex flex-col bg-background"
        >
          <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-semibold">{property.title}</p>
              <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {place}
              </p>
            </div>
            <Button ref={closeRef} variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => setOpen(false)}>
              <X className="h-4 w-4" aria-hidden="true" />
              {t("mapClose")}
            </Button>
          </div>
          <div className="relative min-h-0 flex-1">
            <PropertyMap
              latitude={latitude}
              longitude={longitude}
              label={t("mapLabel", { place })}
              zoom={FULLSCREEN_ZOOM}
              dark={dark}
              language={locale}
              satellite={satellite}
              route={route}
            />
            <div
              role="radiogroup"
              aria-label={t("mapView")}
              className="absolute right-3 top-3 z-10 flex gap-1 rounded-xl border border-border bg-background/95 p-1 shadow-lg backdrop-blur sm:right-6 sm:top-6"
            >
              {[
                { id: false, label: t("mapViewMap"), icon: MapIcon },
                { id: true, label: t("mapViewSatellite"), icon: Satellite },
              ].map(({ id, label: viewLabel, icon: ViewIcon }) => (
                <button
                  key={viewLabel}
                  type="button"
                  role="radio"
                  aria-checked={satellite === id}
                  onClick={() => setSatellite(id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    satellite === id && "bg-foreground text-background hover:text-background",
                  )}
                >
                  <ViewIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {viewLabel}
                </button>
              ))}
            </div>
            <NearbyPanel
              items={nearby.items}
              radiusKm={nearby.radiusKm}
              loading={nearby.loading}
              failed={nearby.failed}
              mode={mode}
              onModeChange={setChosenMode}
              selectedId={selected?.id ?? null}
              onSelect={(place) => setSelectedId(place.id)}
            />
          </div>
        </div>
      )}
    </>
  );
}
