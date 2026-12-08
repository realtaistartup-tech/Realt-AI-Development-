import { NextResponse } from "next/server";
import { z } from "zod";

import { adminGuard } from "@/lib/admin";
import { deleteOffice, resetOfficeCode, setOfficeActive } from "@/lib/broker/offices";

const patchSchema = z.union([
  z.object({ active: z.boolean() }),
  z.object({ resetCode: z.literal(true) }),
]);

type Context = { params: Promise<{ id: string }> };

/** Switch an agency on or off, or give it a new access code and password. */
export async function PATCH(request: Request, { params }: Context) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    if ("resetCode" in parsed.data) {
      const login = await resetOfficeCode(id);
      return login ? NextResponse.json(login) : NextResponse.json({ error: "notFound" }, { status: 404 });
    }
    const updated = await setOfficeActive(id, parsed.data.active);
    return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "notFound" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  try {
    const removed = await deleteOffice(id);
    return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "notFound" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
