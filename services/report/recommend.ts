import type { BrokerOfficeInfo } from "@/types/broker";
import type { DecisionReport, PriorityConfidence } from "@/types";
import { listingToProperty, listListings } from "@/lib/broker/listings";
import { matchesPlace } from "@/lib/location-match";
import type { RecommendationRequest } from "@/lib/validation";
import { getPropertyRepository } from "@/services/persistence";
import { buildDecisionReport } from "./decision-report";

const FULLY_CONFIRMED: PriorityConfidence = { budget: true, commute: true, space: true, weights: true };

/**
 * Builds the decision report for one request. For Realt AI Work (`office`
 * given) only that agency's homes are searched: its own published homes, plus
 * the built-in test agency's sample homes. Home seekers only see homes in (or
 * around) the place they named.
 */
export async function recommend(input: RecommendationRequest, office: BrokerOfficeInfo | null): Promise<DecisionReport> {
  const { priorities, confidence, place, scope, commuteKnown, homeType } = input;
  let properties = await getPropertyRepository().listAll();
  let noneInArea = false;

  if (office) {
    const own = (await listListings(office.id))
      .filter((listing) => listing.published)
      .map((listing) => listingToProperty(listing, office));
    const all = [...own, ...properties.filter((property) => property.officeId === office.id)];
    // The client asked for one kind of home: leave out the other kinds (homes with no kind set stay).
    // If the agency has none of that kind, show everything rather than an empty report.
    const sameKind = homeType ? all.filter((property) => !property.propertyType || property.propertyType === homeType) : all;
    properties = sameKind.length > 0 ? sameKind : all;
  } else if (place) {
    properties = properties.filter((property) => matchesPlace(property, place, scope));
    noneInArea = properties.length === 0;
  }

  return buildDecisionReport(priorities, confidence ?? FULLY_CONFIRMED, properties, { commuteKnown, noneInArea });
}
