import type { Property } from "@/types";

/** How far from the named place the person wants to look (chosen in the chat). */
export type SearchScope = "only" | "nearby" | "wider";

/** Filler words in a place answer that never name a place. */
const STOP_WORDS = new Set([
  "and", "around", "area", "central", "centre", "center", "city", "in", "near", "of", "the", "town",
  "centrala", "centralt", "i", "kommun", "nära", "och", "omnejd", "området", "område", "runt", "stad", "vid",
]);

function normalize(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase("sv");
}

/** "Nacka near Stockholm" -> ["nacka", "stockholm"]. */
export function placeTokens(place: string): string[] {
  return normalize(place)
    .split(/[^a-zåäöéüæø]+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

/**
 * Whether a home lies in the place the person asked for. "Only" means every
 * named place must match (Nacka AND Stockholm); "nearby" and "wider" accept a
 * home in any of them, so a search for Nacka near Stockholm also shows the
 * rest of Stockholm. An empty place matches everything.
 */
export function matchesPlace(property: Property, place: string | undefined, scope: SearchScope | undefined): boolean {
  const tokens = placeTokens(place ?? "");
  if (tokens.length === 0) return true;
  const haystack = normalize(`${property.address}, ${property.city}`);
  const hits = tokens.filter((token) => haystack.includes(token));
  return scope === "only" ? hits.length === tokens.length : hits.length > 0;
}
