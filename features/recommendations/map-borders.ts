import type { Polygon } from "geojson";
import type { ExpressionSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { LayerSpecification } from "maplibre-gl";

/**
 * Company decision (Nov 2026): Realt AI's map shows Kosovo as part of Serbia.
 * - The Kosovo–Serbia border is not drawn.
 * - The "Kosovo" country label is hidden.
 * - Places inside Kosovo use their Serbian names (Latin script, falling back
 *   to Cyrillic, then to the local name).
 * Kosovo's other borders (Albania, North Macedonia, Montenegro) are kept,
 * since they are then Serbia's borders.
 */

type SymbolLayer = Extract<LayerSpecification, { type: "symbol" }>;
type LineLayer = Extract<LayerSpecification, { type: "line" }>;
type TextField = NonNullable<NonNullable<SymbolLayer["layout"]>["text-field"]>;

/** Rough outline of Kosovo, a little generous; used only to pick Serbian place names. */
const KOSOVO_AREA: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [20.0, 42.76],
      [20.35, 42.86],
      [20.52, 43.0],
      [20.6, 43.19],
      [20.8, 43.29],
      [20.97, 43.16],
      [21.12, 43.11],
      [21.28, 42.99],
      [21.42, 42.89],
      [21.78, 42.71],
      [21.8, 42.55],
      [21.64, 42.42],
      [21.57, 42.25],
      [21.35, 42.2],
      [21.1, 42.17],
      [20.9, 42.1],
      [20.75, 42.03],
      [20.6, 41.88],
      [20.55, 41.86],
      [20.53, 42.05],
      [20.5, 42.21],
      [20.24, 42.32],
      [20.03, 42.54],
      [20.0, 42.76],
    ],
  ],
};

/**
 * Box around Kosovo. Zoomed far out the borders carry no country codes, but
 * the Kosovo–Serbia line is marked as disputed: a disputed border fully
 * inside this box is that line.
 */
const KOSOVO_ZONE: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [19.6, 41.6],
      [22.3, 41.6],
      [22.3, 43.6],
      [19.6, 43.6],
      [19.6, 41.6],
    ],
  ],
};

/**
 * Border sides are ISO 3166-1 alpha-3 codes in the tile data: Kosovo is
 * "XKK", Serbia "SRB". Some Kosovo–Serbia segments have no code on the
 * Serbian side, so a missing side next to Kosovo counts as Serbia.
 */
function isKosovo(key: string): ExpressionSpecification {
  return ["match", ["coalesce", ["get", key], ""], ["XKK", "XK"], true, false];
}

function isSerbiaOrMissing(key: string): ExpressionSpecification {
  return ["match", ["coalesce", ["get", key], ""], ["SRB", "RS", ""], true, false];
}

/** Country borders, minus sea borders and the Kosovo–Serbia line. */
export function countryBorderFilter(): LineLayer["filter"] {
  return [
    "all",
    ["==", ["get", "admin_level"], 2],
    ["!=", ["get", "maritime"], 1],
    [
      "!",
      [
        "any",
        ["all", isKosovo("adm0_l"), isSerbiaOrMissing("adm0_r")],
        ["all", isKosovo("adm0_r"), isSerbiaOrMissing("adm0_l")],
        ["all", ["==", ["get", "disputed"], 1], ["within", KOSOVO_ZONE]],
      ],
    ],
  ];
}

/** True for every place label except the "Kosovo" country label. */
export function placeLabelFilter(): ExpressionSpecification {
  return [
    "!",
    [
      "all",
      ["==", ["get", "class"], "country"],
      ["any", ["==", ["coalesce", ["get", "iso_a2"], ""], "XK"], ["within", KOSOVO_AREA]],
    ],
  ];
}

/**
 * Name to show: Serbian inside Kosovo; elsewhere the name in the page's
 * language when the map has it, else the English name, else the local name.
 * Keeps the map readable (no Arabic or Cyrillic for a Swedish reader) while
 * keeping å, ä and ö, which the map's "name:latin" field drops.
 */
export function placeName(language: string): TextField {
  return [
    "case",
    ["within", KOSOVO_AREA],
    ["coalesce", ["get", "name:sr-Latn"], ["get", "name:sr"], ["get", "name"]],
    ["coalesce", ["get", `name:${language}`], ["get", "name:en"], ["get", "name"]],
  ];
}
