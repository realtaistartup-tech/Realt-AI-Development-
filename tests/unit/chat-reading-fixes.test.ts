import { describe, expect, it } from "vitest";

import { extractPrioritiesHeuristically } from "@/services/ai/priority-extraction";

describe("small chat reading fixes", () => {
  it("does not read a dishwasher as a washing machine", () => {
    const { priorities } = extractPrioritiesHeuristically("Must-haves and dealbreakers: Must have: dishwasher. No ground floor");
    expect(priorities.mustHaves).toContain("dishwasher");
    expect(priorities.mustHaves).not.toContain("washing machine");
  });

  it("does not treat the work or school address as wanting schools", () => {
    const { priorities } = extractPrioritiesHeuristically("Work or school address: Skånes universitetssjukhus, Malmö");
    expect(priorities.weights.find((w) => w.category === "schools")?.importance).not.toBe(5);
  });

  it("reads English room counts the Swedish way", () => {
    const { priorities, confidence } = extractPrioritiesHeuristically("2 rooms, about 55 square metres");
    expect(priorities.minBedrooms).toBe(1);
    expect(confidence.space).toBe(true);
  });
});
