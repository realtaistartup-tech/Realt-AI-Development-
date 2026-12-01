import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/logo";
import { LogoMark } from "@/components/logo-mark";
import { LanguageMenu } from "@/components/language-menu";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  const t = useTranslations();

  return (
    // The fade behind the floating bar hides page content scrolling past above it.
    <header className="sticky top-0 z-40 bg-gradient-to-b from-background via-background/90 to-transparent px-4 pb-3 pt-3 sm:px-6 sm:pt-4 print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-full border border-border bg-card/90 px-3 shadow-sm backdrop-blur sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-5">
        <Link href="/" aria-label="Realt AI" className="flex shrink-0 items-center justify-self-start">
          {/* On phones the full wordmark collides with the button, so show the mark. */}
          <LogoMark className="h-6 w-6 shrink-0 sm:hidden" />
          {/* Wrapped, because the logo switches its own display for light/dark mode. */}
          <span className="hidden sm:block">
            <Logo className="h-5" />
          </span>
        </Link>
        <nav aria-label={t("nav.primary")} className="justify-self-center">
          <Button asChild size="sm">
            <Link href="/assistant">{t("home.hero.cta")}</Link>
          </Button>
        </nav>
        <div className="justify-self-end">
          <LanguageMenu />
        </div>
      </div>
    </header>
  );
}
