import { describe, expect, it } from "vitest";

import { extractPrioritiesHeuristically } from "@/services/ai/priority-extraction";

describe("must-haves from the chat answer", () => {
  it("reads Swedish features as the keys homes use", () => {
    const { priorities } = extractPrioritiesHeuristically("Must-haves and dealbreakers: Diskmaskin och förråd");
    expect(priorities.mustHaves).toEqual(expect.arrayContaining(["dishwasher", "storage unit"]));
  });

  it("never turns a dealbreaker into a must-have", () => {
    const { priorities } = extractPrioritiesHeuristically("Must-haves and dealbreakers: Diskmaskin. Inte balkong mot gatan.");
    expect(priorities.mustHaves).toContain("dishwasher");
    expect(priorities.mustHaves).not.toContain("balcony");
  });

  it("counts a garage as the parking it already gives", () => {
    const { priorities } = extractPrioritiesHeuristically("Must-haves and dealbreakers: Måste ha garage");
    expect(priorities.mustHaves).toEqual(["parking"]);
  });

  it("only reads features from the must-have answer", () => {
    const { priorities } = extractPrioritiesHeuristically("Hobbies and free time: sitter gärna i trädgården");
    expect(priorities.mustHaves).not.toContain("garden");
  });
});
