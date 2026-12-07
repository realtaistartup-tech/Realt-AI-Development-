import { randomUUID } from "node:crypto";

import type { HomeType } from "@/lib/home-type";
import type { Property } from "@/types";
import type { BrokerOfficeInfo } from "@/types/broker";
import type { BrokerListing, BrokerListingInput } from "@/types/broker-listing";
import { getSupabaseClient, isSupabaseConfigured } from "@/services/persistence/supabase/client";

const TABLE = "broker_listings";
/** Keeps one agency from filling the database by mistake. */
export const MAX_LISTINGS_PER_OFFICE = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS =
  "id, office_id, title, address, area, city, latitude, longitude, price, bedrooms, bathrooms, area_sqm, year_built, property_type, amenities, lifestyle_tags, description, photos, listing_url, published, created_at, updated_at";

type ListingRow = {
  id: string;
  office_id: string;
  title: string;
  address: string;
  area: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  price: number;
  bedrooms: number;
  bathrooms: number;
  area_sqm: number | string;
  year_built: number | null;
  property_type: HomeType | null;
  amenities: string[];
  lifestyle_tags: string[];
  description: string;
  photos: string[] | null;
  listing_url: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type CreateListingResult = { ok: true; listing: BrokerListing } | { ok: false; reason: "limit" };

function toListing(row: ListingRow): BrokerListing {
  return {
    id: row.id,
    officeId: row.office_id,
    title: row.title,
    address: row.address,
    area: row.area,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    price: Number(row.price),
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    areaSqm: Number(row.area_sqm),
    yearBuilt: row.year_built,
    propertyType: row.property_type,
    amenities: row.amenities,
    lifestyleTags: row.lifestyle_tags,
    description: row.description,
    photos: row.photos ?? [],
    listingUrl: row.listing_url,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Fields an edit may change: the form's fields plus the photo order. */
export type ListingChanges = Partial<BrokerListingInput> & { photos?: string[] };

function toRow(input: ListingChanges): Partial<ListingRow> {
  const row: Partial<ListingRow> = {};
  if (input.title !== undefined) row.title = input.title;
  if (input.address !== undefined) row.address = input.address;
  if (input.area !== undefined) row.area = input.area;
  if (input.city !== undefined) row.city = input.city;
  if (input.latitude !== undefined) row.latitude = input.latitude;
  if (input.longitude !== undefined) row.longitude = input.longitude;
  if (input.price !== undefined) row.price = input.price;
  if (input.bedrooms !== undefined) row.bedrooms = input.bedrooms;
  if (input.bathrooms !== undefined) row.bathrooms = input.bathrooms;
  if (input.areaSqm !== undefined) row.area_sqm = input.areaSqm;
  if (input.yearBuilt !== undefined) row.year_built = input.yearBuilt;
  if (input.propertyType !== undefined) row.property_type = input.propertyType;
  if (input.amenities !== undefined) row.amenities = input.amenities;
  if (input.lifestyleTags !== undefined) row.lifestyle_tags = input.lifestyleTags;
  if (input.description !== undefined) row.description = input.description;
  if (input.photos !== undefined) row.photos = input.photos;
  if (input.listingUrl !== undefined) row.listing_url = input.listingUrl;
  if (input.published !== undefined) row.published = input.published;
  return row;
}

/* ---------- In-memory store ---------- */

/**
 * Used for the built-in test agency (whose id is not a database id) and
 * whenever Supabase is not configured. Lives only as long as the server runs.
 */
const globalStore = globalThis as typeof globalThis & { __realtBrokerListings?: Map<string, BrokerListing> };
// Kept on globalThis because Next.js may load each route file as its own module in development.
const memory = (globalStore.__realtBrokerListings ??= new Map<string, BrokerListing>());

function usesMemory(officeId: string): boolean {
  return !UUID.test(officeId) || !isSupabaseConfigured();
}

/** Homes saved before a field existed (e.g. photos) get its empty value. */
function withDefaults(listing: BrokerListing): BrokerListing {
  return { ...listing, photos: listing.photos ?? [], propertyType: listing.propertyType ?? null };
}

function memoryList(officeId: string): BrokerListing[] {
  return [...memory.values()]
    .map(withDefaults)
    .filter((listing) => listing.officeId === officeId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Empties the in-memory store. For tests only. */
export function resetMemoryListings(): void {
  memory.clear();
}

/* ---------- Public API: every call is scoped to one agency ---------- */

/** All of the agency's homes, newest first. */
export async function listListings(officeId: string): Promise<BrokerListing[]> {
  if (usesMemory(officeId)) return memoryList(officeId);
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select(COLUMNS)
    .eq("office_id", officeId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as ListingRow[]).map(toListing);
}

/** One of the agency's homes, or null when it doesn't exist or belongs to another agency. */
export async function getListing(officeId: string, id: string): Promise<BrokerListing | null> {
  if (usesMemory(officeId)) {
    const listing = memory.get(id);
    return listing && listing.officeId === officeId ? withDefaults(listing) : null;
  }
  if (!UUID.test(id)) return null;
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select(COLUMNS)
    .eq("id", id)
    .eq("office_id", officeId)
    .maybeSingle<ListingRow>();
  if (error) throw new Error(error.message);
  return data ? toListing(data) : null;
}

export async function createListing(officeId: string, input: BrokerListingInput): Promise<CreateListingResult> {
  if (usesMemory(officeId)) {
    if (memoryList(officeId).length >= MAX_LISTINGS_PER_OFFICE) return { ok: false, reason: "limit" };
    const now = new Date().toISOString();
    const listing: BrokerListing = { ...input, photos: [], id: randomUUID(), officeId, createdAt: now, updatedAt: now };
    memory.set(listing.id, listing);
    return { ok: true, listing };
  }

  const client = getSupabaseClient();
  const { count, error: countError } = await client
    .from(TABLE)
    .select("id", { count: "exact", head: true })
    .eq("office_id", officeId);
  if (countError) throw new Error(countError.message);
  if ((count ?? 0) >= MAX_LISTINGS_PER_OFFICE) return { ok: false, reason: "limit" };

  const { data, error } = await client
    .from(TABLE)
    .insert({ ...toRow(input), office_id: officeId })
    .select(COLUMNS)
    .single<ListingRow>();
  if (error || !data) throw new Error(error?.message ?? "Insert failed");
  return { ok: true, listing: toListing(data) };
}

/** Changes one of the agency's homes. Null when it doesn't exist or belongs to another agency. */
export async function updateListing(
  officeId: string,
  id: string,
  changes: ListingChanges,
): Promise<BrokerListing | null> {
  if (usesMemory(officeId)) {
    const current = memory.get(id);
    if (!current || current.officeId !== officeId) return null;
    const updated: BrokerListing = { ...withDefaults(current), ...changes, updatedAt: new Date().toISOString() };
    memory.set(id, updated);
    return updated;
  }
  if (!UUID.test(id)) return null;
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .update({ ...toRow(changes), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("office_id", officeId)
    .select(COLUMNS)
    .maybeSingle<ListingRow>();
  if (error) throw new Error(error.message);
  return data ? toListing(data) : null;
}

/** Removes one of the agency's homes. False when it doesn't exist or belongs to another agency. */
export async function deleteListing(officeId: string, id: string): Promise<boolean> {
  if (usesMemory(officeId)) {
    const current = memory.get(id);
    if (!current || current.officeId !== officeId) return false;
    return memory.delete(id);
  }
  if (!UUID.test(id)) return false;
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .delete()
    .eq("id", id)
    .eq("office_id", officeId)
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

/**
 * The agency's home in the shape the matching and the decision report use.
 * Commute, safety and school data are not known for these homes yet, so they
 * are left out and the score engine does not count them.
 */
export function listingToProperty(listing: BrokerListing, office: BrokerOfficeInfo): Property {
  return {
    id: listing.id,
    title: listing.title,
    address: listing.address,
    city:
      listing.area && listing.area.trim().toLowerCase() !== listing.city.trim().toLowerCase()
        ? `${listing.area}, ${listing.city}`
        : listing.city,
    latitude: listing.latitude ?? undefined,
    longitude: listing.longitude ?? undefined,
    price: listing.price,
    listingType: "buy",
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    areaSqm: listing.areaSqm,
    commuteMinutesByMode: {},
    amenities: listing.amenities,
    lifestyleTags: listing.lifestyleTags,
    yearBuilt: listing.yearBuilt ?? undefined,
    propertyType: listing.propertyType ?? undefined,
    imageUrl: listing.photos[0] ?? "",
    photos: listing.photos,
    description: listing.description,
    agentName: office.name,
    agentKind: "broker",
    officeId: office.id,
    listingUrl: listing.listingUrl ?? undefined,
  };
}
