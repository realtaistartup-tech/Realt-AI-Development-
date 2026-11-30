import { createHmac, timingSafeEqual } from "node:crypto";

import { findOffice, type BrokerOfficeInfo } from "./offices";

export const BROKER_COOKIE = "realtai_broker";
/** A signed-in agency stays signed in for one working day. */
export const BROKER_SESSION_SECONDS = 12 * 60 * 60;

const DEV_SECRET = "realtai-dev-broker-secret";

/** Signing key for agency sessions. Production refuses to run without BROKER_SESSION_SECRET. */
function secret(): string | null {
  const value = process.env.BROKER_SESSION_SECRET;
  if (value && value.length >= 32) return value;
  return process.env.NODE_ENV === "production" ? null : DEV_SECRET;
}

export function isBrokerLoginAvailable(): boolean {
  return secret() !== null;
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createBrokerSession(officeId: string): string | null {
  const key = secret();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({ o: officeId, e: Math.floor(Date.now() / 1000) + BROKER_SESSION_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** Reads the agency from a session token; null when missing, tampered with, expired or switched off. */
export async function readBrokerSession(token: string | undefined): Promise<BrokerOfficeInfo | null> {
  const key = secret();
  if (!key || !token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let officeId: string;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { o?: unknown; e?: unknown };
    if (typeof data.o !== "string" || typeof data.e !== "number") return null;
    if (data.e < Date.now() / 1000) return null;
    officeId = data.o;
  } catch {
    return null;
  }
  return findOffice(officeId);
}

/** Reads the agency session from a request's cookies. */
export async function brokerFromRequest(request: Request): Promise<BrokerOfficeInfo | null> {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${BROKER_COOKIE}=`));
  return readBrokerSession(match ? decodeURIComponent(match.slice(BROKER_COOKIE.length + 1)) : undefined);
}
