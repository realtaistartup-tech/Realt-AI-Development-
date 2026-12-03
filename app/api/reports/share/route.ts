import { NextResponse } from "next/server";

import { brokerFromRequest } from "@/lib/broker/session";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { deleteExpiredSharedReports, saveSharedReport } from "@/lib/reports/shared-reports";
import { shareReportRequestSchema } from "@/lib/validation";
import { recommend } from "@/services/report/recommend";

const SHARE_LIMIT = 20;
const SHARE_WINDOW_MS = 60_000;

/**
 * Realt AI Work: saves the agency's report so its client can open it through
 * a link. The report is rebuilt here from the answers, so what the client
 * sees is exactly what Realt AI computed, never something the browser sent.
 */
export async function POST(request: Request) {
  const office = await brokerFromRequest(request);
  if (!office) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { allowed } = await checkRateLimit(`share:${office.id}:${getClientKey(request)}`, SHARE_LIMIT, SHARE_WINDOW_MS);
  if (!allowed) return NextResponse.json({ error: "rateLimited" }, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = shareReportRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const report = await recommend({ ...parsed.data.request, audience: "broker" }, office);
    const shared = await saveSharedReport({
      officeId: office.id,
      officeName: office.name,
      report,
      context: { ...parsed.data.context, audience: "broker" },
      locale: parsed.data.locale,
    });
    // Each new share also clears out expired ones, so no report outlives its 30 days by much.
    await deleteExpiredSharedReports();
    return NextResponse.json({ id: shared.id, expiresAt: shared.expiresAt }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}
