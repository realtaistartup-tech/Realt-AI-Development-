import type { HomeType } from "@/lib/home-type";

/** A home for sale that a Realt AI Work agency has added itself. */
export interface BrokerListing {
  id: string;
  officeId: string;
  title: string;
  address: string;
  /** District or part of town, e.g. "Södermalm". Empty when not given. */
  area: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  /** Asking price in SEK. */
  price: number;
  bedrooms: number;
  bathrooms: number;
  /** Square metres. */
  areaSqm: number;
  yearBuilt: number | null;
  /** House, apartment or townhouse. Null when not given (homes saved before the field existed). */
  propertyType?: HomeType | null;
  amenities: string[];
  lifestyleTags: string[];
  description: string;
  /** Photo links, cover first. Only links to the agency's own uploads are accepted. */
  photos: string[];
  listingUrl: string | null;
  /** False keeps the home saved but out of the agency's matching. */
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

/** What an agency sends when it adds or edits a home. Photos are uploaded separately. */
export type BrokerListingInput = Omit<BrokerListing, "id" | "officeId" | "photos" | "createdAt" | "updatedAt">;
