"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/** Height in px of the title row (also the whole card while collapsed). */
const TITLE_BLOCK = 92;
/** Same elastic "stretch" as the cards in KeyFeatures. */
const STRETCH = "cubic-bezier(0.34, 1.45, 0.5, 1)";
const GROW = `800ms ${STRETCH}`;

/** Expandable card in the Realt AI Work section: what we do for estate agents. */
export function WorkFeatureCard({ className }: { className?: string }) {
  const t = useTranslations("home.work.card");
  const [open, setOpen] = useState(false);
  const [textHeight, setTextHeight] = useState(0);
  const textRef = useRef<HTMLDivElement>(null);
  const panelId = "work-feature-brokers";

  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    const update = () => setTextHeight(text.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);

  const ready = textHeight > 0;

  return (
    <article
      className={cn(
        "hover-pop motion-ok relative flex flex-col overflow-hidden rounded-3xl border border-border bg-secondary px-6 shadow-sm hover:z-10",
        className,
      )}
      style={{
        height: open && ready ? TITLE_BLOCK + textHeight : TITLE_BLOCK,
        transition: `height ${GROW}, transform 450ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full shrink-0 items-center justify-between gap-4 rounded-xl py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height: TITLE_BLOCK }}
      >
        <span>
          <span className="block text-xl font-bold leading-7 tracking-tight text-foreground">{t("title")}</span>
          <span
            className="motion-ok mt-1 block text-sm leading-5 text-muted-foreground"
            style={{ opacity: open ? 0 : 1, transition: "opacity 200ms ease" }}
          >
            {t("more")}
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground">
          {open ? (
            <ChevronUp className="h-4 w-4" aria-label={t("less")} />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      <div id={panelId} className="shrink-0" aria-hidden={!open}>
        <div
          ref={textRef}
          className="motion-ok pb-6 pt-1"
          style={{ opacity: open ? 1 : 0, transition: `opacity ${open ? "500ms 250ms" : "150ms"} ease` }}
        >
          <p className="text-[15px] leading-relaxed text-muted-foreground">{t("text")}</p>
        </div>
      </div>
    </article>
  );
}
