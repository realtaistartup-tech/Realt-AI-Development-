import { z } from "zod";

import { HOME_TYPES } from "@/lib/home-type";

const text = (max: number) => z.string().trim().max(max);
const tag = z.string().trim().min(1).max(40);
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => value.startsWith("https://"), "Must be an https link");

/** Most photos one home can have. */
export const MAX_PHOTOS_PER_LISTING = 12;

/** Validates a home an agency adds or edits. Never trust what the browser sends. */
export const brokerListingInputSchema = z.object({
  title: text(120).min(1),
  address: text(160).min(1),
  area: text(80).default(""),
  city: text(80).min(1),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  price: z.number().int().positive().max(500_000_000),
  bedrooms: z.number().int().min(0).max(30),
  bathrooms: z.number().int().min(0).max(20),
  areaSqm: z.number().positive().max(10_000),
  yearBuilt: z.number().int().min(1200).max(2100).nullable().default(null),
  propertyType: z.enum(HOME_TYPES).nullable().default(null),
  amenities: z.array(tag).max(40).default([]),
  lifestyleTags: z.array(tag).max(20).default([]),
  description: text(4000).default(""),
  listingUrl: httpsUrl.nullable().default(null),
  published: z.boolean().default(true),
});

/**
 * An edit may send only the fields that changed. `photos` is only for
 * reordering or removing existing photos; the route checks that every link
 * points at the agency's own uploads.
 */
export const brokerListingPatchSchema = brokerListingInputSchema
  .partial()
  .extend({ photos: z.array(httpsUrl).max(MAX_PHOTOS_PER_LISTING).optional() });
