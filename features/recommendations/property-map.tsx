"use client";

import { useEffect, useRef, useState } from "react";
import type { Feature, LineString } from "geojson";
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { cn } from "@/lib/utils";

import { countryBorderFilter, placeLabelFilter, placeName } from "./map-borders";
import { addPoiIcons, poiLayers } from "./map-poi";

/**
 * Vector tiles from OpenFreeMap (OpenStreetMap data): free, no API key, and
 * allowed for commercial use. We draw our own minimal style on top, so the
 * map matches Realt AI's black-and-white look.
 */
const TILE_SOURCE = "https://tiles.openfreemap.org/planet";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const FONT = ["Noto Sans Regular"];

/** Map colors. A map style needs concrete colors, so they live here, not in CSS tokens. */
const PALETTE = {
  dark: {
    background: "#0a0a0a",
    park: "#0f0f0f",
    water: "#0c1a2e",
    building: "#121212",
    minorRoad: "#1c1c1c",
    majorRoad: "#262626",
    rail: "#1f1f1f",
    border: "#2a2a2a",
    label: "#6e6e6e",
    labelHalo: "#0a0a0a",
    poi: "#8a8a8a",
    route: "#3b82f6",
  },
  light: {
    background: "#ffffff",
    park: "#f7f7f7",
    water: "#cfe3f6",
    building: "#f3f3f3",
    minorRoad: "#ebebeb",
    majorRoad: "#dddddd",
    rail: "#e4e4e4",
    border: "#d0d0d0",
    label: "#8a8a8a",
    labelHalo: "#ffffff",
    poi: "#7a7a7a",
    route: "#2563eb",
  },
} as const;

const MAJOR_ROADS = ["motorway", "trunk", "primary", "secondary", "tertiary"];
const MINOR_ROADS = ["minor", "service", "track"];

function buildStyle(dark: boolean, labels: boolean): StyleSpecification {
  const c = dark ? PALETTE.dark : PALETTE.light;
  const labelLayers: StyleSpecification["layers"] = [
    {
      id: "road-label",
      type: "symbol",
      source: "osm",
      "source-layer": "transportation_name",
      minzoom: 14,
      layout: {
        "symbol-placement": "line",
        "text-field": placeName(),
        "text-font": FONT,
        "text-size": 12,
      },
      paint: { "text-color": c.label, "text-halo-color": c.labelHalo, "text-halo-width": 1.5 },
    },
    {
      id: "place-label",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      filter: placeLabelFilter(),
      layout: {
        "text-field": placeName(),
        "text-font": FONT,
        "text-size": ["interpolate", ["linear"], ["zoom"], 3, 11, 12, 14],
      },
      paint: { "text-color": c.label, "text-halo-color": c.labelHalo, "text-halo-width": 1.5 },
    },
  ];

  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      osm: {
        type: "vector",
        url: TILE_SOURCE,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": c.background } },
      { id: "park", type: "fill", source: "osm", "source-layer": "park", paint: { "fill-color": c.park } },
      { id: "water", type: "fill", source: "osm", "source-layer": "water", paint: { "fill-color": c.water } },
      {
        id: "waterway",
        type: "line",
        source: "osm",
        "source-layer": "waterway",
        minzoom: 8,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.water,
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, 0.5, 13, 1.5, 18, 8],
        },
      },
      {
        id: "building",
        type: "fill",
        source: "osm",
        "source-layer": "building",
        minzoom: 14,
        paint: { "fill-color": c.building },
      },
      {
        id: "border",
        type: "line",
        source: "osm",
        "source-layer": "boundary",
        filter: countryBorderFilter(),
        paint: { "line-color": c.border, "line-width": 1 },
      },
      {
        id: "rail",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["==", ["get", "class"], "rail"],
        paint: { "line-color": c.rail, "line-width": 2, "line-dasharray": [3, 3] },
      },
      {
        id: "road-minor",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 12,
        filter: ["match", ["get", "class"], MINOR_ROADS, true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.minorRoad,
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 12, 0.5, 16, 7, 19, 22],
        },
      },
      {
        id: "road-major",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 5,
        filter: ["match", ["get", "class"], MAJOR_ROADS, true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.majorRoad,
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 5, 0.5, 10, 1.5, 16, 12, 19, 34],
        },
      },
      ...(labels ? labelLayers : []),
    ],
  };
}

/** Zoomed out far enough to see the whole world, like Google or Apple Maps. */
const WORLD_ZOOM = 1;
const MAX_ZOOM = 19;

/** Lucide "house" icon, drawn in the marker. */
const HOUSE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

/** The home: a solid circle with a house, inside a soft halo. */
const HOME_MARKER_HTML = `<span class="flex h-16 w-16 items-center justify-center rounded-full bg-foreground/15"><span class="flex h-11 w-11 items-center justify-center rounded-full bg-foreground text-background shadow-lg">${HOUSE_SVG}</span></span>`;

export interface PropertyMapProps {
  latitude: number;
  longitude: number;
  /** Read out by screen readers and used on the marker. */
  label: string;
  /** Start zoom level; the map always starts centered on the home. */
  zoom?: number;
  /** false = a still preview: no dragging, zooming or keyboard control. */
  interactive?: boolean;
  /** Dark map (follows the site theme). */
  dark?: boolean;
  /** Show street and place names. */
  labels?: boolean;
  /** A route from the home to a place, drawn as a blue line with a marker at the end. */
  route?: MapRoute | null;
  className?: string;
}

export interface MapRoute {
  coordinates: [number, number][];
  destination: [number, number];
  /** Inner SVG markup for the destination marker's icon. */
  iconSvg: string;
  /** Read out by screen readers on the destination marker. */
  label: string;
}

const ROUTE_SOURCE = "route";

/**
 * Map centered on a home, built on MapLibre GL.
 * Load it with next/dynamic and `ssr: false`: MapLibre needs `window`.
 */
export function PropertyMap({
  latitude,
  longitude,
  label,
  zoom = 15,
  interactive = true,
  dark = true,
  labels = true,
  route = null,
  className,
}: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  /** The map currently on screen; cleared the moment it is removed (theme or language change). */
  const liveMapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new MapLibreMap({
      container,
      style: buildStyle(dark, labels),
      center: [longitude, latitude],
      zoom,
      minZoom: WORLD_ZOOM,
      maxZoom: MAX_ZOOM,
      interactive,
      // The small preview has no room for the credit line; the full-screen map shows it.
      attributionControl: interactive ? { compact: true } : false,
    });
    if (interactive) {
      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    }

    const markerElement = document.createElement("div");
    markerElement.innerHTML = HOME_MARKER_HTML;
    markerElement.setAttribute("role", "img");
    markerElement.setAttribute("aria-label", label);
    new Marker({ element: markerElement }).setLngLat([longitude, latitude]).addTo(map);

    // Shops, gyms, cafes and so on, shown when zoomed in (full-screen map only).
    let active = true;
    if (labels) {
      const colors = dark ? PALETTE.dark : PALETTE.light;
      map.once("load", () => {
        void addPoiIcons(map).then(() => {
          if (!active) return;
          for (const layer of poiLayers("osm", FONT, { icon: colors.poi, label: colors.label, halo: colors.labelHalo })) {
            map.addLayer(layer);
          }
        }).catch(() => {
          // Without the icons the map still works; it just shows no places.
        });
      });
    }

    // The container can change size (opening full screen, rotating a phone).
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container);
    liveMapRef.current = map;
    map.once("load", () => {
      if (active) setMap(map);
    });

    return () => {
      active = false;
      liveMapRef.current = null;
      setMap(null);
      observer.disconnect();
      map.remove();
    };
  }, [latitude, longitude, label, zoom, interactive, dark, labels]);

  // Route to the chosen place: a blue line on a thin outline, a marker at the end, and the view fitted to it.
  useEffect(() => {
    // Skip a map that was just removed; the new one triggers this again once it has loaded.
    if (!map || liveMapRef.current !== map) return;
    const colors = dark ? PALETTE.dark : PALETTE.light;
    const data: Feature<LineString> = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: route?.coordinates ?? [] },
    };
    const source = map.getSource(ROUTE_SOURCE) as GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
    } else {
      map.addSource(ROUTE_SOURCE, { type: "geojson", data });
      const below = map.getLayer("road-label") ? "road-label" : undefined;
      map.addLayer(
        {
          id: "route-outline",
          type: "line",
          source: ROUTE_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": colors.background, "line-width": 9 },
        },
        below,
      );
      map.addLayer(
        {
          id: "route-line",
          type: "line",
          source: ROUTE_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": colors.route, "line-width": 5 },
        },
        below,
      );
    }

    if (!route) return;
    const element = document.createElement("div");
    element.innerHTML = `<span class="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-background shadow-lg ring-4 ring-foreground/15">${route.iconSvg}</span>`;
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", route.label);
    const marker = new Marker({ element }).setLngLat(route.destination).addTo(map);

    const bounds = new LngLatBounds([longitude, latitude], [longitude, latitude]);
    for (const point of route.coordinates) bounds.extend(point);
    bounds.extend(route.destination);
    const narrow = map.getContainer().clientWidth < 640;
    map.fitBounds(bounds, {
      padding: narrow ? { top: 60, right: 40, bottom: 300, left: 40 } : { top: 80, right: 80, bottom: 80, left: 380 },
      maxZoom: 16,
      duration: 800,
    });

    return () => {
      marker.remove();
    };
  }, [map, route, dark, latitude, longitude]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={label}
      className={cn("h-full w-full bg-background", className)}
    />
  );
}
