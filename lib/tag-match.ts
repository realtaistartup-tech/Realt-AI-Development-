/**
 * Homes describe features and areas with fixed English keys ("garden",
 * "family-friendly"), while a person's wishes can come in Swedish or in
 * other words ("trädgård", "familjevänligt", "tyst läge"). Every comparison
 * goes through canonicalTag so the two meet.
 */
const SYNONYMS: Record<string, readonly string[]> = {
  garden: ["trädgård", "egen trädgård", "tomt"],
  parking: ["parkering", "parkeringsplats", "p-plats", "egen parkering"],
  garage: ["garage"],
  balcony: ["balkong"],
  elevator: ["hiss", "lift"],
  dishwasher: ["diskmaskin"],
  "washing machine": ["tvättmaskin", "tvättmaskin i bostaden", "washer"],
  "storage unit": ["förråd", "gott om förvaring", "storage", "förvaring"],
  fireplace: ["kamin", "öppen spis", "kakelugn", "braskamin", "kamin/öppen spis"],
  gym: ["gym"],
  quiet: ["lugnt", "lugn", "tyst", "tyst läge", "tyst gata", "lugnt område", "lugnt och grönt", "tryggt och lugnt"],
  "family-friendly": ["familjevänligt", "familjevänlig", "family friendly"],
  nature: ["nära natur", "natur", "near nature", "nära natur och hav", "nära naturen"],
  "near-parks": ["nära parker", "parker", "near parks", "nära park"],
  "city-center": ["centralt", "city center", "city centre", "central", "livligt, centralt"],
  urban: ["stadsliv", "urbant"],
  suburban: ["förort"],
  walkable: ["gångavstånd", "nära till det mesta", "gångavstånd till det mesta"],
  nightlife: ["nöjesliv"],
  "pet-friendly": ["husdjur", "djurvänligt", "djurvänlig", "hund", "katt", "pets", "pet friendly", "pet"],
};

const LOOKUP = new Map<string, string>();
for (const [canonical, words] of Object.entries(SYNONYMS)) {
  LOOKUP.set(canonical, canonical);
  for (const word of words) LOOKUP.set(word, canonical);
}

/** Lowercased, trimmed, and mapped to the shared key when it is a known feature or area word. */
export function canonicalTag(value: string): string {
  const cleaned = value.normalize("NFC").trim().toLocaleLowerCase("sv").replace(/\s+/g, " ");
  return LOOKUP.get(cleaned) ?? cleaned;
}

/** Features that come with another one: a garage or a carport is also a parking space. */
const IMPLIED: Record<string, readonly string[]> = {
  garage: ["parking"],
  carport: ["parking"],
};

/** A home's features in canonical form, plus what they imply (garage → parking). */
export function canonicalTagsWithImplied(tags: readonly string[]): string[] {
  const canonical = tags.map(canonicalTag);
  return [...new Set([...canonical, ...canonical.flatMap((tag) => IMPLIED[tag] ?? [])])];
}
