"use client"

import Link from "next/link"
import { Loader2, RefreshCw, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import type { V2ImportJobResponse, V2ImportStatusResponse, V2ProfileImportStatus } from "@/hooks/useGameReviewData"

const CARD = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#38383A] dark:bg-[#1C1C1E]"

/** No chess account yet: the hub's one job is to send the player to Settings. */
export function ConnectProfileCard() {
  const { t } = useI18n()
  return (
    <section className={CARD} data-testid="analysis-connect-profile">
      <h2 className="text-base font-semibold text-slate-900 dark:text-[#F2F2F7]">{t("gameReview.connectProfilesTitle")}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-[#AEAEB2]">{t("gameReview.noProfilesHint")}</p>
      <Button asChild className="mt-4 bg-blue-600 text-white hover:bg-blue-700">
        <Link href="/settings">
          <Settings className="mr-2 h-4 w-4" />
          {t("gameReview.goToSettings")}
        </Link>
      </Button>
    </section>
  )
}

/** Accounts connected but no games imported yet: import state, progress, and the action. */
export function ImportStateCard({
  importStatus,
  importJob,
  isRefreshing,
  onRefresh,
}: {
  importStatus: V2ImportStatusResponse | null
  importJob: V2ImportJobResponse | null
  isRefreshing: boolean
  onRefresh: () => void
}) {
  const { t } = useI18n()
  const status = importStatus?.summary.status
  const progress = importProgress(importStatus?.profiles, importJob)
  const busy = status === "queued" || status === "running"

  return (
    <section className={CARD} data-testid="analysis-import-state">
      <h2 className="text-base font-semibold text-slate-900 dark:text-[#F2F2F7]">{importTitle(status, t)}</h2>
      {progress && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Metric label={t("gameReview.gamesImportedMetric")} value={progress.gamesImported} />
          <Metric label={t("gameReview.gamesAnalyzedMetric")} value={progress.gamesAnalyzed} />
          <Metric label={t("gameReview.puzzlesGeneratedMetric")} value={progress.puzzlesGenerated} />
        </div>
      )}
      <Button type="button" onClick={onRefresh} disabled={isRefreshing || busy} className="mt-4 bg-blue-600 text-white hover:bg-blue-700">
        {isRefreshing || busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
        {importAction(status, isRefreshing, t)}
      </Button>
    </section>
  )
}

function Metric({ label, value }: { label: string; value?: number | null }) {
  const { t } = useI18n()
  const shown = typeof value === "number" ? String(value) : t("gameReview.pending")
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-[#38383A]" role="group" aria-label={`${label}: ${shown}`}>
      <div className="text-xs font-medium text-slate-500 dark:text-[#AEAEB2]">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-[#F2F2F7]">{shown}</div>
    </div>
  )
}

function importProgress(profiles: V2ProfileImportStatus[] | undefined, job: V2ImportJobResponse | null) {
  const profile = job?.profile_id
    ? profiles?.find((candidate) => candidate.profile_id === job.profile_id)
    : (profiles?.find((candidate) => candidate.status !== "not_started") ?? profiles?.[0])
  if (!profile && !job) return null
  if (!job && profile?.status === "not_started") return null
  return {
    gamesImported: profile?.games_imported ?? job?.games_imported ?? profile?.games_fetched,
    gamesAnalyzed: profile?.games_analyzed ?? job?.games_analyzed,
    puzzlesGenerated: profile?.puzzles_generated ?? job?.puzzles_generated,
  }
}

function importTitle(status: string | undefined, t: ReturnType<typeof useI18n>["t"]): string {
  switch (status) {
    case "queued":
      return t("gameReview.importTitleQueued")
    case "running":
      return t("gameReview.importTitleRunning")
    case "failed":
      return t("gameReview.importTitleFailed")
    case "complete":
      return t("gameReview.importTitleComplete")
    default:
      return t("gameReview.importTitlePending")
  }
}

function importAction(status: string | undefined, isRefreshing: boolean, t: ReturnType<typeof useI18n>["t"]): string {
  if (isRefreshing) return t("gameReview.startingImport")
  switch (status) {
    case "queued":
      return t("gameReview.importQueued")
    case "running":
      return t("gameReview.importRunning")
    case "failed":
      return t("gameReview.retryImport")
    default:
      return t("gameReview.startImport")
  }
}
