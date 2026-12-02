import { NextResponse } from "next/server";

import { geocodeListing } from "@/lib/broker/geocode";
import { deleteListingPhotos } from "@/lib/broker/listing-photos";
import { deleteListing, getListing, updateListing } from "@/lib/broker/listings";
import { brokerListingPatchSchema } from "@/lib/broker/listing-schema";
import { brokerFromRequest } from "@/lib/broker/session";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const WRITE_LIMIT = 60;
const WRITE_WINDOW_MS = 60_000;

type Context = { params: Promise<{ id: string }> };

async function allowWrite(request: Request, officeId: string): Promise<boolean> {
  const { allowed } = await checkRateLimit(
    `broker-listings:${officeId}:${getClientKey(request)}`,
    WRITE_LIMIT,
    WRITE_WINDOW_MS,
  );
  return allowed;
}

/** Changes one of the signed-in agency's homes. Another agency's home answers 404. */
export async function PATCH(request: Request, { params }: Context) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await allowWrite(request, office.id))) {
    return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  }

  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = brokerListingPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const { photos, ...fields } = parsed.data;
    // The form never sets a position itself; an empty one must not wipe the one we found.
    if (fields.latitude === null && fields.longitude === null) {
      delete fields.latitude;
      delete fields.longitude;
    }
    const current = await getListing(office.id, id);
    if (!current) return NextResponse.json({ error: "notFound" }, { status: 404 });

    // Look the position up again when the address changed, or when it was never found.
    const addressChanged =
      (fields.address !== undefined && fields.address !== current.address) ||
      (fields.area !== undefined && fields.area !== current.area) ||
      (fields.city !== undefined && fields.city !== current.city);
    const positionGiven = fields.latitude != null && fields.longitude != null;
    if (!positionGiven && (addressChanged || current.latitude === null || current.longitude === null)) {
      const found = await geocodeListing(
        fields.address ?? current.address,
        fields.area ?? current.area,
        fields.city ?? current.city,
      );
      fields.latitude = found?.latitude ?? null;
      fields.longitude = found?.longitude ?? null;
    }

    let removedPhotos: string[] = [];
    if (photos !== undefined) {
      // Photos can only be reordered or removed here; new ones come through the upload route.
      if (new Set(photos).size !== photos.length || photos.some((url) => !current.photos.includes(url))) {
        return NextResponse.json({ error: "invalid" }, { status: 400 });
      }
      removedPhotos = current.photos.filter((url) => !photos.includes(url));
    }
    const listing = await updateListing(office.id, id, photos === undefined ? fields : { ...fields, photos });
    if (!listing) return NextResponse.json({ error: "notFound" }, { status: 404 });
    await deleteListingPhotos(office.id, removedPhotos);
    return NextResponse.json({ listing });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

/** Removes one of the signed-in agency's homes. Another agency's home answers 404. */
export async function DELETE(request: Request, { params }: Context) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await allowWrite(request, office.id))) {
    return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  }

  const { id } = await params;
  try {
    const listing = await getListing(office.id, id);
    const removed = listing ? await deleteListing(office.id, id) : false;
    if (removed && listing) await deleteListingPhotos(office.id, listing.photos);
    return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "notFound" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
