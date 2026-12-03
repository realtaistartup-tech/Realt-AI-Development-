import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { routing } from "@/i18n/routing";
import { DecisionReport } from "@/features/recommendations/decision-report";
import { getSharedReport } from "@/lib/reports/shared-reports";

type Params = Promise<{ locale: string; id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "recommendations" });
  // A client's report is private: never indexed, never followed.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** A decision report an agency shared with its client (Realt AI Work). Read-only. */
export default async function SharedReportPage({ params }: { params: Params }) {
  const { id } = await params;
  const shared = await getSharedReport(id);
  if (!shared) notFound();
  return (
    <DecisionReport
      shared={{ report: shared.report, context: shared.context, officeName: shared.officeName, expiresAt: shared.expiresAt }}
    />
  );
}
