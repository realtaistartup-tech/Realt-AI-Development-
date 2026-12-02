import { randomUUID } from "node:crypto";

import { getSupabaseClient, isSupabaseConfigured } from "@/services/persistence/supabase/client";

export const PHOTO_BUCKET = "listing-photos";
/** Same limit as the bucket (see supabase/migrations/0006_listing_photos.sql). */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Office ids are database ids or the built-in test agency's id; nothing else may become a folder name. */
const SAFE_SEGMENT = /^[a-z0-9-]{1,64}$/i;

export type PhotoUploadError = "unavailable" | "type" | "size";

export function isPhotoStorageAvailable(): boolean {
  return isSupabaseConfigured();
}

/** Every photo of an agency lives under this link; anything else is rejected. */
export function agencyPhotoPrefix(officeId: string): string {
  const { data } = getSupabaseClient().storage.from(PHOTO_BUCKET).getPublicUrl(`${officeId}/`);
  return data.publicUrl;
}

export function isAgencyPhoto(officeId: string, url: string): boolean {
  if (!isSupabaseConfigured()) return false;
  const prefix = agencyPhotoPrefix(officeId);
  const rest = url.slice(prefix.length);
  return url.startsWith(prefix) && /^[a-z0-9-]+\/[a-z0-9-]+\.(jpg|png|webp)$/i.test(rest);
}

/** Checks the file's real first bytes, so a renamed file can't pass as a photo. */
function looksLikeImage(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/webp") {
    const header = String.fromCharCode(...bytes.slice(0, 4)) + String.fromCharCode(...bytes.slice(8, 12));
    return header === "RIFFWEBP";
  }
  return false;
}

/** Uploads one photo for one of the agency's homes and returns its public link. */
export async function uploadListingPhoto(
  officeId: string,
  listingId: string,
  file: File,
): Promise<{ ok: true; url: string } | { ok: false; reason: PhotoUploadError }> {
  if (!isSupabaseConfigured()) return { ok: false, reason: "unavailable" };
  if (!SAFE_SEGMENT.test(officeId) || !SAFE_SEGMENT.test(listingId)) throw new Error("Unsafe path");
  const extension = TYPES[file.type];
  if (!extension) return { ok: false, reason: "type" };
  if (file.size === 0 || file.size > MAX_PHOTO_BYTES) return { ok: false, reason: "size" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeImage(bytes, file.type)) return { ok: false, reason: "type" };

  const path = `${officeId}/${listingId}/${randomUUID()}.${extension}`;
  const storage = getSupabaseClient().storage.from(PHOTO_BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message);
  return { ok: true, url: storage.getPublicUrl(path).data.publicUrl };
}

/** Removes photos from storage. Links that aren't the agency's own uploads are ignored. */
export async function deleteListingPhotos(officeId: string, urls: string[]): Promise<void> {
  if (!isSupabaseConfigured() || urls.length === 0) return;
  const prefix = agencyPhotoPrefix(officeId);
  const paths = urls
    .filter((url) => isAgencyPhoto(officeId, url))
    .map((url) => `${officeId}/${url.slice(prefix.length)}`);
  if (paths.length === 0) return;
  const { error } = await getSupabaseClient().storage.from(PHOTO_BUCKET).remove(paths);
  if (error) throw new Error(error.message);
}
