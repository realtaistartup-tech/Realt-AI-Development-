import { describe, expect, it } from "vitest";

import { homeTypeFromAnswer } from "@/lib/home-type";

describe("reading the kind of home from the chat answer", () => {
  it("knows the quick-reply answers", () => {
    expect(homeTypeFromAnswer("Ett hus")).toBe("house");
    expect(homeTypeFromAnswer("En lägenhet")).toBe("apartment");
    expect(homeTypeFromAnswer("Ett radhus")).toBe("townhouse");
    expect(homeTypeFromAnswer("A house")).toBe("house");
  });

  it("does not read a townhouse as a house", () => {
    expect(homeTypeFromAnswer("radhus")).toBe("townhouse");
  });

  it("leaves nothing out when the answer is open or names several kinds", () => {
    expect(homeTypeFromAnswer("Öppen för allt")).toBeUndefined();
    expect(homeTypeFromAnswer("villa eller bostadsrätt")).toBeUndefined();
    expect(homeTypeFromAnswer(undefined)).toBeUndefined();
  });
});
