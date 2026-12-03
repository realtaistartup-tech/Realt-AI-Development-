import { randomUUID } from "node:crypto";

import type { ReportContext } from "@/hooks/use-priorities-store";
import type { DecisionReport } from "@/types";
import { getSupabaseClient, isSupabaseConfigured } from "@/services/persistence/supabase/client";

const TABLE = "shared_reports";
/** How long a shared link keeps working. */
export const SHARE_DAYS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SharedReport {
  id: string;
  officeId: string;
  officeName: string;
  report: DecisionReport;
  context: ReportContext;
  locale: string;
  createdAt: string;
  expiresAt: string;
}

type Row = {
  id: string;
  office_id: string;
  office_name: string;
  report: DecisionReport;
  context: ReportContext;
  locale: string;
  created_at: string;
  expires_at: string;
};

function toShared(row: Row): SharedReport {
  return {
    id: row.id,
    officeId: row.office_id,
    officeName: row.office_name,
    report: row.report,
    context: row.context,
    locale: row.locale,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/** Used only when Supabase is not configured (local development without a database). */
const globalStore = globalThis as typeof globalThis & { __realtSharedReports?: Map<string, SharedReport> };
const memory = (globalStore.__realtSharedReports ??= new Map<string, SharedReport>());

/** Deletes every shared report whose link has expired. Never throws: a failed clean-up is retried next time. */
export async function deleteExpiredSharedReports(): Promise<void> {
  const now = Date.now();
  if (!isSupabaseConfigured()) {
    for (const [id, shared] of memory) if (new Date(shared.expiresAt).getTime() < now) memory.delete(id);
    return;
  }
  try {
    await getSupabaseClient().from(TABLE).delete().lt("expires_at", new Date(now).toISOString());
  } catch {
    // Ignored on purpose; see above.
  }
}

/** Saves a report for sharing and returns its id (the secret part of the link). */
export async function saveSharedReport(input: Omit<SharedReport, "id" | "createdAt" | "expiresAt">): Promise<SharedReport> {
  if (!isSupabaseConfigured()) {
    const now = new Date();
    const shared: SharedReport = {
      ...input,
      id: randomUUID(),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + SHARE_DAYS * 86_400_000).toISOString(),
    };
    memory.set(shared.id, shared);
    return shared;
  }
  const { data, error } = await getSupabaseClient()
    .from(TABLE)
    .insert({
      office_id: input.officeId,
      office_name: input.officeName,
      report: input.report,
      context: input.context,
      locale: input.locale,
    })
    .select("id, office_id, office_name, report, context, locale, created_at, expires_at")
    .single<Row>();
  if (error || !data) throw new Error(error?.message ?? "Insert failed");
  return toShared(data);
}

/** The shared report behind a link, or null when the link is wrong or has expired. */
export async function getSharedReport(id: string): Promise<SharedReport | null> {
  if (!UUID.test(id)) return null;
  const found = isSupabaseConfigured()
    ? await getSupabaseClient()
        .from(TABLE)
        .select("id, office_id, office_name, report, context, locale, created_at, expires_at")
        .eq("id", id)
        .maybeSingle<Row>()
        .then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return data ? toShared(data) : null;
        })
    : (memory.get(id) ?? null);
  if (!found) return null;
  if (new Date(found.expiresAt).getTime() < Date.now()) {
    // Expired: remove it now rather than keep a client's answers longer than promised.
    await deleteExpiredSharedReports();
    return null;
  }
  return found;
}
