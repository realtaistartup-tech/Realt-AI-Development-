"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type ChatAudience = "seeker" | "broker";

type IconProps = { className?: string };
const ICON_STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** An estate agent: a person in a suit and tie, behind a laptop. */
function BrokerIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...ICON_STROKE}>
      <circle cx="12" cy="6" r="3" />
      <path d="M4.5 18v-1.5a7.5 7.5 0 0 1 4.2-6.7" />
      <path d="M19.5 18v-1.5a7.5 7.5 0 0 0-4.2-6.7" />
      <path d="M9.3 10.6 12 13.4l2.7-2.8" />
      <path d="M12 13.4 11.2 15h1.6z" />
      <rect x="7" y="15.5" width="10" height="5" rx="1" />
      <path d="M5 22h14" />
    </svg>
  );
}

/** A home seeker: a person holding a magnifying glass with a house in it. */
function SeekerIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...ICON_STROKE}>
      <circle cx="8.5" cy="6.5" r="3" />
      <path d="M2.5 21v-1.5a6 6 0 0 1 8.5-5.5" />
      <circle cx="16.5" cy="15" r="4" />
      <path d="m19.4 17.9 2.6 2.6" />
      <path d="M14.8 15.2 16.5 13.8l1.7 1.4v1.8h-3.4z" />
    </svg>
  );
}

/**
 * The "+" button at the left of the chat box. Opens a panel that leads to the
 * other version of the assistant: home seekers ↔ estate agents.
 */
export function ComposerMenu({ audience }: { audience: ChatAudience }) {
  const t = useTranslations("assistant");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const target: { href: "/broker" | "/assistant"; icon: ComponentType<IconProps>; title: string; text: string } =
    audience === "broker"
      ? { href: "/assistant", icon: SeekerIcon, title: t("forSeekers"), text: t("forSeekersText") }
      : { href: "/broker", icon: BrokerIcon, title: t("forBrokers"), text: t("forBrokersText") };
  const TargetIcon = target.icon;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("composerMenu")}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "bg-muted text-foreground",
        )}
      >
        <Plus className={cn("h-5 w-5 transition-transform", open && "rotate-45")} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("composerMenu")}
          className="absolute bottom-full left-0 z-50 mb-3 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-popover p-2 shadow-xl"
        >
          <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {t("composerMenu")}
          </p>
          <Link
            href={target.href}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
              <TargetIcon className="h-6 w-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{target.title}</span>
              <span className="block text-xs text-muted-foreground">{target.text}</span>
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
