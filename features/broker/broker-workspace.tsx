"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { AssistantChat } from "@/features/assistant/assistant-chat";
import type { BrokerOfficeInfo } from "@/types/broker";

type LoginError = "invalid" | "tooMany" | "unavailable" | "generic";

/**
 * Realt AI Work: an agency signs in with its name, town and the access code
 * we gave it, then gets the chat that searches its own listings in its town.
 */
export function BrokerWorkspace() {
  const [office, setOffice] = useState<BrokerOfficeInfo | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/broker/session")
      .then(async (response) => (response.ok ? ((await response.json()) as { office: BrokerOfficeInfo }).office : null))
      .catch(() => null)
      .then((found) => {
        if (cancelled) return;
        setOffice(found);
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/broker/session", { method: "DELETE" }).catch(() => undefined);
    setOffice(null);
  }, []);

  if (checking) return null;
  if (!office) return <BrokerLogin onSignedIn={setOffice} />;
  return <AssistantChat audience="broker" office={office} onSignOut={signOut} />;
}

function BrokerLogin({ onSignedIn }: { onSignedIn: (office: BrokerOfficeInfo) => void }) {
  const t = useTranslations("assistant.brokerLogin");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/broker/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, code, password }),
      });
      const data = (await response.json()) as { office?: BrokerOfficeInfo; error?: string };
      if (response.ok && data.office) {
        onSignedIn(data.office);
        return;
      }
      setError(data.error === "tooMany" || data.error === "unavailable" ? data.error : "invalid");
    } catch {
      setError("generic");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-background p-4 text-foreground">
      <div className="my-auto w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo className="h-5" />
          <span className="text-[0.65rem] font-medium uppercase tracking-[0.3em] text-muted-foreground">
            {t("eyebrow")}
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="broker-office">{t("office")}</Label>
            <Input
              id="broker-office"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("officePlaceholder")}
              autoComplete="organization"
              required
              maxLength={120}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="broker-code">{t("code")}</Label>
            <Input
              id="broker-code"
              type="password"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder={t("codePlaceholder")}
              autoComplete="off"
              required
              maxLength={64}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="broker-password">{t("password")}</Label>
            <Input
              id="broker-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t("passwordPlaceholder")}
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {t(`error_${error}`)}
            </p>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={busy || !name.trim() || !code.trim() || !password}
          >
            {busy && <Loader2 className="motion-ok mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy ? t("submitting") : t("submit")}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">{t("help")}</p>
        <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">{t("privacy")}</p>
        <div className="mt-4 border-t border-border pt-4 text-center">
          <Link href="/assistant" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            {t("back")}
          </Link>
        </div>
      </div>
    </main>
  );
}
