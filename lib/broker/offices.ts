import { createHash, timingSafeEqual } from "node:crypto";

import type { BrokerOfficeInfo } from "@/types/broker";

export type { BrokerOfficeInfo };

interface BrokerOffice extends BrokerOfficeInfo {
  /** SHA-256 of the access code we hand out after payment. The code itself is never stored. */
  codeHash: string;
  /** Test accounts only work outside production. */
  test?: boolean;
}

/**
 * Agencies that pay for Realt AI Work. Each gets an access code from us; it
 * signs in with its name, town and that code. Kept on the server only.
 * Moves to a Supabase table once the first paying agency is added.
 */
const OFFICES: BrokerOffice[] = [
  {
    id: "test-office",
    name: "Realt Testmäkleri",
    city: "Stockholm",
    latitude: 59.3326,
    longitude: 18.0649,
    // Access code: REALT-TEST-2026
    codeHash: "5ffaa2c7e38111a1832cb9ed359972bf7371ab0b31de719cefc5bba7874202e5",
    test: true,
  },
];

function normalize(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("sv");
}

function hashCode(code: string): Buffer {
  return createHash("sha256").update(code.trim().toUpperCase()).digest();
}

function available(office: BrokerOffice): boolean {
  return !office.test || process.env.NODE_ENV !== "production";
}

function toInfo({ id, name, city, latitude, longitude }: BrokerOffice): BrokerOfficeInfo {
  return { id, name, city, latitude, longitude };
}

/** Returns the agency when name, town and access code all match; otherwise null (never says which part was wrong). */
export function verifyOffice(name: string, city: string, code: string): BrokerOfficeInfo | null {
  const given = hashCode(code);
  const office = OFFICES.find(
    (candidate) =>
      available(candidate) &&
      normalize(candidate.name) === normalize(name) &&
      normalize(candidate.city) === normalize(city) &&
      timingSafeEqual(Buffer.from(candidate.codeHash, "hex"), given),
  );
  return office ? toInfo(office) : null;
}

export function findOffice(id: string): BrokerOfficeInfo | null {
  const office = OFFICES.find((candidate) => candidate.id === id && available(candidate));
  return office ? toInfo(office) : null;
}
