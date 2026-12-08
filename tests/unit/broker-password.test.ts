import { describe, expect, it } from "vitest";

import { generatePassword, hashPassword, verifyOffice } from "@/lib/broker/offices";

describe("broker office passwords", () => {
  it("makes readable passwords in three groups", () => {
    expect(generatePassword()).toMatch(/^[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}$/);
  });

  it("never stores the password itself", () => {
    const hash = hashPassword("Kx7m-Pq4r-T9wa");
    expect(hash).not.toContain("Kx7m");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hashPassword("Kx7m-Pq4r-T9wa")).not.toBe(hash);
  });

  it("signs in the test agency only with the right password", async () => {
    const office = await verifyOffice("Realt Testmäkleri", "REALT-TEST-2026", "realt-test-2026");
    expect(office?.id).toBe("test-office");
    expect(await verifyOffice("Realt Testmäkleri", "REALT-TEST-2026", "fel-lösenord")).toBeNull();
    expect(await verifyOffice("Annan byrå", "REALT-TEST-2026", "realt-test-2026")).toBeNull();
  });
});
