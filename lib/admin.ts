import { NextResponse } from "next/server";

import { getSessionAccountId } from "@/lib/auth";
import { getAccountRepository } from "@/services/persistence";
import { isSupabaseConfigured } from "@/services/persistence/supabase/client";

/** E-mail addresses allowed into /admin, from ADMIN_EMAILS (comma separated). */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** True when the signed-in account's e-mail is listed in ADMIN_EMAILS. Server-only. */
export async function isAdminRequest(): Promise<boolean> {
  const allowed = adminEmails();
  if (allowed.length === 0) return false;
  const accountId = await getSessionAccountId();
  if (!accountId) return false;
  const account = await getAccountRepository().findById(accountId);
  return Boolean(account?.email && allowed.includes(account.email.toLowerCase()));
}

/** Guard for admin route handlers: 403 unless the caller is an admin, 503 when there is no database. */
export async function adminGuard(): Promise<NextResponse | null> {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "noDatabase" }, { status: 503 });
  return null;
}
