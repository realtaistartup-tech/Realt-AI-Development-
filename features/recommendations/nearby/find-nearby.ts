import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

import { matchesCategory, type NearbyCategory, type PersonalPlace, type TravelMode } from "./categories";

/**
 * Finds the nearest place in each category around a home, then the route
 * there.
 *
 * Places come from the same OpenFreeMap vector tiles the map draws: tiles are
 * read ring by ring outwards from the home until the nearest place in every
 * category is certain (or the search radius runs out). Kinds of places the
 * tiles lack (gyms) are then searched on the public Overpass API, which is
 * slower and sometimes down. Routes come from the public OSRM servers at
 * routing.openstreetmap.de (car, bike, foot).
 * All are free; switch to a places API with an SLA (e.g. Geoapify) and own or
 * paid routing before launch.
 */

const TILE_SOURCE = "https://tiles.openfreemap.org/planet";
const ZOOM = 14;
/** Rings of tiles around the home's tile: 3 rings ≈ 7×7 tiles ≈ 8 km each way in Sweden. */
const MAX_RINGS = 3;
const OVERPASS_SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const OVERPASS_TIMEOUT_MS = 15000;
/** Nominatim (OpenStreetMap's own address search): at most one request per second. */
const GEOCODER = "https://nominatim.openstreetmap.org/search";
const GEOCODE_GAP_MS = 1100;
/** Prefer matches within about this many degrees of the home, without excluding farther ones. */
const GEOCODE_BIAS_DEGREES = 0.5;
const ROUTERS: Record<TravelMode, string> = {
  car: "https://routing.openstreetmap.de/routed-car",
  bike: "https://routing.openstreetmap.de/routed-bike",
  foot: "https://routing.openstreetmap.de/routed-foot",
};

export type LngLat = [number, number];

export interface NearbyPlace {
  /** The category id, or "work" / "people-0", "people-1"… for the person's own addresses. */
  id: string;
  category: NearbyCategory;
  /** The person's own name for the place ("Mamma"), or empty. */
  label: string;
  /** Empty when the place has no name in OpenStreetMap. */
  name: string;
  position: LngLat;
  /** Straight-line distance, used to find the nearest. */
  straightKm: number;
  /** Along the route, when routing worked. */
  routeKm: number | null;
  routeMinutes: number | null;
  route: LngLat[] | null;
}

export interface NearbyResult {
  places: NearbyPlace[];
  /** Categories with nothing inside the search radius. */
  missing: NearbyCategory[];
  searchRadiusKm: number;
}

interface TilePlace {
  placeClass: string;
  placeSubclass: string;
  name: string;
  position: LngLat;
}

let tileTemplate: Promise<string> | null = null;

function getTileTemplate(signal: AbortSignal): Promise<string> {
  tileTemplate ??= fetch(TILE_SOURCE, { signal })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Tile index failed: ${response.status}`);
      const index = (await response.json()) as { tiles?: string[] };
      const template = index.tiles?.[0];
      if (!template) throw new Error("Tile index has no tile URL");
      return template;
    })
    .catch((error: unknown) => {
      tileTemplate = null;
      throw error;
    });
  return tileTemplate;
}

function toTile([longitude, latitude]: LngLat): { x: number; y: number } {
  const n = 2 ** ZOOM;
  const rad = (latitude * Math.PI) / 180;
  return {
    x: ((longitude + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  };
}

function fromTile(x: number, y: number): LngLat {
  const n = 2 ** ZOOM;
  const longitude = (x / n) * 360 - 180;
  const latitude = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return [longitude, latitude];
}

export function distanceKm([lon1, lat1]: LngLat, [lon2, lat2]: LngLat): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Width of one tile in km at this latitude. */
function tileWidthKm(latitude: number): number {
  return (40075 * Math.cos((latitude * Math.PI) / 180)) / 2 ** ZOOM;
}

async function readTile(template: string, x: number, y: number, signal: AbortSignal): Promise<TilePlace[]> {
  const url = template.replace("{z}", String(ZOOM)).replace("{x}", String(x)).replace("{y}", String(y));
  const response = await fetch(url, { signal });
  if (!response.ok) return [];
  const tile = new VectorTile(new PbfReader(await response.arrayBuffer()));
  const layer = tile.layers.poi;
  if (!layer) return [];

  const places: TilePlace[] = [];
  for (let i = 0; i < layer.length; i += 1) {
    const feature = layer.feature(i);
    if (feature.type !== 1) continue;
    const point = feature.loadGeometry()[0]?.[0];
    if (!point) continue;
    const { class: placeClass, subclass: placeSubclass, name } = feature.properties;
    places.push({
      placeClass: String(placeClass ?? ""),
      placeSubclass: String(placeSubclass ?? ""),
      name: typeof name === "string" ? name : "",
      position: fromTile(x + point.x / layer.extent, y + point.y / layer.extent),
    });
  }
  return places;
}

/** Tiles exactly `ring` steps away from the centre tile (the outline of a square). */
function ringTiles(centerX: number, centerY: number, ring: number): { x: number; y: number }[] {
  if (ring === 0) return [{ x: centerX, y: centerY }];
  const tiles: { x: number; y: number }[] = [];
  for (let dx = -ring; dx <= ring; dx += 1) {
    for (let dy = -ring; dy <= ring; dy += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) tiles.push({ x: centerX + dx, y: centerY + dy });
    }
  }
  return tiles;
}

async function findNearestPlaces(
  home: LngLat,
  categories: NearbyCategory[],
  signal: AbortSignal,
): Promise<{ nearest: Map<NearbyCategory, TilePlace & { km: number }>; radiusKm: number }> {
  const template = await getTileTemplate(signal);
  const { x, y } = toTile(home);
  const centerX = Math.floor(x);
  const centerY = Math.floor(y);
  const widthKm = tileWidthKm(home[1]);
  const nearest = new Map<NearbyCategory, TilePlace & { km: number }>();

  for (let ring = 0; ring <= MAX_RINGS; ring += 1) {
    const tiles = await Promise.all(ringTiles(centerX, centerY, ring).map((tile) => readTile(template, tile.x, tile.y, signal)));
    for (const place of tiles.flat()) {
      for (const category of categories) {
        if (!matchesCategory(category, place.placeClass, place.placeSubclass, place.name)) continue;
        const km = distanceKm(home, place.position);
        const best = nearest.get(category);
        if (!best || km < best.km) nearest.set(category, { ...place, km });
      }
    }
    // Anything not yet read is at least `ring` tile widths away, so a find closer than that is final.
    const settled = categories.every((category) => {
      const best = nearest.get(category);
      return best !== undefined && best.km <= ring * widthKm;
    });
    if (settled) break;
  }
  return { nearest, radiusKm: Math.round(MAX_RINGS * widthKm) };
}

interface OsrmResponse {
  routes?: { distance: number; duration: number; geometry: { coordinates: LngLat[] } }[];
}

async function routeTo(
  mode: TravelMode,
  from: LngLat,
  to: LngLat,
  signal: AbortSignal,
): Promise<{ km: number; minutes: number; coordinates: LngLat[] } | null> {
  const url = `${ROUTERS[mode]}/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`;
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const best = ((await response.json()) as OsrmResponse).routes?.[0];
    if (!best) return null;
    return { km: best.distance / 1000, minutes: best.duration / 60, coordinates: best.geometry.coordinates };
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}

async function toPlace(
  id: string,
  category: NearbyCategory,
  label: string,
  name: string,
  position: LngLat,
  home: LngLat,
  mode: TravelMode,
  signal: AbortSignal,
): Promise<NearbyPlace> {
  const route = await routeTo(mode, home, position, signal);
  return {
    id,
    category,
    label,
    name,
    position,
    straightKm: distanceKm(home, position),
    routeKm: route?.km ?? null,
    routeMinutes: route?.minutes ?? null,
    route: route?.coordinates ?? null,
  };
}

export function sortByDistance(places: NearbyPlace[]): NearbyPlace[] {
  return [...places].sort((a, b) => (a.routeKm ?? a.straightKm) - (b.routeKm ?? b.straightKm));
}

/** Nearest place per category from the map tiles, with routes. Fast. */
export async function findNearby(
  home: LngLat,
  categories: NearbyCategory[],
  mode: TravelMode,
  signal: AbortSignal,
): Promise<NearbyResult> {
  const { nearest, radiusKm } = await findNearestPlaces(home, categories, signal);
  const places = await Promise.all(
    [...nearest.entries()].map(([category, place]) => toPlace(category.id, category, "", place.name, place.position, home, mode, signal)),
  );
  return {
    places: sortByDistance(places),
    missing: categories.filter((category) => !nearest.has(category)),
    searchRadiusKm: radiusKm,
  };
}

interface OverpassResponse {
  elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[];
}

async function queryOverpass(query: string, signal: AbortSignal): Promise<OverpassResponse | null> {
  for (const server of OVERPASS_SERVERS) {
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener("abort", stop);
    const timer = setTimeout(stop, OVERPASS_TIMEOUT_MS);
    try {
      const response = await fetch(server, {
        method: "POST",
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (response.ok) return (await response.json()) as OverpassResponse;
    } catch {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  }
  return null;
}

/**
 * Searches OpenStreetMap online for categories the tiles lack (see
 * `NearbyCategory.osmTag`). Returns null when Overpass can't be reached.
 */
export async function findOnline(
  home: LngLat,
  categories: NearbyCategory[],
  mode: TravelMode,
  radiusKm: number,
  signal: AbortSignal,
): Promise<NearbyPlace[] | null> {
  const searchable = categories.filter((category) => category.osmTag);
  if (searchable.length === 0) return [];
  const radius = Math.round(radiusKm * 1000);
  const parts = searchable
    .map((category) => `nwr["${category.osmTag?.[0]}"="${category.osmTag?.[1]}"](around:${radius},${home[1]},${home[0]});`)
    .join("");
  const response = await queryOverpass(`[out:json][timeout:15];(${parts});out center tags;`, signal);
  if (!response) return null;

  const nearest = new Map<NearbyCategory, { name: string; position: LngLat; km: number }>();
  for (const element of response.elements ?? []) {
    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;
    if (latitude === undefined || longitude === undefined) continue;
    const position: LngLat = [longitude, latitude];
    const km = distanceKm(home, position);
    for (const category of searchable) {
      const [key, value] = category.osmTag ?? ["", ""];
      if (element.tags?.[key] !== value) continue;
      if (category.excludeNames && element.tags?.name && category.excludeNames.test(element.tags.name)) continue;
      const best = nearest.get(category);
      if (!best || km < best.km) nearest.set(category, { name: element.tags?.name ?? "", position, km });
    }
  }
  return Promise.all(
    [...nearest.entries()].map(([category, place]) => toPlace(category.id, category, "", place.name, place.position, home, mode, signal)),
  );
}

let lastGeocodeAt = 0;

interface NominatimResult {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
}

/** Looks up one address typed by the person, preferring matches near the home. */
async function geocode(query: string, near: LngLat, signal: AbortSignal): Promise<{ name: string; position: LngLat } | null> {
  const wait = lastGeocodeAt + GEOCODE_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  lastGeocodeAt = Date.now();

  const [lon, lat] = near;
  const d = GEOCODE_BIAS_DEGREES;
  const viewbox = [lon - d * 1.8, lat + d, lon + d * 1.8, lat - d].join(",");
  const url = `${GEOCODER}?format=jsonv2&limit=1&q=${encodeURIComponent(query)}&viewbox=${viewbox}`;
  const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) return null;
  const best = ((await response.json()) as NominatimResult[])[0];
  if (!best) return null;
  return {
    name: best.name || best.display_name?.split(",")[0] || query,
    position: [Number(best.lon), Number(best.lat)],
  };
}

/** Finds one of the person's own addresses and the route there; null when the address isn't found. */
export async function findPersonalPlace(
  place: PersonalPlace,
  home: LngLat,
  mode: TravelMode,
  signal: AbortSignal,
): Promise<NearbyPlace | null> {
  const found = await geocode(place.query, home, signal);
  if (!found) return null;
  return toPlace(place.id, place.category, place.label, place.query, found.position, home, mode, signal);
}
