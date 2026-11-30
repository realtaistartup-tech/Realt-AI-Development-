import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BusFront,
  Coffee,
  Dumbbell,
  GraduationCap,
  Pill,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  TrainFront,
  Trees,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { LayerSpecification, Map as MapLibreMap } from "maplibre-gl";

import { placeName } from "./map-borders";

/**
 * Places shown on the map when zoomed in, like Google or Apple Maps:
 * grocery stores, shops, gyms, cafes and so on. Each category gets a Lucide
 * icon (the same icon set as the rest of Realt AI), white in a colored circle.
 *
 * The categories come from the OpenMapTiles "poi" layer: `class` is the broad
 * kind of place, `subclass` the exact OpenStreetMap tag.
 */

const GROCERY_SUBCLASSES = ["supermarket", "convenience", "greengrocer"];
const GYM_SUBCLASSES = ["fitness_centre", "sports_centre"];
const PHARMACY_SUBCLASSES = ["pharmacy", "chemist"];

const GROCERY_CLASSES = ["grocery"];
const SHOP_CLASSES = ["shop", "clothing_store"];
const CAFE_CLASSES = ["cafe", "bakery", "ice_cream"];
const FOOD_CLASSES = ["restaurant", "fast_food", "bar", "beer"];
const HEALTH_CLASSES = ["hospital", "doctors", "dentist"];
const SCHOOL_CLASSES = ["school", "college", "library"];
const BUS_CLASSES = ["bus"];
const TRAIN_CLASSES = ["railway"];
const PARK_CLASSES = ["park"];

const ALL_SUBCLASSES = [...GROCERY_SUBCLASSES, ...GYM_SUBCLASSES, ...PHARMACY_SUBCLASSES];
const ALL_CLASSES = [
  ...GROCERY_CLASSES,
  ...SHOP_CLASSES,
  ...CAFE_CLASSES,
  ...FOOD_CLASSES,
  ...HEALTH_CLASSES,
  ...SCHOOL_CLASSES,
  ...BUS_CLASSES,
  ...TRAIN_CLASSES,
  ...PARK_CLASSES,
];

/**
 * Map image id → icon and circle color, like Apple Maps: orange for food,
 * yellow for shopping, red for health, blue for transport, green for parks.
 */
const POI_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  "poi-grocery": { icon: ShoppingCart, color: "#ff9f0a" },
  "poi-shop": { icon: ShoppingBag, color: "#f5b800" },
  "poi-gym": { icon: Dumbbell, color: "#32ade6" },
  "poi-cafe": { icon: Coffee, color: "#ff9f0a" },
  "poi-food": { icon: Utensils, color: "#ff9f0a" },
  "poi-pharmacy": { icon: Pill, color: "#ff453a" },
  "poi-health": { icon: Stethoscope, color: "#ff453a" },
  "poi-school": { icon: GraduationCap, color: "#a2845e" },
  "poi-bus": { icon: BusFront, color: "#0a84ff" },
  "poi-train": { icon: TrainFront, color: "#0a84ff" },
  "poi-park": { icon: Trees, color: "#30d158" },
};
/** The white icon inside the colored circle, in px of the 48 px image. */
const ICON_INSET = 12;
const ICON_INNER = 24;

/** Icons are drawn at 2x for sharp edges on high-density screens. */
const ICON_PIXELS = 48;
const ICON_PIXEL_RATIO = 2;

/** Renders a Lucide icon to SVG markup, for use outside React (map images and markers). */
export function iconSvg(icon: LucideIcon, size = ICON_PIXELS, color = "#ffffff", strokeWidth = 2.5): string {
  return renderToStaticMarkup(createElement(icon, { size, color, strokeWidth }));
}

async function rasterize(svg: string): Promise<ImageData> {
  const image = new Image(ICON_PIXELS, ICON_PIXELS);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = ICON_PIXELS;
  canvas.height = ICON_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  context.drawImage(image, 0, 0, ICON_PIXELS, ICON_PIXELS);
  return context.getImageData(0, 0, ICON_PIXELS, ICON_PIXELS);
}

/** A colored circle with a thin white ring and the white icon in the middle. */
function circleIconSvg(icon: LucideIcon, color: string): string {
  const inner = iconSvg(icon, ICON_INNER, "#ffffff", 2.25).replace("<svg ", `<svg x="${ICON_INSET}" y="${ICON_INSET}" `);
  const r = ICON_PIXELS / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_PIXELS}" height="${ICON_PIXELS}" viewBox="0 0 ${ICON_PIXELS} ${ICON_PIXELS}"><circle cx="${r}" cy="${r}" r="${r - 2}" fill="${color}" stroke="#ffffff" stroke-width="2"/>${inner}</svg>`;
}

/** Adds the colored place icons to the map. */
export async function addPoiIcons(map: MapLibreMap): Promise<void> {
  await Promise.all(
    Object.entries(POI_ICONS).map(async ([id, { icon, color }]) => {
      if (map.hasImage(id)) return;
      const data = await rasterize(circleIconSvg(icon, color));
      if (!map.hasImage(id)) map.addImage(id, data, { pixelRatio: ICON_PIXEL_RATIO });
    }),
  );
}

type SymbolLayer = Extract<LayerSpecification, { type: "symbol" }>;

function placeFilter(rank: "major" | "minor"): SymbolLayer["filter"] {
  return [
    "all",
    [
      "any",
      ["match", ["get", "subclass"], ALL_SUBCLASSES, true, false],
      ["match", ["get", "class"], ALL_CLASSES, true, false],
    ],
    rank === "major" ? ["<", ["get", "rank"], 7] : [">=", ["get", "rank"], 7],
  ];
}

export interface PoiColors {
  label: string;
  halo: string;
}

/**
 * Two layers: well-known places from zoom 15, the rest from zoom 16 (lower
 * `rank` = more important), so the map doesn't get crowded.
 */
export function poiLayers(source: string, font: string[], colors: PoiColors, language: string): SymbolLayer[] {
  const base: Omit<SymbolLayer, "id"> = {
    type: "symbol",
    source,
    "source-layer": "poi",
    layout: {
      "icon-image": [
        "match",
        ["get", "subclass"],
        GROCERY_SUBCLASSES,
        "poi-grocery",
        GYM_SUBCLASSES,
        "poi-gym",
        PHARMACY_SUBCLASSES,
        "poi-pharmacy",
        [
          "match",
          ["get", "class"],
          GROCERY_CLASSES,
          "poi-grocery",
          SHOP_CLASSES,
          "poi-shop",
          CAFE_CLASSES,
          "poi-cafe",
          FOOD_CLASSES,
          "poi-food",
          HEALTH_CLASSES,
          "poi-health",
          SCHOOL_CLASSES,
          "poi-school",
          BUS_CLASSES,
          "poi-bus",
          TRAIN_CLASSES,
          "poi-train",
          PARK_CLASSES,
          "poi-park",
          "",
        ],
      ],
      "icon-size": 0.85,
      "text-field": placeName(language),
      "text-font": font,
      "text-size": 11,
      "text-anchor": "top",
      "text-offset": [0, 1.1],
      "text-max-width": 8,
      "text-optional": true,
      "symbol-sort-key": ["get", "rank"],
    },
    paint: {
      "text-color": colors.label,
      "text-halo-color": colors.halo,
      "text-halo-width": 1.5,
    },
  };

  return [
    { ...base, id: "poi-major", minzoom: 15, filter: placeFilter("major") },
    { ...base, id: "poi-minor", minzoom: 16, filter: placeFilter("minor") },
  ];
}
