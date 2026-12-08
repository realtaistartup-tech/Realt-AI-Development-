import { NextResponse } from "next/server";
import { z } from "zod";

import { adminGuard } from "@/lib/admin";
import { createOffice, listOffices } from "@/lib/broker/offices";

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
});

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  try {
    return NextResponse.json({ offices: await listOffices() });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

/** Creates an agency. The response carries its access code and password, which are shown once and never stored. */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const result = await createOffice(parsed.data.name, parsed.data.city);
    if (!result.ok) return NextResponse.json({ error: "duplicate" }, { status: 409 });
    return NextResponse.json({ office: result.office, code: result.code, password: result.password }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
