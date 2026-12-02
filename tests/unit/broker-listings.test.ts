import { beforeEach, describe, expect, it } from "vitest";

import {
  createListing,
  deleteListing,
  listListings,
  resetMemoryListings,
  updateListing,
} from "@/lib/broker/listings";
import { brokerListingInputSchema, brokerListingPatchSchema } from "@/lib/broker/listing-schema";

const home = brokerListingInputSchema.parse({
  title: "Ljus trea nära centrum",
  address: "Storgatan 1",
  city: "Hultsfred",
  price: 1_950_000,
  bedrooms: 2,
  bathrooms: 1,
  areaSqm: 74,
});

describe("broker listing validation", () => {
  it("fills in defaults for optional fields", () => {
    expect(home.area).toBe("");
    expect(home.amenities).toEqual([]);
    expect(home.listingUrl).toBeNull();
    expect(home.published).toBe(true);
  });

  it("rejects a missing price, negative rooms and non-https links", () => {
    expect(brokerListingInputSchema.safeParse({ ...home, price: undefined }).success).toBe(false);
    expect(brokerListingInputSchema.safeParse({ ...home, bedrooms: -1 }).success).toBe(false);
    expect(brokerListingInputSchema.safeParse({ ...home, listingUrl: "http://example.com" }).success).toBe(false);
    expect(brokerListingPatchSchema.safeParse({ photos: ["javascript:alert(1)"] }).success).toBe(false);
  });

  it("lets an edit send only the changed fields", () => {
    expect(brokerListingPatchSchema.parse({ price: 1_800_000 })).toEqual({ price: 1_800_000 });
  });
});

describe("broker listings are kept per agency", () => {
  beforeEach(() => resetMemoryListings());

  it("only lists an agency's own homes", async () => {
    await createListing("office-a", home);
    await createListing("office-b", { ...home, title: "Villa" });
    const own = await listListings("office-a");
    expect(own).toHaveLength(1);
    expect(own[0]?.photos).toEqual([]);
    expect(own[0]?.title).toBe("Ljus trea nära centrum");
  });

  it("does not let one agency change or delete another agency's home", async () => {
    const created = await createListing("office-a", home);
    if (!created.ok) throw new Error("expected the home to be created");
    const id = created.listing.id;

    expect(await updateListing("office-b", id, { price: 1 })).toBeNull();
    expect(await deleteListing("office-b", id)).toBe(false);

    const updated = await updateListing("office-a", id, { price: 1_800_000 });
    expect(updated?.price).toBe(1_800_000);
    expect(await deleteListing("office-a", id)).toBe(true);
    expect(await listListings("office-a")).toHaveLength(0);
  });
});

describe("Swedish wishes match the listing keys", () => {
  it("maps Swedish feature and area words to the shared keys", async () => {
    const { canonicalTag } = await import("@/lib/tag-match");
    expect(canonicalTag("Trädgård")).toBe("garden");
    expect(canonicalTag("parkering")).toBe("parking");
    expect(canonicalTag("tyst läge")).toBe("quiet");
    expect(canonicalTag("Familjevänligt")).toBe("family-friendly");
    expect(canonicalTag("nära natur")).toBe("nature");
    expect(canonicalTag("something else")).toBe("something else");
  });
});
