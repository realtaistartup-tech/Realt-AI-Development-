import { hasLocale } from "next-intl";

import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * The old form-based intake was replaced by the Realt AI Assistant chat.
 * Old links and bookmarks land in the chat instead.
 */
export default async function OnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  redirect({ href: "/assistant", locale });
}
