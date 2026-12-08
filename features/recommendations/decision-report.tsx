"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Download, ExternalLink, Home, Maximize2, Loader2, MapPin, MessageSquare, Share2 } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { WorkLockup } from "@/features/assistant/work-intro";
import { PrintExpandDetails } from "@/components/print-expand-details";
import { loadPriorities, loadReportContext, type ReportContext } from "@/hooks/use-priorities-store";
import type { RecommendationRequest } from "@/lib/validation";
import { formatArea, formatPrice } from "@/lib/format";
import { checksForHomeType, conflictApplies, homeTypeFromAnswer } from "@/lib/home-type";
import { canonicalTag, canonicalTagsWithImplied } from "@/lib/tag-match";
import { cn } from "@/lib/utils";
import type {
  DecisionReport as DecisionReportData,
  MatchFactor,
  MatchResult,
  PriorityConflict,
  PriorityFieldKey,
  Property,
  UserPriorities,
} from "@/types";
import { PRIORITY_FIELD_ORDER } from "@/types";
import { MapCard } from "./map-card";
import { ReportSettingsMenu } from "./report-settings-menu";
import { SaveSearchButton } from "./save-search-button";
import { ShareWithClient } from "./share-with-client";

type LoadState =
  | { status: "loading" }
  | { status: "missing-priorities" }
  | { status: "error"; message: string }
  | { status: "ready"; report: DecisionReportData };

/** Order the chat's lifestyle answers are shown in (matches the assistant's question order). */
const PROFILE_ORDER = [
  "reason", "current", "pets", "hobbies", "hobbyAddress", "network", "networkAddress", "work", "workAddress", "transport", "parking", "vibe", "schools", "future",
  "housing", "outdoor", "environment", "accessibility", "condition", "contract", "rentalTerms", "mustHaves",
  "moveIn", "stayLength", "financing", "monthly", "moneyPriority",
] as const;

const BUY_CHECKS = ["checkBuy1", "checkBuy2", "checkBuy3", "checkBuy4", "checkBuy5", "checkBuy6"] as const;
const RENT_CHECKS = ["checkRent1", "checkRent2", "checkRent3", "checkRent4", "checkRent5"] as const;
const ALL_CHECKS = ["checkAll1", "checkAll2", "checkAll3"] as const;

function scoreTier(score: number): "strong" | "partial" | "weak" {
  if (score >= 80) return "strong";
  if (score >= 60) return "partial";
  return "weak";
}

export type Translate = ((key: string, values?: Record<string, string | number>) => string) & { has: (key: string) => boolean };

/** A real photo (not one of the placeholder SVG illustrations). */
function isPhoto(url: string | undefined): url is string {
  return typeof url === "string" && url !== "" && !url.endsWith(".svg");
}

/** Address, town, price and size printed on the bottom of a photo. */
type PhotoCaption = { address: string; city: string; price: string; area: string };

/**
 * The home's photo. With `gallery`, a home with several photos can be browsed
 * (arrows, dots and swipe); otherwise only the cover is shown. With `caption`,
 * the address, town, price and size sit on the bottom of the photo over a
 * shade that is dark at the bottom and fades out towards the top. Homes
 * without photos get a theme-aware placeholder.
 */
function PropertyImage({
  property,
  className,
  lazy,
  gallery,
  caption,
}: {
  property: Property;
  className?: string;
  lazy?: boolean;
  gallery?: boolean;
  caption?: PhotoCaption;
}) {
  const tp = useTranslations("report.v2.photos");
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const photos = (property.photos?.length ? property.photos : [property.imageUrl]).filter(isPhoto);
  const browsable = Boolean(gallery) && photos.length > 1;
  const current = Math.min(index, Math.max(photos.length - 1, 0));
  const go = (step: number) => setIndex((current + step + photos.length) % photos.length);
  const arrowClass =
    "absolute top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-opacity hover:bg-black/65 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:opacity-0 sm:group-hover:opacity-100 print:hidden";

  if (photos.length === 0 && !caption) {
    return (
      <div className={cn("flex items-center justify-center bg-secondary text-muted-foreground", className)} role="img" aria-label={property.title}>
        <Home className="h-14 w-14 opacity-40" strokeWidth={1.25} aria-hidden="true" />
      </div>
    );
  }
  if (!browsable && !caption) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- listing photos come from many hosts
      <img src={photos[0]} alt={property.title} loading={lazy ? "lazy" : undefined} className={cn("object-cover", className)} />
    );
  }

  return (
    <div
      className={cn("group overflow-hidden", className)}
      role={browsable ? "group" : undefined}
      aria-roledescription={browsable ? tp("gallery") : undefined}
      aria-label={browsable ? property.title : undefined}
      onTouchStart={(event) => {
        touchX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        const end = event.changedTouches[0]?.clientX;
        touchX.current = null;
        if (browsable && start !== null && end !== undefined && Math.abs(end - start) >= 40) go(end < start ? 1 : -1);
      }}
    >
      {photos.length > 0 ? (
        // eslint-disable-next-line @next/next/no-img-element -- listing photos come from many hosts
        <img
          src={photos[current]}
          alt={browsable ? tp("alt", { title: property.title, number: current + 1, total: photos.length }) : property.title}
          loading={lazy ? "lazy" : undefined}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-secondary text-muted-foreground" role="img" aria-label={property.title}>
          <Home className="h-14 w-14 opacity-40" strokeWidth={1.25} aria-hidden="true" />
        </div>
      )}

      {caption && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 p-5 text-white sm:p-6">
            <div className="min-w-0 max-w-full">
              <p className="line-clamp-2 text-lg font-semibold leading-tight drop-shadow-sm sm:text-xl">{caption.address}</p>
              <p className="mt-0.5 truncate text-sm text-white/80">{caption.city}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-lg font-semibold leading-tight tabular-nums drop-shadow-sm sm:text-xl">{caption.price}</p>
              <p className="mt-0.5 text-sm tabular-nums text-white/80">{caption.area}</p>
            </div>
          </div>
        </>
      )}

      {browsable && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label={tp("previous")} className={cn(arrowClass, "left-3")}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={tp("next")} className={cn(arrowClass, "right-3")}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium tabular-nums text-white print:hidden">
            {current + 1}/{photos.length}
          </span>
          <div className={cn("absolute inset-x-0 flex justify-center gap-1.5 print:hidden", caption ? "top-4" : "bottom-3")}>
            {photos.map((photo, i) => (
              <button
                key={photo}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={tp("show", { number: i + 1, total: photos.length })}
                aria-current={i === current}
                className={cn("h-1.5 rounded-full transition-all", i === current ? "w-5 bg-white" : "w-1.5 bg-white/60 hover:bg-white/80")}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** A conflict in the reader's language; falls back to the engine's English text for unknown ids. */
export function conflictText(conflict: PriorityConflict, tr: Translate) {
  const base = `conflict.${conflict.id}`;
  const has = tr.has(`${base}.title`);
  return {
    title: has ? tr(`${base}.title`) : conflict.title,
    description: has ? tr(`${base}.description`) : conflict.description,
    options: conflict.options.map((option, index) => {
      const key = `${base}.o${index + 1}`;
      const known = has && tr.has(`${key}.label`);
      return {
        label: known ? tr(`${key}.label`) : option.label,
        description: known ? tr(`${key}.description`) : option.description,
        consequence: known ? tr(`${key}.consequence`) : option.longTermConsequence,
      };
    }),
  };
}

/** Must-haves the home lacks (same rule as the scoring engine). */
function missedMustHaves(m: MatchResult, p: UserPriorities): string[] {
  const has = canonicalTagsWithImplied([...m.property.amenities, ...m.property.lifestyleTags]);
  return p.mustHaves.filter((item) => item.trim() && !has.includes(canonicalTag(item)));
}

/**
 * One line about one factor of a home, in the reader's language. Built from
 * the property's own numbers rather than the scoring engine's English
 * explanation strings, so the top of the report is fully translated.
 */
function factorLine(m: MatchResult, f: MatchFactor, p: UserPriorities, tr: Translate, mode: string): string {
  const met = f.score >= 70 && !f.isRisk;
  const prop = m.property;
  const money = (value: number) => (p.housingIntent === "rent" ? tr("perMonth", { price: formatPrice(value) }) : formatPrice(value));
  switch (f.category) {
    case "budget":
      if (prop.price >= p.budgetMin && prop.price <= p.budgetMax) return tr("f.budgetOk", { price: money(prop.price) });
      return prop.price > p.budgetMax
        ? tr("f.budgetOver", { price: money(prop.price), max: money(p.budgetMax) })
        : tr("f.budgetUnder", { price: money(prop.price) });
    case "commute": {
      const minutes = prop.commuteMinutesByMode[p.commuteMode];
      if (minutes === undefined) return tr("f.commuteUnknown");
      return tr(met ? "f.commuteOk" : "f.commuteOver", { minutes, mode, max: p.commuteMaxMinutes });
    }
    case "space":
      if (met) return tr("f.spaceOk", { bedrooms: prop.bedrooms, bathrooms: prop.bathrooms });
      return prop.bedrooms < p.minBedrooms
        ? tr("f.spaceBedrooms", { bedrooms: prop.bedrooms, min: p.minBedrooms })
        : tr("f.spaceBathrooms", { bathrooms: prop.bathrooms, min: p.minBathrooms });
    case "safety":
      return tr(met ? "f.safetyOk" : "f.safetyLow", { score: prop.neighborhoodSafetyScore ?? 0 });
    case "schools":
      return tr(met ? "f.schoolsOk" : "f.schoolsLow", { rating: prop.schoolRating ?? 0 });
    default: {
      if (met) return tr("f.lifestyleOk");
      const wanted = p.lifestyleTags.filter((tag) => tag.trim()).map(canonicalTag);
      const has = prop.lifestyleTags.map(canonicalTag);
      const matched = wanted.filter((tag) => has.includes(tag)).length;
      return matched > 0 ? tr("f.lifestyleSome", { matched, total: wanted.length }) : tr("f.lifestyleLow");
    }
  }
}

/** The home's met and unmet factors, most important first. */
function splitFactors(m: MatchResult) {
  // Weight 0 = not scored (e.g. commute with no workplace given): nothing to say about it.
  const sorted = [...m.factors].filter((f) => f.weight > 0).sort((a, b) => b.weight - a.weight);
  return {
    met: sorted.filter((f) => f.score >= 70 && !f.isRisk),
    unmet: sorted.filter((f) => !(f.score >= 70 && !f.isRisk)),
  };
}

/**
 * The Realt Decision Report: the "heart of the product". Read top to bottom:
 * the decision in one minute, the homes, what we know about you and where it
 * conflicts, then what to check before deciding. Everything comes from the
 * DecisionReport data (services/report/decision-report.ts) plus what the
 * assistant chat learned; nothing is invented here.
 */
/** A report an agency shared with its client through a link: shown read-only. */
export interface SharedReportView {
  report: DecisionReportData;
  context: ReportContext;
  officeName: string;
  expiresAt: string;
}

/** The request the report is built from, using what this browser saved during the chat. */
function reportRequest(): { request: RecommendationRequest; context: ReportContext | null } | null {
  const loaded = loadPriorities();
  const reportContext = loadReportContext();
  if (!loaded) return null;
  return {
    context: reportContext,
    request: {
      priorities: loaded.priorities,
      confidence: loaded.confidence,
      audience: reportContext?.audience,
      place: reportContext?.audience === "broker" ? undefined : reportContext?.place,
      scope: reportContext?.scope,
      commuteKnown: Boolean(reportContext?.profile?.work || reportContext?.profile?.workAddress),
      homeType: homeTypeFromAnswer(reportContext?.profile?.housing),
    },
  };
}

export function DecisionReport({ shared }: { shared?: SharedReportView } = {}) {
  const t = useTranslations("recommendations");
  const tr = useTranslations("report.v2");
  const ta = useTranslations("assistant");
  const locale = useLocale();
  const [state, setState] = useState<LoadState>(shared ? { status: "ready", report: shared.report } : { status: "loading" });
  const [context, setContext] = useState<ReportContext | null>(shared?.context ?? null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  /** Property shown on its own with the full analysis; null = all homes in the grid. */
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    // A shared report arrives ready from the server; nothing to compute here.
    if (shared) return;
    setState({ status: "loading" });
    const built = reportRequest();
    setContext(loadReportContext());
    if (!built) {
      setState({ status: "missing-priorities" });
      return;
    }
    fetch("/api/ai/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(built.request),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(t("error.generic"));
        return (await response.json()) as DecisionReportData;
      })
      .then((report) => setState({ status: "ready", report }))
      .catch((err) => {
        setState({ status: "error", message: err instanceof Error ? err.message : t("error.generic") });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (state.status === "ready") reportRef.current?.focus();
  }, [state.status]);

  const best = state.status === "ready" ? state.report.topMatches[0] : undefined;
  const checklistKey = `realt-ai:checklist:${best?.property.id ?? "none"}`;

  useEffect(() => {
    if (!best) return;
    try {
      const raw = window.localStorage.getItem(checklistKey);
      setChecked(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setChecked({});
    }
  }, [best, checklistKey]);

  const checks = useMemo(() => {
    const tenure = context?.tenure ?? (state.status === "ready" ? state.report.priorities.housingIntent : undefined);
    const base = tenure === "rent" ? RENT_CHECKS : tenure === "buy" ? checksForHomeType(BUY_CHECKS, homeTypeFromAnswer(context?.profile?.housing)) : [];
    return [...base, ...ALL_CHECKS] as string[];
  }, [context, state]);

  function toggleCheck(key: string) {
    setChecked((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(checklistKey, JSON.stringify(next));
      } catch {
        // Storage can be unavailable (private mode); the ticks then last for this visit only.
      }
      return next;
    });
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: tr("title"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The person closed the share sheet; nothing to do.
    }
  }

  if (state.status === "loading") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
        <p>{t("loading")}</p>
      </div>
    );
  }

  if (state.status === "missing-priorities") {
    return (
      <div className="mx-auto max-w-lg py-24 text-center">
        <h1 className="text-xl font-semibold">{t("missing.heading")}</h1>
        <p className="mt-2 text-muted-foreground">{t("missing.description")}</p>
        <Button asChild className="mt-6">
          <Link href="/assistant">{t("missing.cta")}</Link>
        </Button>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-lg py-24 text-center">
        <p role="alert" className="text-destructive">{state.message}</p>
        <Button variant="outline" className="mt-6" onClick={load}>{t("error.retry")}</Button>
      </div>
    );
  }

  const { report } = state;
  const { priorities } = report;
  const tenure = context?.tenure ?? priorities.housingIntent;
  const matches = report.topMatches;
  const compare = matches.slice(0, 3);
  const confidenceBars = Math.max(1, Math.round(report.confidenceScore / 25));
  const modeLabel = ta(`mode_${priorities.commuteMode}` as never);
  const trLoose = tr as unknown as Translate;
  const isBroker = context?.audience === "broker";
  const money = (value: number) => (tenure === "rent" ? tr("perMonth", { price: formatPrice(value) }) : formatPrice(value));
  const scoredCategories = new Set(
    report.topMatches.flatMap((m) => m.factors.filter((factor) => factor.weight > 0).map((factor) => factor.category)),
  );
  const homeType = homeTypeFromAnswer(context?.profile?.housing);
  const conflicts = report.conflicts
    .filter((conflict) => conflictApplies(conflict.id, homeType, tenure))
    .map((conflict) => ({ conflict, text: conflictText(conflict, trLoose) }));
  // Must-haves come from the reading step in English ("parking"): show them in the reader's language.
  const tagLabel = (item: string) => {
    const key = `tags.${canonicalTag(item).replace(/\s+/g, "-")}`;
    return ta.has(key as never) ? ta(key as never) : item;
  };
  const bestFactors = best ? best.factors.filter((f) => f.weight > 0) : [];
  const appreciate = best
    ? bestFactors
        .filter((f) => f.score >= 75 && !f.isRisk)
        .map((f) => `${factorLine(best, f, priorities, trLoose, modeLabel)}. ${tr(`frame.appreciate.${f.category}`)}`)
    : [];
  const regret = best
    ? [
        ...bestFactors.filter((f) => f.isRisk).map((f) => `${factorLine(best, f, priorities, trLoose, modeLabel)}. ${tr(`frame.regret.${f.category}`)}`),
        ...missedMustHaves(best, priorities).map((item) => tr("f.missingMustHave", { item: tagLabel(item) })),
      ]
    : [];
  const openQuestions = [
    ...PRIORITY_FIELD_ORDER.filter((field: PriorityFieldKey) => !report.confidence[field] && !(field === "commute" && !report.commuteKnown)).map(
      (field) => tr(`question.${field}`),
    ),
    ...conflicts.filter(({ conflict }) => conflict.severity !== "low").map(({ text }) => tr("question.conflict", { title: text.title })),
  ].slice(0, 8);
  const emptyText = report.emptyReason
    ? tr(`empty.${isBroker && report.emptyReason === "noneInArea" ? "brokerNoListings" : report.emptyReason}`, { place: context?.place ?? "" })
    : tr("homesEmpty");
  const bestSplit = best ? splitFactors(best) : { met: [], unmet: [] };
  const bestStrengths = best ? bestSplit.met.slice(0, 3).map((f) => factorLine(best, f, priorities, trLoose, modeLabel)) : [];
  const firstSteps = best ? bestSplit.unmet.slice(0, 2).map((f) => factorLine(best, f, priorities, trLoose, modeLabel)) : [];
  const profileEntries = PROFILE_ORDER.filter((key) => context?.profile?.[key]);
  const doneCount = checks.filter((key) => checked[key]).length;
  const headingKey = best ? "headlineBest" : "headlineNone";
  // British English dates ("1 December 2026"), matching the rest of the English copy.
  const generated = new Date(report.generatedAt).toLocaleDateString(locale === "en" ? "en-GB" : locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const kindOf = (m: MatchResult) =>
    m.property.agentKind ?? ((m.property.listingType ?? tenure) === "rent" ? "landlord" : "broker");
  /** The listing's own description, credited to whoever wrote it (agent, landlord or rental site). */
  const agentWords = (m: MatchResult) => {
    const text = m.property.description.trim();
    if (!text) return null;
    return (
      <figure className="border-l-2 border-border pl-4">
        <figcaption className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {tr(`agentWords.${kindOf(m)}`)}
        </figcaption>
        <blockquote className="mt-1.5 line-clamp-4 text-[15px] leading-relaxed text-muted-foreground">
          {tr("agentWords.quote", { text })}
        </blockquote>
      </figure>
    );
  };
  const listingButton = (m: MatchResult) => {
    const kind = kindOf(m);
    const url = m.property.listingUrl;
    if (url) {
      let host = "";
      try {
        host = new URL(url).hostname.replace(/^www\./, "");
      } catch {
        host = "";
      }
      const source = m.property.agentName ?? host;
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between gap-4 rounded-2xl border border-border p-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">{tr("agent.openListing")}</span>
              {source && <span className="block truncate text-sm text-muted-foreground">{source}</span>}
            </span>
          </span>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
          <span className="sr-only">{tr("agent.opensNewTab")}</span>
        </a>
      );
    }
    // An agency's own report needs no "who shows this" line; seekers are told who does.
    if (isBroker) return null;
    return (
      <p className="text-sm text-muted-foreground">
        {m.property.agentName ? tr("agent.shownBy", { name: m.property.agentName }) : tr(`agent.${kind}Text`)}
      </p>
    );
  };
  const nextStepBlock = best ? listingButton(best) : null;
  const factorList = (m: MatchResult, all: boolean) => {
    const split = splitFactors(m);
    const met = all ? split.met : split.met.slice(0, 3);
    const unmet = all ? split.unmet : split.unmet.slice(0, 1);
    return (
      <ul className="space-y-2.5 text-[15px] leading-snug">
        {met.map((f) => (
          <li key={f.category} className="flex gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>{factorLine(m, f, priorities, trLoose, modeLabel)}</span>
          </li>
        ))}
        {unmet.map((f) => (
          <li key={f.category} className="flex gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>{factorLine(m, f, priorities, trLoose, modeLabel)}</span>
          </li>
        ))}
      </ul>
    );
  };
  const focused = matches.find((m) => m.property.id === focusedId) ?? null;
  function openAnalysis(id: string | null) {
    setFocusedId(id);
    document.getElementById("homes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const commuteOf = (m: MatchResult) => m.property.commuteMinutesByMode[priorities.commuteMode];

  return (
    <div ref={reportRef} tabIndex={-1} className="outline-none">
      <PrintExpandDetails />

      {/* Top row: the Realt AI wordmark where the site header shows it, plus save, share and settings */}
      <div className="px-4 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-1 sm:px-5">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Realt AI">
            {context?.audience === "broker" ? <WorkLockup size="md" /> : <Logo className="h-4 sm:h-5" />}
          </Link>
          <div className="flex shrink-0 items-center gap-2 print:hidden">
            {!isBroker && !shared && <SaveSearchButton priorities={priorities} compact />}
            {isBroker && !shared ? (
              <ShareWithClient
                buildInput={() => {
                  const built = reportRequest();
                  return built ? { request: built.request, context: built.context ?? {} } : null;
                }}
              />
            ) : (
              !shared && (
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => void share()} aria-label={tr("share")}>
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{copied ? tr("linkCopied") : tr("share")}</span>
                </Button>
              )
            )}
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => window.print()} aria-label={tr("pdf")}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{tr("pdf")}</span>
            </Button>
            <ReportSettingsMenu />
          </div>
        </div>
        {shared && (
          <p className="mx-auto mt-2 max-w-6xl px-1 text-sm text-muted-foreground sm:px-5">
            {tr("sharedFrom", {
              office: shared.officeName,
              date: new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(
                new Date(shared.expiresAt),
              ),
            })}
          </p>
        )}
      </div>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pb-16 pt-8 sm:px-8 sm:pt-12 print:space-y-10">
        {/* 1. The decision in one minute */}
        <section aria-labelledby="decision-heading">
          <h1 id="decision-heading" className="max-w-4xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {tr(headingKey, { title: best?.property.title ?? "", count: firstSteps.length })}
          </h1>
          <div className="mt-4 max-w-3xl space-y-1 text-base text-muted-foreground sm:text-lg">
            <p>{tr("basis1")}</p>
            <p>{tr("basis2", { date: generated })}</p>
            <p>{tr("basis3")}</p>
          </div>

          <div className="mt-10 flex flex-wrap items-stretch gap-6">
            {best && (
              <article className="flex min-w-0 flex-[999_1_560px] flex-wrap overflow-hidden rounded-3xl border border-border">
                <div className="relative min-h-[260px] flex-[1_1_280px] bg-secondary">
                  <PropertyImage
                    key={best.property.id}
                    property={best.property}
                    className="absolute inset-0 h-full w-full"
                    gallery
                    caption={{ address: best.property.address, city: best.property.city, price: money(best.property.price), area: formatArea(best.property.areaSqm) }}
                  />
                </div>
                <div className="flex flex-[1_1_300px] flex-col gap-4 p-6 sm:p-7">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold tracking-wide text-background">{tr("bestMatch")}</span>
                  </div>
                  <div>
                    <h2 className="text-2xl font-semibold">{best.property.title}</h2>
                  </div>
                  <ul className="space-y-2.5 text-[15px] leading-snug">
                    {bestStrengths.map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                    {firstSteps.slice(0, 1).map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  {agentWords(best)}
                  {nextStepBlock}
                  <a href="#homes" className="mt-auto text-[15px] font-semibold underline underline-offset-4 print:hidden">
                    {tr("compareLink")}
                  </a>
                </div>
              </article>
            )}

            <aside className="flex flex-[1_1_280px] flex-col gap-4">
              <div className="overflow-hidden rounded-3xl border border-border">
                <div className="flex items-center gap-5 p-6">
                  <div className="relative h-24 w-24 shrink-0">
                    <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90" role="img" aria-label={tr("scoreAria", { score: report.realtScore })}>
                      <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8" className="stroke-muted" />
                      <circle
                        cx="50" cy="50" r="44" fill="none" strokeWidth="8" strokeLinecap="round"
                        className="stroke-foreground"
                        strokeDasharray={`${(report.realtScore / 100) * 276.5} 276.5`}
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-3xl font-bold tabular-nums">{best ? report.realtScore : "–"}</span>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Realt Score</p>
                    <p className="mt-1 text-[15px] leading-snug">{best ? tr(`score.${scoreTier(report.realtScore)}`) : tr("score.none")}</p>
                  </div>
                </div>
                <div className="border-t border-border bg-secondary/50 px-6 py-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{tr("confidence")}</p>
                    <div className="flex w-24 gap-1" aria-hidden="true">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < confidenceBars ? "bg-foreground" : "bg-muted")} />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-snug text-muted-foreground">{tr(`confidenceText.${report.confidenceTier}`)}</p>
                </div>
              </div>

              {firstSteps.length > 0 && (
                <div className="rounded-3xl bg-secondary p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{tr("doFirst")}</p>
                  <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px] leading-snug">
                    {firstSteps.map((item) => <li key={item}>{item}</li>)}
                  </ol>
                </div>
              )}

              {best && <MapCard property={best.property} profile={context?.profile} />}
            </aside>
          </div>
        </section>

        {/* 2. The homes */}
        <section id="homes" aria-labelledby="homes-heading" className="scroll-mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{tr("homesEyebrow")}</p>
          <h2 id="homes-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{tr("homesHeading", { count: matches.length })}</h2>

          {matches.length === 0 ? (
            <div className="mt-6 max-w-2xl rounded-2xl bg-secondary p-6">
              <p className="text-[15px] leading-relaxed">{emptyText}</p>
              <Button asChild variant="outline" className="mt-4 rounded-full print:hidden">
                <Link href={isBroker ? "/broker" : "/assistant"}>{tr("empty.cta")}</Link>
              </Button>
            </div>
          ) : focused ? (
            <article className="mt-8 overflow-hidden rounded-3xl border-2 border-foreground motion-ok chat-message-in">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
                <Button variant="ghost" className="rounded-full" onClick={() => openAnalysis(null)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {tr("back")}
                </Button>
                <span className="rounded-full bg-foreground px-3 py-1 text-xs font-bold text-background">
                  {focused.score} · {tr(`tier.${scoreTier(focused.score)}`)}
                </span>
              </div>
              <div className="flex flex-wrap">
                <div className="relative min-h-[280px] flex-[1_1_320px] bg-secondary">
                  <PropertyImage
                    key={focused.property.id}
                    property={focused.property}
                    className="absolute inset-0 h-full w-full"
                    gallery
                    caption={{ address: focused.property.address, city: focused.property.city, price: money(focused.property.price), area: formatArea(focused.property.areaSqm) }}
                  />
                </div>
                <div className="flex flex-[1_1_420px] flex-col gap-5 p-6 sm:p-8">
                  <div>
                    <h3 className="text-2xl font-semibold">{focused.property.title}</h3>
                  </div>
                  {factorList(focused, true)}
                  {agentWords(focused)}
                  {listingButton(focused)}
                </div>
              </div>
              <div className="border-t border-border p-6 sm:p-8">
                <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{tr("analysisHeading")}</h4>
                <div className="mt-4 space-y-4">
                  {[...focused.factors].filter((f) => f.weight > 0).sort((x, y) => y.weight - x.weight).map((f) => (
                    <div key={f.category} className="grid items-center gap-x-4 gap-y-1 [grid-template-columns:8rem_1fr_3rem]">
                      <span className="text-[15px] font-medium">{tr(`cat.${f.category}`)}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <span className="block h-full bg-foreground" style={{ width: `${Math.max(0, Math.min(100, f.score))}%` }} />
                      </span>
                      <span className="text-right text-sm tabular-nums text-muted-foreground">{Math.round(f.score)}</span>
                      <span className="text-sm text-muted-foreground [grid-column:2/4]">
                        {factorLine(focused, f, priorities, trLoose, modeLabel)} · {tr("weight", { weight: f.weight })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          ) : (
            <div className="mt-8 grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
              {matches.map((m, index) => (
                <article
                  key={m.property.id}
                  className={cn("flex flex-col overflow-hidden rounded-3xl border", index === 0 ? "border-2 border-foreground" : "border-border")}
                >
                  <div className="relative aspect-[16/10] bg-secondary">
                    <PropertyImage property={m.property} className="h-full w-full" lazy />
                    <span
                      className={cn(
                        "absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold",
                        index === 0 ? "bg-foreground text-background" : "border border-border bg-background text-foreground",
                      )}
                    >
                      {m.score} · {tr(`tier.${scoreTier(m.score)}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openAnalysis(m.property.id)}
                      className="absolute right-3 top-3 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 text-xs font-semibold text-foreground backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {tr("fullAnalysis")}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col gap-4 p-5">
                    <div>
                      <h3 className="font-semibold">{m.property.title}</h3>
                      <p className="mt-1 text-xl font-bold tracking-tight tabular-nums">{money(m.property.price)}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {m.property.address}, {m.property.city}
                      </p>
                    </div>
                    {factorList(m, false)}
                    {listingButton(m)}
                    <a href="#compare" className="mt-auto text-sm font-semibold underline underline-offset-4 print:hidden">
                      {tr("compareLink")}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}

          {compare.length > 1 && !focused && (
            <div id="compare" className="mt-8 scroll-mt-8 rounded-3xl border border-border p-6">
              <h3 className="text-lg font-semibold">{tr("compareHeading")}</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th scope="col" className="px-3 py-2.5 font-semibold">{tr("youAskedFor")}</th>
                      {compare.map((m) => <th key={m.property.id} scope="col" className="px-3 py-2.5 font-semibold">{m.property.title}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">{tr("rowBudget", { max: money(priorities.budgetMax) })}</th>
                      {compare.map((m) => (
                        <td key={m.property.id} className={cn("px-3 py-2.5", m.property.price > priorities.budgetMax && "text-warning")}>
                          {money(m.property.price)}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-border">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">{tr("rowBedrooms", { min: priorities.minBedrooms })}</th>
                      {compare.map((m) => (
                        <td key={m.property.id} className={cn("px-3 py-2.5", m.property.bedrooms < priorities.minBedrooms && "text-warning")}>
                          {m.property.bedrooms}
                        </td>
                      ))}
                    </tr>
                    {report.commuteKnown && <tr className="border-t border-border">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">{tr("rowCommute", { max: priorities.commuteMaxMinutes })}</th>
                      {compare.map((m) => {
                        const minutes = commuteOf(m);
                        return (
                          <td key={m.property.id} className={cn("px-3 py-2.5", minutes !== undefined && minutes > priorities.commuteMaxMinutes && "text-warning")}>
                            {minutes !== undefined ? tr("minutes", { minutes }) : "–"}
                          </td>
                        );
                      })}
                    </tr>}
                    <tr className="border-t border-border">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">{tr("rowSafety")}</th>
                      {compare.map((m) => <td key={m.property.id} className="px-3 py-2.5">{m.property.neighborhoodSafetyScore === undefined ? "–" : `${m.property.neighborhoodSafetyScore}/100`}</td>)}
                    </tr>
                    <tr className="border-t border-border">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">{tr("rowSchools")}</th>
                      {compare.map((m) => <td key={m.property.id} className="px-3 py-2.5">{m.property.schoolRating === undefined ? "–" : `${m.property.schoolRating}/10`}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* 3. What we know about you, and the trade-offs */}
        <section aria-labelledby="you-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{tr("youEyebrow")}</p>
              <h2 id="you-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{tr("youHeading")}</h2>
            </div>
            {!shared && (
              <Link href={isBroker ? "/broker" : "/assistant"} className="text-[15px] font-semibold underline underline-offset-4 print:hidden">{tr("changeAnswers")}</Link>
            )}
          </div>
          <div className="mt-6 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            <div className="rounded-2xl bg-secondary p-5">
              <p className="text-xs font-semibold uppercase text-muted-foreground">{tr("cat.budget")}</p>
              <p className="mt-2 text-[15px]">
                {priorities.budgetMin === Math.round(priorities.budgetMax * 0.7)
                  ? tr("upTo", { max: money(priorities.budgetMax) })
                  : tenure === "rent"
                    ? tr("perMonth", { price: `${formatPrice(priorities.budgetMin)} – ${formatPrice(priorities.budgetMax)}` })
                    : `${formatPrice(priorities.budgetMin)} – ${formatPrice(priorities.budgetMax)}`}
              </p>
            </div>
            <div className="rounded-2xl bg-secondary p-5">
              <p className="text-xs font-semibold uppercase text-muted-foreground">{tr("cat.commute")}</p>
              <p className="mt-2 text-[15px]">
                {report.commuteKnown
                  ? tr("commuteValue", { minutes: priorities.commuteMaxMinutes, mode: ta(`mode_${priorities.commuteMode}`) })
                  : tr("commuteNoWorkplace")}
              </p>
            </div>
            <div className="rounded-2xl bg-secondary p-5">
              <p className="text-xs font-semibold uppercase text-muted-foreground">{tr("cat.space")}</p>
              <p className="mt-2 text-[15px]">{tr("spaceValue", { bedrooms: priorities.minBedrooms, bathrooms: priorities.minBathrooms })}</p>
            </div>
            {profileEntries.map((key) => (
              <div key={key} className="rounded-2xl bg-secondary p-5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">{ta(`profile_${key}`)}</p>
                <p className="mt-2 text-[15px]">{context?.profile?.[key]}</p>
              </div>
            ))}
          </div>

          <h3 className="mt-14 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{tr("weightsEyebrow")}</h3>
          <div className="mt-4 max-w-2xl space-y-3">
            {report.priorityRanking
              // Only what actually counted: e.g. commute without a workplace, or safety and
              // schools for an agency's own homes (no data yet), are left out of the score.
              .filter((entry) => scoredCategories.size === 0 || scoredCategories.has(entry.category))
              .map((entry) => (
              <div key={entry.category} className="flex items-center gap-4">
                <span className="w-28 text-[15px]">{tr(`cat.${entry.category}`)}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span className="block h-full bg-foreground" style={{ width: `${(entry.importance / 5) * 100}%` }} />
                </span>
                <span className="w-10 text-right text-sm text-muted-foreground">{entry.importance}/5</span>
              </div>
            ))}
          </div>

          {conflicts.length > 0 && (
            <>
              <h3 className="mt-14 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{tr("tradeoffsEyebrow")}</h3>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{tr("tradeoffsHeading")}</p>
              <div className="mt-5 space-y-3">
                {conflicts.map(({ conflict, text }, index) => (
                  <details key={conflict.id} open={index === 0} className="rounded-2xl border border-border px-6 py-5">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="text-[17px] font-semibold">{text.title}</span>
                      <span className={cn("text-xs font-semibold", conflict.severity === "high" ? "text-warning" : "text-muted-foreground")}>
                        {tr(`severity.${conflict.severity}`)}
                      </span>
                    </summary>
                    <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{text.description}</p>
                    <div className="mt-4 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
                      {text.options.map((option) => (
                        <div key={option.label} className="rounded-xl bg-secondary p-4">
                          <p className="text-[15px] font-semibold">{option.label}</p>
                          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{option.description}</p>
                          <p className="mt-2 text-sm leading-relaxed">{option.consequence}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </>
          )}

          <div className="mt-10 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
            <div className="rounded-2xl border border-border p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-success">{tr("appreciate")}</p>
              {appreciate.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-snug">
                  {appreciate.map((item) => <li key={item}>{item}</li>)}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">{tr("appreciateEmpty")}</p>
              )}
            </div>
            <div className="rounded-2xl border border-border p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-warning">{tr("regret")}</p>
              {regret.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-snug">
                  {regret.map((item) => <li key={item}>{item}</li>)}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">{tr("regretEmpty")}</p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Before you decide */}
        <section aria-labelledby="check-heading" className="flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-[999_1_560px]">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{tr("checkEyebrow")}</p>
            <h2 id="check-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {best ? tr("checkHeadingFor", { title: best.property.title }) : tr("checkHeading")}
            </h2>
            <p className="mt-2 text-[15px] text-muted-foreground">{tr("checkProgress", { done: doneCount, total: checks.length })}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span className="block h-full bg-foreground transition-all" style={{ width: `${(doneCount / Math.max(1, checks.length)) * 100}%` }} />
            </div>
            <ul className="mt-5 space-y-2">
              {checks.map((key) => (
                <li key={key} className="rounded-2xl border border-border px-4 py-3.5">
                  <label className="flex cursor-pointer items-start gap-3.5 text-[15px] leading-snug">
                    <input
                      type="checkbox"
                      checked={Boolean(checked[key])}
                      onChange={() => toggleCheck(key)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-foreground"
                    />
                    <span className={cn(checked[key] && "text-muted-foreground line-through")}>{ta(key as never)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <aside className="flex flex-[1_1_300px] flex-col gap-4">
            {openQuestions.length > 0 && (
              <div className="rounded-3xl border border-border p-6">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{tr("openQuestions")}</h3>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-snug">
                  {openQuestions.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            )}
            {!shared && (
            <div className="rounded-3xl bg-secondary p-6 print:hidden">
              <h3 className="text-lg font-semibold">{tr("askHeading")}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{tr("askHint")}</p>
              <Button asChild className="mt-4 rounded-full">
                <Link href={isBroker ? "/broker" : "/assistant"}>
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  {tr("askCta")}
                </Link>
              </Button>
            </div>
            )}
          </aside>
        </section>

        {shared && (
          <section className="rounded-2xl border border-border p-5 text-sm leading-relaxed" aria-labelledby="shared-privacy">
            <h2 id="shared-privacy" className="font-semibold">{tr("sharedPrivacy.title")}</h2>
            <p className="mt-1.5 text-muted-foreground">{tr("sharedPrivacy.text", { office: shared.officeName })}</p>
          </section>
        )}
        <p className="border-t border-border pt-6 text-xs leading-relaxed text-muted-foreground">
          {isBroker ? tr("disclaimerBroker") : tr("disclaimer")}
        </p>
      </div>
    </div>
  );
}
