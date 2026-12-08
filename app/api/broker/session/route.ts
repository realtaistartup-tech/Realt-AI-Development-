import { NextResponse } from "next/server";
import { z } from "zod";

import { verifyOffice } from "@/lib/broker/offices";
import {
  BROKER_COOKIE,
  BROKER_SESSION_SECONDS,
  brokerFromRequest,
  createBrokerSession,
  isBrokerLoginAvailable,
} from "@/lib/broker/session";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;

const loginSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/** The signed-in agency, or 401. */
export async function GET(request: Request) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ office: null }, { status: 401 });
  return NextResponse.json({ office });
}

/** Sign in an agency with its name, access code and password. */
export async function POST(request: Request) {
  const { allowed } = await checkRateLimit(`broker-login:${getClientKey(request)}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!allowed) return NextResponse.json({ error: "tooMany" }, { status: 429 });
  if (!isBrokerLoginAvailable()) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const office = await verifyOffice(parsed.data.name, parsed.data.code, parsed.data.password);
  const token = office ? createBrokerSession(office.id) : null;
  if (!office || !token) return NextResponse.json({ error: "invalid" }, { status: 401 });

  const response = NextResponse.json({ office });
  response.cookies.set(BROKER_COOKIE, token, { ...cookieOptions, maxAge: BROKER_SESSION_SECONDS });
  return response;
}

/** Sign the agency out. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(BROKER_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
