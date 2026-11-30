import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { routing } from "@/i18n/routing";
import { AssistantChat } from "@/features/assistant/assistant-chat";
import { ChatIntro } from "@/features/assistant/work-intro";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "assistant" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

/** Realt AI for home seekers: opens with the REALT AI intro, then the chat. */
export default function AssistantPage() {
  return (
    <>
      <ChatIntro audience="seeker" />
      <AssistantChat />
    </>
  );
}
