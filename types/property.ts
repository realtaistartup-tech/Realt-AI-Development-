import type { HomeType } from "@/lib/home-type";

import type { CommuteMode, HousingIntent } from "./priorities";

export interface Property {
  id: string;
  title: string;
  address: string;
  city: string;
  /** Where the home is, in WGS84 degrees. The map always starts here. */
  latitude?: number;
  longitude?: number;
  /** SEK */
  price: number;
  listingType?: HousingIntent;
  /** House, apartment or townhouse, when the agency has said. */
  propertyType?: HomeType;
  bedrooms: number;
  bathrooms: number;
  /** Square meters */
  areaSqm: number;
  commuteMinutesByMode: Partial<Record<CommuteMode, number>>;
  amenities: string[];
  lifestyleTags: string[];
  /** Unknown for some homes, e.g. when an agency left it empty. */
  yearBuilt?: number;
  /** 0-100, higher is safer. Missing when there is no data for the area; it is then not scored. */
  neighborhoodSafetyScore?: number;
  /** 0-10. Missing when there is no data for the area; it is then not scored. */
  schoolRating?: number;
  /** Cover photo; empty when the home has none. */
  imageUrl: string;
  /** All photos, cover first, when there are several. */
  photos?: string[];
  description: string;
  /** Who shows the home: a real-estate agency (e.g. "Svensk Fastighetsförmedling"), a landlord or a rental site. */
  agentName?: string;
  agentKind?: "broker" | "landlord" | "rentalSite";
  /** The agency's or rental site's logo, only when a data agreement allows showing it. */
  agentLogoUrl?: string;
  /** The Realt AI Work agency that lists this home; its chat only searches its own listings. */
  officeId?: string;
  /** Link to the original listing, when a real listing is connected. */
  listingUrl?: string;
} 
