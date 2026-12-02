import { NextResponse } from "next/server";
import { z } from "zod";

import { MAX_PHOTOS_PER_LISTING } from "@/lib/broker/listing-schema";
import { deleteListingPhotos, isAgencyPhoto, uploadListingPhoto } from "@/lib/broker/listing-photos";
import { getListing, updateListing } from "@/lib/broker/listings";
import { brokerFromRequest } from "@/lib/broker/session";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const UPLOAD_LIMIT = 60;
const UPLOAD_WINDOW_MS = 60_000;

type Context = { params: Promise<{ id: string }> };

/** Adds one photo (form field "file") to one of the signed-in agency's homes. */
export async function POST(request: Request, { params }: Context) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { allowed } = await checkRateLimit(
    `broker-photos:${office.id}:${getClientKey(request)}`,
    UPLOAD_LIMIT,
    UPLOAD_WINDOW_MS,
  );
  if (!allowed) return NextResponse.json({ error: "rateLimited" }, { status: 429 });

  const { id } = await params;
  try {
    const listing = await getListing(office.id, id);
    if (!listing) return NextResponse.json({ error: "notFound" }, { status: 404 });
    if (listing.photos.length >= MAX_PHOTOS_PER_LISTING) {
      return NextResponse.json({ error: "tooMany" }, { status: 409 });
    }

    let file: FormDataEntryValue | null;
    try {
      file = (await request.formData()).get("file");
    } catch {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    if (!(file instanceof File)) return NextResponse.json({ error: "invalid" }, { status: 400 });

    const uploaded = await uploadListingPhoto(office.id, listing.id, file);
    if (!uploaded.ok) {
      const status = uploaded.reason === "unavailable" ? 503 : uploaded.reason === "size" ? 413 : 415;
      return NextResponse.json({ error: uploaded.reason }, { status });
    }

    const updated = await updateListing(office.id, listing.id, { photos: [...listing.photos, uploaded.url] });
    if (!updated) {
      await deleteListingPhotos(office.id, [uploaded.url]);
      return NextResponse.json({ error: "notFound" }, { status: 404 });
    }
    return NextResponse.json({ listing: updated }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

const deleteSchema = z.object({ url: z.string().url().max(500) });

/** Removes one photo from one of the signed-in agency's homes. */
export async function DELETE(request: Request, { params }: Context) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const listing = await getListing(office.id, id);
    if (!listing || !listing.photos.includes(parsed.data.url)) {
      return NextResponse.json({ error: "notFound" }, { status: 404 });
    }
    const updated = await updateListing(office.id, listing.id, {
      photos: listing.photos.filter((url) => url !== parsed.data.url),
    });
    if (isAgencyPhoto(office.id, parsed.data.url)) await deleteListingPhotos(office.id, [parsed.data.url]);
    return NextResponse.json({ listing: updated });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
