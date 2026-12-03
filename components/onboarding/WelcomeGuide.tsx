"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BarChart3, Target } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"

export const WELCOME_GUIDE_STORAGE_KEY = "chessticize_welcome_guide_v1"

function hasSeenWelcome(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_GUIDE_STORAGE_KEY) === "seen"
  } catch {
    return true
  }
}

function markWelcomeSeen() {
  try {
    window.localStorage.setItem(WELCOME_GUIDE_STORAGE_KEY, "seen")
  } catch {
    // Ignore storage errors; worst case it shows again.
  }
}

/** Accounts younger than this count as new; established users never see the welcome. */
export const WELCOME_NEW_ACCOUNT_DAYS = 14

export function isNewAccount(registeredAt: string | undefined, now = Date.now()): boolean {
  const registered = registeredAt ? Date.parse(registeredAt) : Number.NaN
  return Number.isFinite(registered) && now - registered < WELCOME_NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000
}

/** First-run welcome (mobile parity): what the app does, shown once per browser to new accounts. */
export function WelcomeGuide({ enabled, hasLinkedProfile }: { enabled: boolean; hasLinkedProfile: boolean }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (enabled && !hasSeenWelcome()) setOpen(true)
  }, [enabled])

  const close = () => {
    markWelcomeSeen()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogContent className="max-w-md border-slate-200 bg-white dark:border-[#38383A] dark:bg-[#1C1C1E]" data-testid="welcome-guide">
        <DialogTitle className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">{t("onboarding.welcome.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("onboarding.welcome.tacticsDetail")}</DialogDescription>
        <ul className="mt-2 space-y-4">
          {[
            { icon: Target, headline: t("onboarding.welcome.tacticsHeadline"), detail: t("onboarding.welcome.tacticsDetail") },
            { icon: BarChart3, headline: t("onboarding.welcome.importReviewHeadline"), detail: t("onboarding.welcome.reviewDetail") },
          ].map(({ icon: Icon, headline, detail }) => (
            <li key={headline} className="flex gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-[#0B2A4D] dark:text-[#4DA3FF]">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">{headline}</span>
                <span className="mt-0.5 block text-sm text-slate-600 dark:text-[#AEAEB2]">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" onClick={close}>
            {hasLinkedProfile ? (
              <Link href="/games">{t("onboarding.welcome.openAnalysis")}</Link>
            ) : (
              <Link href="/settings">{t("onboarding.welcome.linkAccounts")}</Link>
            )}
          </Button>
          <Button type="button" onClick={close} data-testid="welcome-start">
            {t("onboarding.welcome.startPracticing")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
