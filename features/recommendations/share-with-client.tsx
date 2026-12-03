"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Loader2, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { routing } from "@/i18n/routing";
import type { ReportContext } from "@/hooks/use-priorities-store";
import type { RecommendationRequest } from "@/lib/validation";

type ShareInput = { request: RecommendationRequest; context: ReportContext };
type Status = "idle" | "working" | "ready" | "error";

/** The link's path in the reader's language (English has no prefix). */
function reportPath(locale: string, id: string): string {
  return locale === routing.defaultLocale ? `/report/${id}` : `/${locale}/report/${id}`;
}

/**
 * Realt AI Work: makes a private link to this report that the agent can send
 * to the client. The server rebuilds and stores the report, so the link shows
 * exactly what Realt AI computed. Links stop working after 30 days.
 */
export function ShareWithClient({ buildInput }: { buildInput: () => ShareInput | null }) {
  const t = useTranslations("report.v2.shareClient");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [url, setUrl] = useState("");
  const [expires, setExpires] = useState("");
  const [copied, setCopied] = useState(false);

  async function create() {
    const input = buildInput();
    setOpen(true);
    if (!input) {
      setStatus("error");
      return;
    }
    setStatus("working");
    setCopied(false);
    try {
      const response = await fetch("/api/reports/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, locale }),
      });
      if (!response.ok) throw new Error("share failed");
      const data = (await response.json()) as { id: string; expiresAt: string };
      setUrl(`${window.location.origin}${reportPath(locale, data.id)}`);
      setExpires(
        new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(
          new Date(data.expiresAt),
        ),
      );
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      document.getElementById("share-client-link")?.focus();
    }
  }

  async function shareNative() {
    try {
      await navigator.share({ title: t("shareTitle"), url });
    } catch {
      // The agent closed the share sheet; nothing to do.
    }
  }

  return (
    <>
      <Button size="sm" className="rounded-full" onClick={() => void create()}>
        <Send className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">{t("button")}</span>
        <span className="sr-only sm:hidden">{t("button")}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>

          {status === "working" && (
            <div className="flex items-center gap-3 py-6 text-sm text-muted-foreground" role="status">
              <Loader2 className="motion-ok h-5 w-5 animate-spin" aria-hidden="true" />
              {t("working")}
            </div>
          )}

          {status === "error" && (
            <div className="mt-4 space-y-4">
              <p role="alert" className="text-sm text-destructive">
                {t("error")}
              </p>
              <Button variant="outline" onClick={() => void create()}>
                {t("retry")}
              </Button>
            </div>
          )}

          {status === "ready" && (
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="share-client-link" className="text-sm font-medium">
                  {t("linkLabel")}
                </label>
                <Input id="share-client-link" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
                <p className="text-xs text-muted-foreground">{t("expires", { date: expires })}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void copy()}>
                  {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {copied ? t("copied") : t("copy")}
                </Button>
                {typeof navigator !== "undefined" && "share" in navigator && (
                  <Button variant="outline" onClick={() => void shareNative()}>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {t("send")}
                  </Button>
                )}
                <Button asChild variant="outline">
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    {t("open")}
                  </a>
                </Button>
              </div>
              <p className="rounded-xl bg-secondary px-4 py-3 text-xs leading-relaxed text-muted-foreground">{t("privacy")}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
