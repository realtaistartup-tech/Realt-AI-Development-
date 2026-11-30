import {
  BatteryCharging,
  Dumbbell,
  Flag,
  Fuel,
  Mountain,
  Pill,
  ShoppingBag,
  ShoppingCart,
  SquareParking,
  Trophy,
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
  | "mall"
  | "fuel"
  | "parking"
  | "charging";

export interface NearbyCategory {
  id: NearbyCategoryId;
  icon: LucideIcon;
  classes: string[];
  subclasses: string[];
  keywords: string[];
  /**
   * OpenStreetMap tag to search online when the map tiles don't carry this
   * kind of place (gyms are missing from them entirely).
   */
  osmTag?: [key: string, value: string];
}

const HOBBIES: NearbyCategory[] = [
  {
    id: "gym",
    icon: Dumbbell,
    classes: [],
    subclasses: ["fitness_centre", "gym"],
    keywords: ["gym", "fitness", "styrketräning", "träna", "träning", "crossfit", "workout"],
    osmTag: ["leisure", "fitness_centre"],
  },
  { id: "padel", icon: Trophy, classes: [], subclasses: ["padel"], keywords: ["padel"], osmTag: ["sport", "padel"] },
  { id: "tennis", icon: Trophy, classes: [], subclasses: ["tennis"], keywords: ["tennis"], osmTag: ["sport", "tennis"] },
  { id: "golf", icon: Flag, classes: ["golf"], subclasses: ["golf_course", "golf"], keywords: ["golf"] },
  {
    id: "swimming",
    icon: Waves,
    classes: [],
    subclasses: ["swimming_pool", "swimming", "water_park"],
    keywords: ["sim", "swim"],
  },
  {
    id: "climbing",
    icon: Mountain,
    classes: [],
    subclasses: ["climbing"],
    keywords: ["klättr", "climb", "boulder"],
    osmTag: ["sport", "climbing"],
  },
  { id: "football", icon: Trophy, classes: [], subclasses: ["soccer"], keywords: ["fotboll", "football", "soccer"] },
];

/** What most people look for near a new home, whatever they answered. */
const EVERYDAY: NearbyCategory[] = [
  { id: "grocery", icon: ShoppingCart, classes: [], subclasses: ["supermarket"], keywords: [] },
  { id: "pharmacy", icon: Pill, classes: ["pharmacy"], subclasses: ["pharmacy"], keywords: [] },
  { id: "mall", icon: ShoppingBag, classes: [], subclasses: ["mall", "department_store"], keywords: [] },
];

const CAR: NearbyCategory[] = [
  { id: "fuel", icon: Fuel, classes: [], subclasses: ["fuel"], keywords: [] },
  { id: "parking", icon: SquareParking, classes: ["parking"], subclasses: ["parking"], keywords: [] },
];

const EV_CHARGING: NearbyCategory = {
  id: "charging",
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
  const picked = HOBBIES.filter((category) => category.keywords.some((word) => hasWordStartingWith(hobbies, word)));
  const result = [...picked, ...EVERYDAY];
  if (hasCar(profile)) {
    result.push(...CAR);
    if (EV_WORDS.some((word) => hasWordStartingWith(profile?.parking ?? "", word))) result.push(EV_CHARGING);
  }
  return result;
}

export function matchesCategory(category: NearbyCategory, placeClass: string, placeSubclass: string): boolean {
  return category.subclasses.includes(placeSubclass) || category.classes.includes(placeClass);
}
