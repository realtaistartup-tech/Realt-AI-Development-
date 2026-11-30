import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { routing } from "@/i18n/routing";
import { ChatIntro } from "@/features/assistant/work-intro";
import { BrokerWorkspace } from "@/features/broker/broker-workspace";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "assistant" });
  return {
    title: t("metaTitleBroker"),
    description: t("metaDescriptionBroker"),
  };
}

/**
 * Realt AI Work, for estate agents: the Realt AI Work intro, then the agency
 * signs in with its access code and gets a chat over its own listings.
 */
export default function BrokerPage() {
  return (
    <>
      <ChatIntro audience="broker" />
      <BrokerWorkspace />
    </>
  );
}
