import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

/** Shown for any page that doesn't exist, in the site's own look and language. */
export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-28 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-3 text-muted-foreground">{t("text")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild className="rounded-full">
          <Link href="/">{t("home")}</Link>
        </Button>
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/assistant">{t("search")}</Link>
        </Button>
      </div>
    </div>
  );
}
