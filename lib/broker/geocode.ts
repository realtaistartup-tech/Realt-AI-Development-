/**
 * Finds where an agency's home is, so the report's map can start there.
 * Uses OpenStreetMap's Nominatim (free; at most about one request a second,
 * and it asks every app to identify itself). Agencies save homes rarely, so
 * looking up on save stays well within that.
 *
 * A pin in the wrong town is worse than no pin, so a result only counts when
 * it lies in the town or district the agency wrote.
 */
const GEOCODER = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "RealtAI/1.0 (+https://realtai.se)";
const TIMEOUT_MS = 6000;
/** Address parts that name a town or a part of one (not the county or region). */
const PLACE_FIELDS = ["city", "town", "village", "hamlet", "municipality", "suburb", "city_district", "borough", "quarter", "neighbourhood"];

export type Coordinates = { latitude: number; longitude: number };

type Result = { lat?: string; lon?: string; address?: Record<string, string> };

function clean(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase("sv");
}

/** True when one of the result's town or district names contains the town or district we asked for. */
function inRightPlace(result: Result, places: string[]): boolean {
  const names = PLACE_FIELDS.map((field) => result.address?.[field]).filter((name): name is string => Boolean(name)).map(clean);
  return places.some((place) => names.some((name) => name.includes(place)));
}

async function search(query: string, places: string[]): Promise<Coordinates | null> {
  const url = `${GEOCODER}?${new URLSearchParams({ q: query, format: "jsonv2", limit: "5", countrycodes: "se", addressdetails: "1" })}`;
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "sv" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const results = (await response.json()) as Result[];
  const match = results.find((result) => inRightPlace(result, places));
  const latitude = Number(match?.lat);
  const longitude = Number(match?.lon);
  return match && Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

/** The home's position, or null when the address can't be found in that town. Never throws. */
export async function geocodeListing(address: string, area: string, city: string): Promise<Coordinates | null> {
  const places = [area, city].map(clean).filter(Boolean);
  const attempts = [
    [address, area, city],
    [address, city],
  ].map((parts) => parts.filter((part) => part.trim()).join(", "));
  try {
    for (const query of [...new Set(attempts)]) {
      const found = await search(query, places);
      if (found) return found;
    }
  } catch {
    // A slow or unavailable geocoder must never stop the agency from saving.
  }
  return null;
}
