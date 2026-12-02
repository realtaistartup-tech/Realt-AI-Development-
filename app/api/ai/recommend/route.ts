import { NextResponse } from "next/server";

import { listingToProperty, listListings } from "@/lib/broker/listings";
import { brokerFromRequest } from "@/lib/broker/session";
import { matchesPlace } from "@/lib/location-match";
import { recommendationRequestSchema } from "@/lib/validation";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { getPropertyRepository } from "@/services/persistence";
import { buildDecisionReport } from "@/services/report/decision-report";

const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;

const FULLY_CONFIRMED = { budget: true, commute: true, space: true, weights: true } as const;

export async function POST(request: Request) {
  const clientKey = getClientKey(request);
  const { allowed } = await checkRateLimit(`recommend:${clientKey}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = recommendationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { priorities, confidence, audience, place, scope, commuteKnown } = parsed.data;
  let properties = await getPropertyRepository().listAll();
  let noneInArea = false;
  if (audience === "broker") {
    // Realt AI Work: only the signed-in agency's own listings.
    const office = await brokerFromRequest(request);
    if (!office) {
      return NextResponse.json({ error: "Agency sign-in required." }, { status: 401 });
    }
    // The agency's own published homes. The built-in test agency also keeps its sample homes.
    const own = (await listListings(office.id))
      .filter((listing) => listing.published)
      .map((listing) => listingToProperty(listing, office));
    properties = [...own, ...properties.filter((property) => property.officeId === office.id)];
  } else if (place) {
    // Home seekers only see homes in (or, if they asked for it, around) the place they named.
    properties = properties.filter((property) => matchesPlace(property, place, scope));
    noneInArea = properties.length === 0;
  }
  const report = buildDecisionReport(priorities, confidence ?? FULLY_CONFIRMED, properties, {
    commuteKnown,
    noneInArea,
  });

  return NextResponse.json(report, { status: 200 });
}
