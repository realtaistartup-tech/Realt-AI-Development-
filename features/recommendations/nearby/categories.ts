import {
  BatteryCharging,
  Briefcase,
  BusFront,
  Dumbbell,
  Flag,
  Fuel,
  Hospital,
  MapPin,
  Mountain,
  Pill,
  ShoppingBag,
  ShoppingCart,
  SquareParking,
  Stethoscope,
  Trophy,
  Users,
  Waves,
  type LucideIcon,
} from "lucide-react";

/**
 * The kinds of places the map can find nearest to a home. Each one matches
 * OpenMapTiles "poi" features by `class` (broad kind) or `subclass` (exact
 * OpenStreetMap tag), and hobbies are picked from the person's own words in
 * the assistant chat via `keywords` (Swedish and English word starts).
 */
export type NearbyCategoryId =
  | "gym"
  | "padel"
  | "tennis"
  | "golf"
  | "swimming"
  | "climbing"
  | "football"
  | "grocery"
  | "pharmacy"
  | "healthcare"
  | "hospital"
  | "transit"
  | "mall"
  | "fuel"
  | "parking"
  | "charging"
  | "work"
  | "people"
  | "hobby";

/**
 * "mine": what the person chose (hobbies, work or school, family and friends).
 * "essential": what everyone needs day to day (food, pharmacy, care, transport).
 */
export type NearbyGroup = "mine" | "essential";

export interface NearbyCategory {
  id: NearbyCategoryId;
  group: NearbyGroup;
  icon: LucideIcon;
  classes: string[];
  subclasses: string[];
  keywords: string[];
  /**
   * OpenStreetMap tag to search online when the map tiles don't carry this
   * kind of place (gyms are missing from them entirely).
   */
  osmTag?: [key: string, value: string];
  /** Places whose name shows they are the wrong kind (an eye clinic tagged as a doctor). */
  excludeNames?: RegExp;
  /**
   * Places of another kind that still count when their name says so: a
   * vårdcentral that OpenStreetMap tags as a hospital is still a vårdcentral.
   */
  alsoWhenNamed?: { classes: string[]; subclasses: string[]; name: RegExp };
}

/** Specialist clinics OpenStreetMap often tags as "doctors" but which are no vårdcentral. */
const NOT_PRIMARY_CARE =
  /ögon|\beye|vision|\btand|dental|dentist|\bhud(?!iksvall)|derma|plastik|kiropraktor|naprapat|fysio|sjukgymnast|psykolog|psykiatri|terapi|veterinär|djur|\bvet\b|estetisk|skönhet|laser|fertilitet|\blabb?\b/i;
/** Units tagged as hospitals that are no emergency hospital for the public. */
const NOT_GENERAL_HOSPITAL =
  /palliativ|hospice|rehab|psykiatri|vårdhem|äldreboende|veterinär|djursjukhus|vårdcentral|hälsocentral|vårdcentrum|husläkar|närakut|health ?cent(?:re|er)/i;
/** Names that mark primary care (a vårdcentral), whatever OpenStreetMap tagged it as. */
const PRIMARY_CARE_NAME = /vårdcentral|hälsocentral|vårdcentrum|husläkar|health ?cent(?:re|er)/i;

const HOBBIES: NearbyCategory[] = [
  {
    id: "gym",
    group: "mine",
    icon: Dumbbell,
    classes: [],
    subclasses: ["fitness_centre", "gym"],
    keywords: ["gym", "fitness", "styrketräning", "träna", "träning", "crossfit", "workout"],
    osmTag: ["leisure", "fitness_centre"],
  },
  { id: "padel", group: "mine", icon: Trophy, classes: [], subclasses: ["padel"], keywords: ["padel"], osmTag: ["sport", "padel"] },
  { id: "tennis", group: "mine", icon: Trophy, classes: [], subclasses: ["tennis"], keywords: ["tennis"], osmTag: ["sport", "tennis"] },
  { id: "golf", group: "mine", icon: Flag, classes: ["golf"], subclasses: ["golf_course", "golf"], keywords: ["golf"] },
  {
    id: "swimming",
    group: "mine",
    icon: Waves,
    classes: [],
    subclasses: ["swimming_pool", "swimming", "water_park"],
    keywords: ["sim", "swim"],
  },
  {
    id: "climbing",
    group: "mine",
    icon: Mountain,
    classes: [],
    subclasses: ["climbing"],
    keywords: ["klättr", "climb", "boulder"],
    osmTag: ["sport", "climbing"],
  },
  { id: "football", group: "mine", icon: Trophy, classes: [], subclasses: ["soccer"], keywords: ["fotboll", "football", "soccer"] },
];

/** What everyone needs near a new home, whatever they answered. */
const EVERYDAY: NearbyCategory[] = [
  { id: "grocery", group: "essential", icon: ShoppingCart, classes: [], subclasses: ["supermarket"], keywords: [] },
  { id: "pharmacy", group: "essential", icon: Pill, classes: ["pharmacy"], subclasses: ["pharmacy"], keywords: [] },
  {
    id: "healthcare",
    group: "essential",
    icon: Stethoscope,
    classes: [],
    subclasses: ["doctors"],
    keywords: [],
    osmTag: ["amenity", "doctors"],
    excludeNames: NOT_PRIMARY_CARE,
    alsoWhenNamed: { classes: ["hospital"], subclasses: ["hospital", "clinic"], name: PRIMARY_CARE_NAME },
  },
  {
    id: "hospital",
    group: "essential",
    icon: Hospital,
    classes: ["hospital"],
    subclasses: ["hospital"],
    keywords: [],
    osmTag: ["amenity", "hospital"],
    excludeNames: NOT_GENERAL_HOSPITAL,
  },
  { id: "transit", group: "essential", icon: BusFront, classes: ["bus", "railway"], subclasses: [], keywords: [] },
  {
    id: "mall",
    group: "essential",
    icon: ShoppingBag,
    classes: [],
    subclasses: ["mall", "department_store"],
    keywords: [],
  },
];

const CAR: NearbyCategory[] = [
  { id: "fuel", group: "essential", icon: Fuel, classes: [], subclasses: ["fuel"], keywords: [] },
  {
    id: "parking",
    group: "essential",
    icon: SquareParking,
    classes: ["parking"],
    subclasses: ["parking"],
    keywords: [],
  },
];

/** Own places from the chat (addresses), not found by kind but by address. */
export const WORK_CATEGORY: NearbyCategory = {
  id: "work",
  group: "mine",
  icon: Briefcase,
  classes: [],
  subclasses: [],
  keywords: [],
};
export const PEOPLE_CATEGORY: NearbyCategory = {
  id: "people",
  group: "mine",
  icon: Users,
  classes: [],
  subclasses: [],
  keywords: [],
};

/** A place the person goes to in their free time, given by address in the chat (their gym, club, stable…). */
export const HOBBY_PLACE_CATEGORY: NearbyCategory = {
  id: "hobby",
  group: "mine",
  icon: MapPin,
  classes: [],
  subclasses: [],
  keywords: [],
};

const EV_CHARGING: NearbyCategory = {
  id: "charging",
  group: "essential",
  icon: BatteryCharging,
  classes: [],
  subclasses: ["charging_station"],
  keywords: [],
};

export type TravelMode = "car" | "bike" | "foot";

/** True when `text` has a word starting with `stem` (works for å, ä, ö). */
function hasWordStartingWith(text: string, stem: string): boolean {
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-zåäöéü])${escaped}`, "i").test(text);
}

const CAR_WORDS = ["bil", "car", "drive", "driving", "kör"];
const BIKE_WORDS = ["cykel", "cykla", "bike", "cycl"];
const EV_WORDS = ["ladd", "elbil", "charg", "ev"];
const NO_WORDS = ["nej", "no"];

/** Lifestyle answers from the assistant chat, keyed by question, in the person's own words. */
export type LifestyleProfile = Record<string, string> | undefined;

function hasCar(profile: LifestyleProfile): boolean {
  const transport = profile?.transport ?? "";
  const parking = profile?.parking ?? "";
  const wantsParking = parking.trim() !== "" && !NO_WORDS.some((word) => hasWordStartingWith(parking.trim(), word));
  return CAR_WORDS.some((word) => hasWordStartingWith(transport, word)) || wantsParking;
}

export function travelMode(profile: LifestyleProfile): TravelMode {
  if (hasCar(profile)) return "car";
  if (BIKE_WORDS.some((word) => hasWordStartingWith(profile?.transport ?? "", word))) return "bike";
  return "foot";
}

/**
 * Hobbies the person mentioned, then everyday places, then car places
 * (fuel and parking, plus EV charging when they asked for it).
 */
export function pickCategories(profile: LifestyleProfile): NearbyCategory[] {
  const hobbies = profile?.hobbies ?? "";
  // A hobby the person already gave an address for ("Gym: Storgatan 5") is shown as their own place,
  // so the nearest-place search for that kind would only list it twice.
  const ownLabels = isFindForMe(profile?.hobbyAddress)
    ? []
    : (profile?.hobbyAddress ?? "").split(/[;\n]+/).map((entry) => /^([^:]{1,40}):/.exec(entry.trim())?.[1] ?? "");
  const picked = HOBBIES.filter(
    (category) =>
      category.keywords.some((word) => hasWordStartingWith(hobbies, word)) &&
      !ownLabels.some((label) => category.keywords.some((word) => hasWordStartingWith(label, word))),
  );
  const result = [...picked, ...EVERYDAY];
  if (hasCar(profile)) {
    result.push(...CAR);
    if (EV_WORDS.some((word) => hasWordStartingWith(profile?.parking ?? "", word))) result.push(EV_CHARGING);
  }
  return result;
}

export interface PersonalPlace {
  id: string;
  category: NearbyCategory;
  /** The person's own name for the place ("Mamma"), or empty. */
  label: string;
  /** The address as typed. */
  query: string;
}

/**
 * Work or school and family/friends addresses from the chat. Family and
 * friends can be several, separated by ";" or new lines, each optionally
 * named first: "Mamma: Storgatan 5, Lund; Alex: Möllevångsgatan 12, Malmö".
 */
export function personalPlaces(profile: LifestyleProfile): PersonalPlace[] {
  const places: PersonalPlace[] = [];
  const work = profile?.workAddress?.trim();
  if (work) places.push({ id: "work", category: WORK_CATEGORY, label: "", query: work });
  const entries = (profile?.networkAddress ?? "")
    .split(/[;\n]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  entries.forEach((entry, index) => {
    const named = /^([^:]{1,40}):\s*(.+)$/.exec(entry);
    places.push({
      id: `people-${index}`,
      category: PEOPLE_CATEGORY,
      label: named?.[1]?.trim() ?? "",
      query: named?.[2]?.trim() ?? entry,
    });
  });
  // Free-time places by address ("Gym: Storgatan 5, Hultsfred; Stallet: Ekvägen 2, Målilla").
  // "Find new places for me" is no address: the hobby kinds above are then searched near each home.
  const hobbyEntries = isFindForMe(profile?.hobbyAddress)
    ? []
    : (profile?.hobbyAddress ?? "")
        .split(/[;\n]+/)
        .map((entry) => entry.trim())
        .filter(Boolean);
  hobbyEntries.forEach((entry, index) => {
    const named = /^([^:]{1,40}):\s*(.+)$/.exec(entry);
    const label = named?.[1]?.trim() ?? "";
    // Show the hobby's own icon when the name says what it is ("Gym", "Padelhallen").
    const kind = HOBBIES.find((category) => category.keywords.some((word) => hasWordStartingWith(label, word)));
    places.push({
      id: `hobby-${index}`,
      category: kind ? { ...HOBBY_PLACE_CATEGORY, icon: kind.icon } : HOBBY_PLACE_CATEGORY,
      label,
      query: named?.[2]?.trim() ?? entry,
    });
  });
  return places;
}

/** The "find new places for me" answer (or a skip): no addresses to look up. */
function isFindForMe(text: string | undefined): boolean {
  return !text || /hitta|find|åt mig|for me|hoppa|skip|^\s*(nej|no|inga|none)\b/i.test(text);
}

export function matchesCategory(category: NearbyCategory, placeClass: string, placeSubclass: string, name = ""): boolean {
  if (category.excludeNames && name && category.excludeNames.test(name)) return false;
  const also = category.alsoWhenNamed;
  if (also && name && also.name.test(name) && (also.subclasses.includes(placeSubclass) || also.classes.includes(placeClass))) {
    return true;
  }
  return category.subclasses.includes(placeSubclass) || category.classes.includes(placeClass);
}
