import { NextResponse } from "next/server";

import { geocodeListing } from "@/lib/broker/geocode";
import { createListing, listListings } from "@/lib/broker/listings";
import { brokerListingInputSchema } from "@/lib/broker/listing-schema";
import { brokerFromRequest } from "@/lib/broker/session";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const WRITE_LIMIT = 60;
const WRITE_WINDOW_MS = 60_000;

/** The signed-in agency's own homes. */
export async function GET(request: Request) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ listings: await listListings(office.id) });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

/** Adds a home to the signed-in agency. */
export async function POST(request: Request) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { allowed } = await checkRateLimit(
    `broker-listings:${office.id}:${getClientKey(request)}`,
    WRITE_LIMIT,
    WRITE_WINDOW_MS,
  );
  if (!allowed) return NextResponse.json({ error: "rateLimited" }, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = brokerListingInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const input = { ...parsed.data };
    if (input.latitude === null || input.longitude === null) {
      const found = await geocodeListing(input.address, input.area, input.city);
      if (found) Object.assign(input, found);
    }
    const result = await createListing(office.id, input);
    if (!result.ok) return NextResponse.json({ error: "limit" }, { status: 409 });
    return NextResponse.json({ listing: result.listing }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
