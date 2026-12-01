"use client";

import { useTranslations } from "next-intl";

import { useAccount } from "@/components/account-provider";
import { Button } from "@/components/ui/button";
import { AccountAvatar } from "@/features/assistant/sidebar-account-menu";
import { SettingsRow, SettingsSection, SettingsShell } from "@/features/settings/settings-shell";

export function ProfilePage() {
  const t = useTranslations("profile");
  const { account, isLoading, signOut } = useAccount();

  const fullName = [account?.firstName, account?.lastName].filter(Boolean).join(" ") || "—";

  return (
    <SettingsShell title={t("title")} subtitle={t("subtitle")}>
      {isLoading && (
        // Placeholder in the shape of the profile while the account loads.
        <div className="motion-ok animate-pulse" aria-hidden="true">
          <div className="mb-8 flex items-center gap-4">
            <span className="h-16 w-16 rounded-full bg-muted" />
            <span className="space-y-2">
              <span className="block h-4 w-40 rounded bg-muted" />
              <span className="block h-3 w-56 rounded bg-muted" />
            </span>
          </div>
          <span className="block h-40 rounded-2xl bg-muted" />
        </div>
      )}
      {!isLoading && !account && <p className="text-sm text-muted-foreground">{t("signedOut")}</p>}

      {account && (
        <>
          <div className="mb-8 flex items-center gap-4">
            <AccountAvatar className="h-16 w-16 text-2xl" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{account.displayName ?? fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{account.email}</p>
            </div>
          </div>

          <SettingsSection title={t("sectionDetails")}>
            <SettingsRow title={t("name")} description={t("nameDescription")}>
              {fullName}
            </SettingsRow>
            <SettingsRow title={t("displayName")} description={t("displayNameDescription")}>
              {account.displayName ?? "—"}
            </SettingsRow>
            <SettingsRow title={t("email")} description={t("emailDescription")}>
              {account.email}
            </SettingsRow>
            <SettingsRow title={t("plan")} description={t("planDescription")}>
              {t("planValue")}
            </SettingsRow>
          </SettingsSection>

          <div className="mt-8">
            <Button variant="outline" onClick={() => void signOut()}>
              {t("signOut")}
            </Button>
          </div>
        </>
      )}
    </SettingsShell>
  );
}
