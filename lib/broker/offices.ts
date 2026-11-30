import { createHash, randomInt } from "node:crypto";

import type { BrokerOfficeAdmin, BrokerOfficeInfo } from "@/types/broker";
import { getSupabaseClient, isSupabaseConfigured } from "@/services/persistence/supabase/client";

export type { BrokerOfficeInfo };

/**
 * Built-in test agency for development (never available in production).
 * Access code: REALT-TEST-2026
 */
const TEST_OFFICE: BrokerOfficeInfo & { codeHash: string } = {
  id: "test-office",
  name: "Realt Testmäkleri",
  city: "Stockholm",
  codeHash: "5ffaa2c7e38111a1832cb9ed359972bf7371ab0b31de719cefc5bba7874202e5",
};

const TABLE = "broker_offices";
/** No 0/O or 1/I/L, so a code read aloud or copied by hand is unambiguous. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OfficeRow = { id: string; name: string; city: string; active: boolean; created_at: string };

function testOfficeAvailable(): boolean {
  return process.env.NODE_ENV !== "production";
}

function normalize(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("sv");
}

export function hashAccessCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

/** A new access code like "K7PM-3XQD-9TNA" (about 70 bits of randomness). */
export function generateAccessCode(): string {
  const groups = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(""),
  );
  return groups.join("-");
}

function toInfo(row: OfficeRow): BrokerOfficeInfo {
  return { id: row.id, name: row.name, city: row.city };
}

/** Returns the agency when name, town and access code all match an active agency; otherwise null. */
export async function verifyOffice(name: string, city: string, code: string): Promise<BrokerOfficeInfo | null> {
  const codeHash = hashAccessCode(code);
  const matches = (office: { name: string; city: string }) =>
    normalize(office.name) === normalize(name) && normalize(office.city) === normalize(city);

  if (testOfficeAvailable() && TEST_OFFICE.codeHash === codeHash && matches(TEST_OFFICE)) {
    return { id: TEST_OFFICE.id, name: TEST_OFFICE.name, city: TEST_OFFICE.city };
  }
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select("id, name, city, active, created_at")
    .eq("code_hash", codeHash)
    .eq("active", true)
    .maybeSingle<OfficeRow>();
  if (error || !data || !matches(data)) return null;
  return toInfo(data);
}

/** The agency behind a session, or null when it was removed or switched off. */
export async function findOffice(id: string): Promise<BrokerOfficeInfo | null> {
  if (id === TEST_OFFICE.id) {
    return testOfficeAvailable() ? { id: TEST_OFFICE.id, name: TEST_OFFICE.name, city: TEST_OFFICE.city } : null;
  }
  if (!UUID.test(id) || !isSupabaseConfigured()) return null;
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select("id, name, city, active, created_at")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle<OfficeRow>();
  return error || !data ? null : toInfo(data);
}

/* ---------- Admin ---------- */

function toAdmin(row: OfficeRow): BrokerOfficeAdmin {
  return { id: row.id, name: row.name, city: row.city, active: row.active, createdAt: row.created_at };
}

export async function listOffices(): Promise<BrokerOfficeAdmin[]> {
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .select("id, name, city, active, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as OfficeRow[]).map(toAdmin);
}

export type CreateOfficeResult =
  | { ok: true; office: BrokerOfficeAdmin; code: string }
  | { ok: false; reason: "duplicate" };

/** Creates an agency and returns its access code. The code is only ever shown this once. */
export async function createOffice(name: string, city: string): Promise<CreateOfficeResult> {
  const code = generateAccessCode();
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .insert({ name: name.trim().replace(/\s+/g, " "), city: city.trim().replace(/\s+/g, " "), code_hash: hashAccessCode(code) })
    .select("id, name, city, active, created_at")
    .single<OfficeRow>();
  if (error?.code === "23505") return { ok: false, reason: "duplicate" };
  if (error || !data) throw new Error(error?.message ?? "Insert failed");
  return { ok: true, office: toAdmin(data), code };
}

export async function setOfficeActive(id: string, active: boolean): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data, error } = await getSupabaseClient().from(TABLE).update({ active }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

/** Replaces the agency's access code (the old one stops working at once) and returns the new one. */
export async function resetOfficeCode(id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const code = generateAccessCode();
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .update({ code_hash: hashAccessCode(code) })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0 ? code : null;
}

export async function deleteOffice(id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data, error } = await getSupabaseClient().from(TABLE).delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
