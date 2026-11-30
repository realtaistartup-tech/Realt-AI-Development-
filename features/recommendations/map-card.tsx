"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Map as MapIcon, MapPin, Maximize2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import type { Property } from "@/types";

import { iconSvg } from "./map-poi";
import type { LifestyleProfile, NearbyCategoryId } from "./nearby/categories";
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
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme !== "light";
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [selectedId, setSelectedId] = useState<NearbyCategoryId | null>(null);
  const nearby = useNearby(open, property?.latitude ?? 0, property?.longitude ?? 0, profile);
  const places = nearby.result?.places;
  const selected = places?.find((item) => item.category.id === selectedId) ?? places?.[0] ?? null;
  const unnamed = t("nearby.unnamed");

  const route = useMemo<MapRoute | null>(
    () =>
      selected
        ? {
            coordinates: selected.route ?? [],
            destination: selected.position,
            iconSvg: iconSvg(selected.category.icon, DESTINATION_ICON_SIZE, "currentColor", 2),
            label: selected.name || unnamed,
          }
        : null,
    [selected, unnamed],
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
              route={route}
            />
            <NearbyPanel
              result={nearby.result}
              loading={nearby.loading}
              failed={nearby.failed}
              pending={nearby.pending}
              unavailable={nearby.unavailable}
              mode={nearby.mode}
              selected={selected}
              onSelect={(item) => setSelectedId(item.category.id)}
            />
          </div>
        </div>
      )}
    </>
  );
}
