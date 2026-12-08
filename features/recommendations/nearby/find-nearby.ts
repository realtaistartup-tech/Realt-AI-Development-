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
const OVERPASS_SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const OVERPASS_TIMEOUT_MS = 20000;
/** Answers already fetched this visit, so moving back and forth on the map does not search again. */
const overpassCache = new Map<string, OverpassResponse>();
/** Give up on a route after this long and show an estimate instead. */
const ROUTE_TIMEOUT_MS = 6000;
/** At most this many route requests at once, so the free servers don't turn us away. */
const MAX_PARALLEL_ROUTES = 3;
/** Roads are rarely straight: estimated route length = straight line × this. */
const DETOUR_FACTOR = 1.3;
/** Average speeds for estimates, km/h. */
const ESTIMATE_SPEED_KMH: Record<TravelMode, number> = { foot: 5, bike: 15, car: 40 };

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
  /** Along the route, or estimated from the straight line when routing didn't answer. */
  routeKm: number;
  routeMinutes: number;
  /** True when km and minutes are estimates (no route from the routing server). */
  estimated: boolean;
  /** The route's line, or null when estimated. */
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

type Route = { km: number; minutes: number; coordinates: LngLat[] };

/** Routes already worked out this visit (by mode and both ends). */
const routeCache = new Map<string, Route>();
let routesRunning = 0;
const routeQueue: (() => void)[] = [];

async function withRouteSlot<T>(task: () => Promise<T>): Promise<T> {
  if (routesRunning >= MAX_PARALLEL_ROUTES) await new Promise<void>((resolve) => routeQueue.push(resolve));
  routesRunning += 1;
  try {
    return await task();
  } finally {
    routesRunning -= 1;
    routeQueue.shift()?.();
  }
}

async function routeTo(mode: TravelMode, from: LngLat, to: LngLat, signal: AbortSignal): Promise<Route | null> {
  const key = `${mode}|${from.join(",")}|${to.join(",")}`;
  const cached = routeCache.get(key);
  if (cached) return cached;

  return withRouteSlot(async () => {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener("abort", stop);
    const timer = setTimeout(stop, ROUTE_TIMEOUT_MS);
    const url = `${ROUTERS[mode]}/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`;
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return null;
      const best = ((await response.json()) as OsrmResponse).routes?.[0];
      if (!best) return null;
      const route = { km: best.distance / 1000, minutes: best.duration / 60, coordinates: best.geometry.coordinates };
      routeCache.set(key, route);
      return route;
    } catch (error) {
      if (signal.aborted) throw error;
      return null;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  });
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
  const straightKm = distanceKm(home, position);
  const estimatedKm = straightKm * DETOUR_FACTOR;
  return {
    id,
    category,
    label,
    name,
    position,
    straightKm,
    routeKm: route?.km ?? estimatedKm,
    routeMinutes: route?.minutes ?? (estimatedKm / ESTIMATE_SPEED_KMH[mode]) * 60,
    estimated: !route,
    route: route?.coordinates ?? null,
  };
}

export function sortByDistance(places: NearbyPlace[]): NearbyPlace[] {
  return [...places].sort((a, b) => a.routeKm - b.routeKm);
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

/** Asks one server. Busy servers often answer 200 with an HTML error page, so only real JSON counts. */
async function askOverpassServer(server: string, query: string, signal: AbortSignal): Promise<OverpassResponse | null> {
  try {
    const response = await fetch(server, {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      signal,
    });
    if (!response.ok) return null;
    const body = JSON.parse(await response.text()) as OverpassResponse;
    return Array.isArray(body.elements) ? body : null;
  } catch {
    return null;
  }
}

/** Asks all servers at once and keeps the first good answer. */
async function queryOverpass(query: string, signal: AbortSignal): Promise<OverpassResponse | null> {
  const cached = overpassCache.get(query);
  if (cached) return cached;
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener("abort", stop);
  const timer = setTimeout(stop, OVERPASS_TIMEOUT_MS);
  try {
    const answer = await new Promise<OverpassResponse | null>((resolve) => {
      let pending = OVERPASS_SERVERS.length;
      for (const server of OVERPASS_SERVERS) {
        void askOverpassServer(server, query, controller.signal).then((body) => {
          pending -= 1;
          if (body) resolve(body);
          else if (pending === 0) resolve(null);
        });
      }
    });
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    if (answer) overpassCache.set(query, answer);
    return answer;
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal.removeEventListener("abort", stop);
  }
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
/** Addresses already looked up this visit, so switching travel mode doesn't search again. */
const geocodeCache = new Map<string, { name: string; position: LngLat } | null>();

interface NominatimResult {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
}

/** Looks up one address typed by the person, preferring matches near the home. */
async function geocode(query: string, near: LngLat, signal: AbortSignal): Promise<{ name: string; position: LngLat } | null> {
  const cacheKey = `${query}|${near.join(",")}`;
  if (geocodeCache.has(cacheKey)) return geocodeCache.get(cacheKey) ?? null;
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
  const result = best
    ? { name: best.name || best.display_name?.split(",")[0] || query, position: [Number(best.lon), Number(best.lat)] as LngLat }
    : null;
  geocodeCache.set(cacheKey, result);
  return result;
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
