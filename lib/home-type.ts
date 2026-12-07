/** The kinds of home a client can ask for and an agency can mark its homes as. */
export const HOME_TYPES = ["house", "apartment", "townhouse"] as const;
export type HomeType = (typeof HOME_TYPES)[number];

const APARTMENT = /lägenhet|bostadsrätt|apartment|\bflat\b|condo/i;
const TOWNHOUSE = /radhus|parhus|kedjehus|townhouse|terraced/i;
const HOUSE = /\bhus\b|villa|house|enplans|fritidshus/i;

/**
 * Reads the chat answer to "what kind of home?" ("Ett hus", "En lägenhet",
 * "Ett radhus", "Öppen för allt"). Only one clear kind counts; an open answer
 * or several kinds give undefined, and then no home is left out.
 */
export function homeTypeFromAnswer(answer: string | undefined): HomeType | undefined {
  if (!answer) return undefined;
  const townhouse = TOWNHOUSE.test(answer);
  // "radhus" contains "hus": only look for a house in what is left.
  const house = HOUSE.test(answer.replace(new RegExp(TOWNHOUSE.source, "gi"), ""));
  const found = [
    APARTMENT.test(answer) ? "apartment" : null,
    townhouse ? "townhouse" : null,
    house ? "house" : null,
  ].filter((kind): kind is HomeType => kind !== null);
  return found.length === 1 ? found[0] : undefined;
}

/** Buyer checks that only concern a tenant-owned flat (the association's finances and fees). */
const APARTMENT_ONLY_CHECKS = new Set(["checkBuy1", "checkBuy2"]);
/** Buyer checks that only concern a house (an independent inspection). */
const HOUSE_ONLY_CHECKS = new Set(["checkBuy3"]);

/** Leaves out the checklist points that do not fit the kind of home asked for. */
export function checksForHomeType<T extends string>(keys: readonly T[], homeType: HomeType | undefined): T[] {
  return keys.filter(
    (key) => !(homeType === "house" && APARTMENT_ONLY_CHECKS.has(key)) && !(homeType === "apartment" && HOUSE_ONLY_CHECKS.has(key)),
  );
}

/**
 * Some conflicts do not concern every client: someone buying a house has no
 * association or landlord who can say no to pets.
 */
export function conflictApplies(conflictId: string, homeType: HomeType | undefined, tenure: "rent" | "buy" | undefined): boolean {
  if (conflictId === "pets-vs-rental-restrictions") return !(tenure === "buy" && homeType === "house");
  return true;
}
