import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { routing } from "@/i18n/routing";
import { BrokerListingsManager } from "@/features/broker/broker-listings";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "brokerListings" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Realt AI Work: the agency adds, edits, hides and removes its own homes for sale. */
export default function BrokerListingsPage() {
  return <BrokerListingsManager />;
}
