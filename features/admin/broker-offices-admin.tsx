"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, KeyRound, Loader2, Power, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { BrokerOfficeAdmin } from "@/types/broker";

type LoadState = "loading" | "ready" | "forbidden" | "noDatabase" | "error";
type NewCode = { officeId: string; name: string; city: string; code: string; password: string };

/**
 * Admin page for Realt AI Work: add an agency once it has paid, hand it the
 * access code (shown only once), switch it off, give it a new code or remove it.
 */
export function BrokerOfficesAdmin() {
  const t = useTranslations("admin");
  const [state, setState] = useState<LoadState>("loading");
  const [offices, setOffices] = useState<BrokerOfficeAdmin[]>([]);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<NewCode | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/offices", { cache: "no-store" });
      if (response.status === 403) return setState("forbidden");
      if (response.status === 503) return setState("noDatabase");
      if (!response.ok) return setState("error");
      const data = (await response.json()) as { offices: BrokerOfficeAdmin[] };
      setOffices(data.offices);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setFormError(null);
    try {
      const response = await fetch("/api/admin/offices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, city }),
      });
      const data = (await response.json()) as { office?: BrokerOfficeAdmin; code?: string; password?: string; error?: string };
      if (response.ok && data.office && data.code && data.password) {
        setOffices((prev) => [data.office as BrokerOfficeAdmin, ...prev]);
        setNewCode({
          officeId: data.office.id,
          name: data.office.name,
          city: data.office.city,
          code: data.code,
          password: data.password,
        });
        setName("");
        setCity("");
        return;
      }
      setFormError(t(data.error === "duplicate" ? "errorDuplicate" : data.error === "invalid" ? "errorInvalid" : "errorGeneric"));
    } catch {
      setFormError(t("errorGeneric"));
    } finally {
      setCreating(false);
    }
  }

  async function patch(office: BrokerOfficeAdmin, body: { active: boolean } | { resetCode: true }) {
    setBusyId(office.id);
    try {
      const response = await fetch(`/api/admin/offices/${office.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error();
      if ("resetCode" in body) {
        const data = (await response.json()) as { code: string; password: string };
        setNewCode({ officeId: office.id, name: office.name, city: office.city, code: data.code, password: data.password });
      } else {
        setOffices((prev) => prev.map((o) => (o.id === office.id ? { ...o, active: body.active } : o)));
      }
    } catch {
      setFormError(t("errorGeneric"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(office: BrokerOfficeAdmin) {
    setBusyId(office.id);
    try {
      const response = await fetch(`/api/admin/offices/${office.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setOffices((prev) => prev.filter((o) => o.id !== office.id));
      if (newCode?.officeId === office.id) setNewCode(null);
    } catch {
      setFormError(t("errorGeneric"));
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground">
      <div className="mx-auto w-full max-w-3xl space-y-8">
        <header>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </header>

        {state === "loading" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />
            {t("loading")}
          </p>
        )}
        {state === "forbidden" && <Notice title={t("forbiddenTitle")} text={t("forbiddenText")} back={t("back")} />}
        {state === "noDatabase" && <Notice title={t("noDatabaseTitle")} text={t("noDatabaseText")} back={t("back")} />}
        {state === "error" && <Notice title={t("errorTitle")} text={t("errorGeneric")} back={t("back")} />}

        {state === "ready" && (
          <>
            <section aria-labelledby="new-office" className="space-y-4 rounded-2xl border border-border bg-card p-5">
              <h2 id="new-office" className="text-base font-semibold">
                {t("newTitle")}
              </h2>
              <form onSubmit={create} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="office-name">{t("name")}</Label>
                  <Input
                    id="office-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("namePlaceholder")}
                    maxLength={120}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="office-city">{t("city")}</Label>
                  <Input
                    id="office-city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    placeholder={t("cityPlaceholder")}
                    maxLength={80}
                    required
                  />
                </div>
                <Button type="submit" disabled={creating || name.trim().length < 2 || city.trim().length < 2}>
                  {creating && <Loader2 className="motion-ok h-4 w-4 animate-spin" aria-hidden="true" />}
                  {t("create")}
                </Button>
              </form>
              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}
            </section>

            {newCode && <CodeCard code={newCode} onDone={() => setNewCode(null)} />}

            <section aria-labelledby="office-list" className="space-y-3">
              <h2 id="office-list" className="text-base font-semibold">
                {t("listTitle", { count: offices.length })}
              </h2>
              {offices.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  {t("empty")}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
                  {offices.map((office) => {
                    const busy = busyId === office.id;
                    const confirming = confirmDeleteId === office.id;
                    return (
                      <li key={office.id} className="flex flex-wrap items-center gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{office.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {office.city} · {new Date(office.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-medium",
                            office.active ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {office.active ? t("statusActive") : t("statusOff")}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => void patch(office, { active: !office.active })}
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            {office.active ? t("turnOff") : t("turnOn")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => void patch(office, { resetCode: true })}
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("newCode")}
                          </Button>
                          {confirming ? (
                            <>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={busy}
                                onClick={() => void remove(office)}
                              >
                                {t("confirmDelete")}
                              </Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                                {t("cancel")}
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(office.id)}
                              aria-label={t("deleteLabel", { name: office.name })}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function CodeCard({ code, onDone }: { code: NewCode; onDone: () => void }) {
  const t = useTranslations("admin");
  const [copied, setCopied] = useState(false);
  const loginText = t("copyText", { name: code.name, code: code.code, password: code.password });

  async function copy() {
    try {
      await navigator.clipboard.writeText(loginText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      aria-live="polite"
      className="space-y-3 rounded-2xl border border-primary/40 bg-primary/5 p-5"
    >
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{t("codeTitle", { name: code.name })}</h2>
        <p className="text-sm text-muted-foreground">{t("codeText")}</p>
      </div>
      <p className="select-all rounded-xl bg-background px-4 py-3 text-center font-mono text-2xl font-semibold tracking-[0.2em]">
        {code.code}
      </p>
      <p className="select-all rounded-xl bg-background px-4 py-3 text-center font-mono text-xl font-semibold tracking-[0.15em]">
        {code.password}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? t("copied") : t("copy")}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("done")}
        </Button>
      </div>
    </section>
  );
}

function Notice({ title, text, back }: { title: string; text: string; back: string }) {
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-6">
      <h2 className="font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{text}</p>
      <Link href="/" className="inline-block text-sm underline underline-offset-4">
        {back}
      </Link>
    </div>
  );
}
