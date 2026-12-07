"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Home, ImagePlus, Loader2, MapPinOff, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WorkLockup } from "@/features/assistant/work-intro";
import { Link } from "@/i18n/navigation";
import { HOME_TYPES, type HomeType } from "@/lib/home-type";
import { cn } from "@/lib/utils";
import type { BrokerOfficeInfo } from "@/types/broker";
import type { BrokerListing, BrokerListingInput } from "@/types/broker-listing";

/** Features the matching already understands (same keys as the listing data). */
const AMENITIES = [
  "balcony",
  "elevator",
  "parking",
  "garage",
  "garden",
  "dishwasher",
  "washing machine",
  "storage unit",
  "fireplace",
] as const;
const AMENITY_KEYS: Record<(typeof AMENITIES)[number], string> = {
  balcony: "balcony",
  elevator: "elevator",
  parking: "parking",
  garage: "garage",
  garden: "garden",
  dishwasher: "dishwasher",
  "washing machine": "washingMachine",
  "storage unit": "storageUnit",
  fireplace: "fireplace",
};
const AREA_TAGS = ["quiet", "walkable", "family-friendly", "near-parks", "nature", "city-center", "urban", "suburban"] as const;
const AREA_TAG_KEYS: Record<(typeof AREA_TAGS)[number], string> = {
  quiet: "quiet",
  walkable: "walkable",
  "family-friendly": "familyFriendly",
  "near-parks": "nearParks",
  nature: "nature",
  "city-center": "cityCenter",
  urban: "urban",
  suburban: "suburban",
};

type Draft = {
  title: string;
  address: string;
  area: string;
  city: string;
  price: string;
  bedrooms: string;
  bathrooms: string;
  areaSqm: string;
  yearBuilt: string;
  propertyType: HomeType | null;
  description: string;
  listingUrl: string;
  amenities: string[];
  lifestyleTags: string[];
  published: boolean;
};

type Editing = { mode: "new" } | { mode: "edit"; listing: BrokerListing; justCreated?: boolean } | null;

/** Most photos one home can have (same as the server). */
const MAX_PHOTOS = 12;
/** Photos are shrunk in the browser to at most this many pixels on the long side before upload. */
const MAX_PHOTO_SIDE = 2000;

function emptyDraft(city: string): Draft {
  return {
    title: "",
    address: "",
    area: "",
    city,
    price: "",
    bedrooms: "",
    bathrooms: "1",
    areaSqm: "",
    yearBuilt: "",
    propertyType: null,
    description: "",
    listingUrl: "",
    amenities: [],
    lifestyleTags: [],
    published: true,
  };
}

function draftFrom(listing: BrokerListing, decimalComma: boolean): Draft {
  return {
    title: listing.title,
    address: listing.address,
    area: listing.area,
    city: listing.city,
    price: String(listing.price),
    bedrooms: String(listing.bedrooms),
    bathrooms: String(listing.bathrooms),
    areaSqm: decimalComma ? String(listing.areaSqm).replace(".", ",") : String(listing.areaSqm),
    yearBuilt: listing.yearBuilt === null ? "" : String(listing.yearBuilt),
    propertyType: listing.propertyType ?? null,
    description: listing.description,
    listingUrl: listing.listingUrl ?? "",
    amenities: listing.amenities,
    lifestyleTags: listing.lifestyleTags,
    published: listing.published,
  };
}

/** "1 950 000" or "1950000 kr" → 1950000. Spaces, dots and "kr" are ignored. */
function toNumber(value: string): number {
  const cleaned = value.replace(/kr|\s| /gi, "").replace(",", ".");
  return cleaned === "" ? Number.NaN : Number(cleaned);
}

/** Turns the form into what the API expects, or names the first field that is wrong. */
function toInput(draft: Draft): { ok: true; input: BrokerListingInput } | { ok: false; field: keyof Draft } {
  const price = toNumber(draft.price);
  const bedrooms = toNumber(draft.bedrooms);
  const bathrooms = toNumber(draft.bathrooms);
  const areaSqm = toNumber(draft.areaSqm);
  const yearBuilt = draft.yearBuilt.trim() === "" ? null : toNumber(draft.yearBuilt);
  const listingUrl = draft.listingUrl.trim() === "" ? null : draft.listingUrl.trim();

  if (!draft.title.trim()) return { ok: false, field: "title" };
  if (!draft.address.trim()) return { ok: false, field: "address" };
  if (!draft.city.trim()) return { ok: false, field: "city" };
  if (!Number.isInteger(price) || price <= 0) return { ok: false, field: "price" };
  if (!Number.isInteger(bedrooms) || bedrooms < 0 || bedrooms > 30) return { ok: false, field: "bedrooms" };
  if (!Number.isInteger(bathrooms) || bathrooms < 0 || bathrooms > 20) return { ok: false, field: "bathrooms" };
  if (!Number.isFinite(areaSqm) || areaSqm <= 0 || areaSqm > 10_000) return { ok: false, field: "areaSqm" };
  if (yearBuilt !== null && (!Number.isInteger(yearBuilt) || yearBuilt < 1200 || yearBuilt > 2100)) {
    return { ok: false, field: "yearBuilt" };
  }
  if (listingUrl !== null && !/^https:\/\/\S+$/i.test(listingUrl)) return { ok: false, field: "listingUrl" };

  return {
    ok: true,
    input: {
      title: draft.title.trim(),
      address: draft.address.trim(),
      area: draft.area.trim(),
      city: draft.city.trim(),
      latitude: null,
      longitude: null,
      price,
      bedrooms,
      bathrooms,
      areaSqm: Math.round(areaSqm * 10) / 10,
      yearBuilt,
      propertyType: draft.propertyType,
      amenities: draft.amenities,
      lifestyleTags: draft.lifestyleTags,
      description: draft.description.trim(),
      listingUrl,
      published: draft.published,
    },
  };
}

/**
 * "Våra bostäder" in Realt AI Work: the signed-in agency's own homes for
 * sale, which its chat matches clients against.
 */
export function BrokerListingsManager() {
  const t = useTranslations("brokerListings");
  const [office, setOffice] = useState<BrokerOfficeInfo | null>(null);
  const [listings, setListings] = useState<BrokerListing[]>([]);
  const [status, setStatus] = useState<"loading" | "signedOut" | "ready" | "error">("loading");
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const session = await fetch("/api/broker/session");
      if (!session.ok) {
        setStatus("signedOut");
        return;
      }
      const { office: found } = (await session.json()) as { office: BrokerOfficeInfo };
      setOffice(found);
      const response = await fetch("/api/broker/listings");
      if (response.status === 401) {
        setStatus("signedOut");
        return;
      }
      if (!response.ok) throw new Error("load failed");
      const data = (await response.json()) as { listings: BrokerListing[] };
      setListings(data.listings);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function togglePublished(listing: BrokerListing) {
    setBusyId(listing.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/broker/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !listing.published }),
      });
      if (!response.ok) throw new Error("update failed");
      const { listing: updated } = (await response.json()) as { listing: BrokerListing };
      setListings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch {
      setNotice(t("errorGeneric"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setNotice(null);
    try {
      const response = await fetch(`/api/broker/listings/${id}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw new Error("delete failed");
      setListings((current) => current.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
    } catch {
      setNotice(t("errorGeneric"));
    } finally {
      setBusyId(null);
    }
  }

  function upsert(listing: BrokerListing) {
    setListings((current) => {
      const exists = current.some((item) => item.id === listing.id);
      return exists ? current.map((item) => (item.id === listing.id ? listing : item)) : [listing, ...current];
    });
  }

  function saved(listing: BrokerListing, created: boolean) {
    upsert(listing);
    // A new home stays open so photos can be added right away.
    setEditing(created ? { mode: "edit", listing, justCreated: true } : null);
  }

  const shown = listings.filter((listing) => listing.published).length;

  return (
    <main className="fixed inset-0 z-50 overflow-y-auto bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/broker"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("backToChat")}
          </Link>
          <WorkLockup />
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {status === "loading" && (
          <div className="flex justify-center py-24" role="status" aria-label={t("loading")}>
            <Loader2 className="motion-ok h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        )}

        {status === "signedOut" && (
          <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
            <h1 className="text-xl font-semibold tracking-tight">{t("signedOutTitle")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t("signedOutText")}</p>
            <Button asChild className="mt-6">
              <Link href="/broker">{t("signIn")}</Link>
            </Button>
          </div>
        )}

        {status === "error" && (
          <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
            <h1 className="text-xl font-semibold tracking-tight">{t("errorTitle")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t("errorGeneric")}</p>
            <Button
              className="mt-6"
              onClick={() => {
                setStatus("loading");
                void load();
              }}
            >
              {t("retry")}
            </Button>
          </div>
        )}

        {status === "ready" && office && (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{office.name}</p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight">{t("title")}</h1>
                <p className="mt-2 max-w-xl text-sm text-muted-foreground">{t("subtitle")}</p>
                {listings.length > 0 && (
                  <p className="mt-3 text-sm font-medium">{t("count", { total: listings.length, shown })}</p>
                )}
              </div>
              <Button onClick={() => setEditing({ mode: "new" })} className="shrink-0">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("add")}
              </Button>
            </div>

            {notice && (
              <p role="alert" className="mt-6 rounded-xl border border-destructive/40 px-4 py-3 text-sm text-destructive">
                {notice}
              </p>
            )}

            {listings.length === 0 ? (
              <div className="mt-10 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
                <Home className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-semibold">{t("emptyTitle")}</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{t("emptyText")}</p>
                <Button className="mt-6" onClick={() => setEditing({ mode: "new" })}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("addFirst")}
                </Button>
              </div>
            ) : (
              <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
                {listings.map((listing) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    busy={busyId === listing.id}
                    confirmingDelete={confirmDeleteId === listing.id}
                    onEdit={() => setEditing({ mode: "edit", listing })}
                    onTogglePublished={() => void togglePublished(listing)}
                    onAskDelete={() => setConfirmDeleteId(listing.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => void remove(listing.id)}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {office && (
        <ListingDialog
          key={editing?.mode === "edit" ? editing.listing.id : (editing?.mode ?? "closed")}
          editing={editing}
          officeCity={office.city}
          onClose={() => setEditing(null)}
          onSaved={saved}
          onPhotosChanged={(listing) => {
            upsert(listing);
            setEditing((current) => (current?.mode === "edit" ? { ...current, listing } : current));
          }}
        />
      )}
    </main>
  );
}

function ListingCard({
  listing,
  busy,
  confirmingDelete,
  onEdit,
  onTogglePublished,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  listing: BrokerListing;
  busy: boolean;
  confirmingDelete: boolean;
  onEdit: () => void;
  onTogglePublished: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const t = useTranslations("brokerListings");
  const locale = useLocale();
  const numberLocale = locale === "sv" ? "sv-SE" : "en-GB";
  const money = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });
  const area = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 1 }).format(listing.areaSqm);
  const sameAsCity = listing.area.trim().toLowerCase() === listing.city.trim().toLowerCase();
  const place = [sameAsCity ? "" : listing.area, listing.city].filter(Boolean).join(", ");

  return (
    <li
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm",
        !listing.published && "opacity-70",
      )}
    >
      {listing.photos[0] && (
        <div className="-mx-5 -mt-5 mb-4 aspect-[16/9] overflow-hidden rounded-t-2xl bg-secondary">
          {/* eslint-disable-next-line @next/next/no-img-element -- the agency's own uploads in Supabase Storage */}
          <img src={listing.photos[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold tracking-tight">{listing.title}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {listing.address}
            {place && `, ${place}`}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium",
            listing.published ? "border-border" : "border-dashed border-border text-muted-foreground",
          )}
        >
          {listing.published ? t("statusShown") : t("statusHidden")}
        </span>
      </div>

      <p className="mt-4 text-xl font-semibold">{t("price", { price: money.format(listing.price) })}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {listing.propertyType && `${t(`types.${listing.propertyType}`)} · `}
        {t("facts", { bedrooms: listing.bedrooms, bathrooms: listing.bathrooms, area })}
        {listing.yearBuilt !== null && ` · ${t("built", { year: listing.yearBuilt })}`}
      </p>

      {(listing.latitude === null || listing.longitude === null) && (
        <p className="mt-3 flex items-start gap-2 text-xs text-warning">
          <MapPinOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("noLocation")}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {confirmingDelete ? (
          <>
            <span className="mr-auto text-sm font-medium">{t("deleteConfirm")}</span>
            <Button variant="outline" size="sm" onClick={onCancelDelete} disabled={busy}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" size="sm" onClick={onConfirmDelete} disabled={busy}>
              {busy && <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />}
              {t("deleteYes")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={onEdit} disabled={busy}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("edit")}
            </Button>
            <Button variant="outline" size="sm" onClick={onTogglePublished} disabled={busy}>
              {listing.published ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
              {listing.published ? t("hide") : t("show")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onAskDelete}
              disabled={busy}
              className="ml-auto text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("delete")}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function ListingDialog({
  editing,
  officeCity,
  onClose,
  onSaved,
  onPhotosChanged,
}: {
  editing: Editing;
  officeCity: string;
  onClose: () => void;
  onSaved: (listing: BrokerListing, created: boolean) => void;
  onPhotosChanged: (listing: BrokerListing) => void;
}) {
  const t = useTranslations("brokerListings");
  const locale = useLocale();
  const [draft, setDraft] = useState<Draft>(() =>
    editing?.mode === "edit" ? draftFrom(editing.listing, locale === "sv") : emptyDraft(officeCity),
  );
  const [invalidField, setInvalidField] = useState<keyof Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (invalidField === key) {
      setInvalidField(null);
      setError(null);
    }
  };
  const toggle = (key: "amenities" | "lifestyleTags", value: string) =>
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value],
    }));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editing) return;
    const result = toInput(draft);
    if (!result.ok) {
      setInvalidField(result.field);
      setError(t(`invalid.${result.field}` as Parameters<typeof t>[0]));
      document.getElementById(`listing-${result.field}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        editing.mode === "edit" ? `/api/broker/listings/${editing.listing.id}` : "/api/broker/listings",
        {
          method: editing.mode === "edit" ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(result.input),
        },
      );
      if (response.status === 409) {
        setError(t("errorLimit"));
        return;
      }
      if (!response.ok) throw new Error("save failed");
      const { listing } = (await response.json()) as { listing: BrokerListing };
      onSaved(listing, editing.mode === "new");
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof Draft) => ({
    id: `listing-${name}`,
    "aria-invalid": invalidField === name || undefined,
    className: cn(invalidField === name && "border-destructive"),
  });
  const chipClass = (selected: boolean) =>
    cn(
      "rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      selected ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
    );

  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing?.mode === "edit" ? t("editTitle") : t("addTitle")}</DialogTitle>
          <DialogDescription>
            {editing?.mode === "edit" && editing.justCreated ? t("createdAddPhotos") : t("formDescription")}
          </DialogDescription>
        </DialogHeader>

        {editing?.mode === "edit" ? (
          <PhotoManager listing={editing.listing} onChanged={onPhotosChanged} />
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            {t("photos.afterSave")}
          </p>
        )}

        <form onSubmit={submit} noValidate className="mt-4 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="listing-title">{t("fields.title")}</Label>
            <Input
              {...field("title")}
              value={draft.title}
              onChange={(event) => set("title", event.target.value)}
              placeholder={t("placeholders.title")}
              maxLength={120}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="listing-address">{t("fields.address")}</Label>
              <Input
                {...field("address")}
                value={draft.address}
                onChange={(event) => set("address", event.target.value)}
                placeholder={t("placeholders.address")}
                autoComplete="off"
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-area">{t("fields.area")}</Label>
              <Input
                {...field("area")}
                value={draft.area}
                onChange={(event) => set("area", event.target.value)}
                placeholder={t("placeholders.area")}
                maxLength={80}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-city">{t("fields.city")}</Label>
              <Input
                {...field("city")}
                value={draft.city}
                onChange={(event) => set("city", event.target.value)}
                maxLength={80}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="listing-price">{t("fields.price")}</Label>
              <Input
                {...field("price")}
                inputMode="numeric"
                value={draft.price}
                onChange={(event) => set("price", event.target.value)}
                placeholder={t("placeholders.price")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-bedrooms">{t("fields.bedrooms")}</Label>
              <Input
                {...field("bedrooms")}
                inputMode="numeric"
                value={draft.bedrooms}
                onChange={(event) => set("bedrooms", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-bathrooms">{t("fields.bathrooms")}</Label>
              <Input
                {...field("bathrooms")}
                inputMode="numeric"
                value={draft.bathrooms}
                onChange={(event) => set("bathrooms", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-areaSqm">{t("fields.areaSqm")}</Label>
              <Input
                {...field("areaSqm")}
                inputMode="decimal"
                value={draft.areaSqm}
                onChange={(event) => set("areaSqm", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing-yearBuilt">{t("fields.yearBuilt")}</Label>
              <Input
                {...field("yearBuilt")}
                inputMode="numeric"
                value={draft.yearBuilt}
                onChange={(event) => set("yearBuilt", event.target.value)}
                placeholder={t("placeholders.optional")}
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("fields.propertyType")}</legend>
            <div className="flex flex-wrap gap-2">
              {HOME_TYPES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.propertyType === value}
                  onClick={() => set("propertyType", draft.propertyType === value ? null : value)}
                  className={chipClass(draft.propertyType === value)}
                >
                  {t(`types.${value}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("fields.amenities")}</legend>
            <div className="flex flex-wrap gap-2">
              {AMENITIES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.amenities.includes(value)}
                  onClick={() => toggle("amenities", value)}
                  className={chipClass(draft.amenities.includes(value))}
                >
                  {t(`amenity.${AMENITY_KEYS[value]}` as Parameters<typeof t>[0])}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("fields.areaTags")}</legend>
            <div className="flex flex-wrap gap-2">
              {AREA_TAGS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.lifestyleTags.includes(value)}
                  onClick={() => toggle("lifestyleTags", value)}
                  className={chipClass(draft.lifestyleTags.includes(value))}
                >
                  {t(`areaTag.${AREA_TAG_KEYS[value]}` as Parameters<typeof t>[0])}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="listing-description">{t("fields.description")}</Label>
            <Textarea
              {...field("description")}
              value={draft.description}
              onChange={(event) => set("description", event.target.value)}
              placeholder={t("placeholders.description")}
              maxLength={4000}
              rows={4}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="listing-listingUrl">{t("fields.listingUrl")}</Label>
            <Input
              {...field("listingUrl")}
              type="url"
              value={draft.listingUrl}
              onChange={(event) => set("listingUrl", event.target.value)}
              placeholder="https://"
              maxLength={500}
            />
          </div>

          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={draft.published}
              onChange={(event) => set("published", event.target.checked)}
              className="h-4 w-4 accent-foreground"
            />
            {t("fields.published")}
          </label>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />}
              {editing?.mode === "edit" ? t("save") : t("addSubmit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Shrinks a photo in the browser so large phone pictures upload quickly. Falls back to the original file. */
async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type PhotoError = "type" | "size" | "tooMany" | "unavailable" | "generic";

/** Upload, reorder and remove a home's photos. The first photo is the cover in the decision report. */
function PhotoManager({ listing, onChanged }: { listing: BrokerListing; onChanged: (listing: BrokerListing) => void }) {
  const t = useTranslations("brokerListings.photos");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [error, setError] = useState<PhotoError | null>(null);
  const inputId = `photos-${listing.id}`;
  const room = MAX_PHOTOS - listing.photos.length;

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const chosen = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setError("tooMany");
    let latest = listing;
    for (const [index, original] of chosen.entries()) {
      setProgress({ done: index, total: chosen.length });
      const body = new FormData();
      body.append("file", await shrinkPhoto(original));
      try {
        const response = await fetch(`/api/broker/listings/${listing.id}/photos`, { method: "POST", body });
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          const reason = data.error;
          setError(reason === "type" || reason === "size" || reason === "tooMany" || reason === "unavailable" ? reason : "generic");
          if (reason === "unavailable" || reason === "tooMany") break;
          continue;
        }
        latest = ((await response.json()) as { listing: BrokerListing }).listing;
        onChanged(latest);
      } catch {
        setError("generic");
        break;
      }
    }
    setProgress(null);
  }

  async function savePhotos(photos: string[], url: string) {
    setBusyUrl(url);
    setError(null);
    try {
      const response = await fetch(`/api/broker/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos }),
      });
      if (!response.ok) throw new Error("save failed");
      onChanged(((await response.json()) as { listing: BrokerListing }).listing);
    } catch {
      setError("generic");
    } finally {
      setBusyUrl(null);
    }
  }

  return (
    <section className="mt-4 space-y-3" aria-labelledby={`${inputId}-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id={`${inputId}-heading`} className="text-sm font-medium">
            {t("heading")}
          </h3>
          <p className="text-xs text-muted-foreground">{t("hint", { max: MAX_PHOTOS })}</p>
        </div>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          disabled={progress !== null || room <= 0}
          onChange={(event) => {
            void upload(event.target.files);
            event.target.value = "";
          }}
        />
        <label
          htmlFor={inputId}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-input px-3 text-sm font-medium hover:bg-accent focus-within:ring-2 focus-within:ring-ring",
            (progress !== null || room <= 0) && "pointer-events-none opacity-50",
          )}
        >
          {progress ? (
            <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          )}
          {progress ? t("uploading", { done: progress.done + 1, total: progress.total }) : t("add")}
        </label>
      </div>

      {listing.photos.length === 0 ? (
        <label
          htmlFor={inputId}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground hover:bg-muted"
        >
          <ImagePlus className="h-6 w-6" aria-hidden="true" />
          {t("empty")}
        </label>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {listing.photos.map((url, index) => (
            <li key={url} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-secondary">
              {/* eslint-disable-next-line @next/next/no-img-element -- the agency's own uploads in Supabase Storage */}
              <img src={url} alt={t("alt", { number: index + 1 })} className="h-full w-full object-cover" />
              {index === 0 && (
                <span className="absolute left-2 top-2 rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-background">
                  {t("cover")}
                </span>
              )}
              <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1.5">
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() => void savePhotos([url, ...listing.photos.filter((item) => item !== url)], url)}
                    disabled={busyUrl !== null}
                    aria-label={t("makeCover", { number: index + 1 })}
                    title={t("makeCoverShort")}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Star className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void savePhotos(listing.photos.filter((item) => item !== url), url)}
                  disabled={busyUrl !== null}
                  aria-label={t("remove", { number: index + 1 })}
                  title={t("removeShort")}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {busyUrl === url ? (
                    <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <X className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {t(`error.${error}`)}
        </p>
      )}
    </section>
  );
}
