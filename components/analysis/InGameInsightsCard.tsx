"use client"

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { useI18n } from "@/components/i18n/i18n-provider"
import type { V2CoreBlindSpotDiagnosis } from "@/hooks/useGameReviewData"
import { cn } from "@/lib/utils"

type Tone = "accent" | "danger" | "warning" | "positive" | "neutral"

const TONE: Record<Tone, string> = {
  accent: "bg-blue-50 text-blue-700 dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]",
  danger: "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-[#FF6961]",
  warning: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-[#FFB340]",
  positive: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-[#4CD964]",
  neutral: "bg-slate-100 text-slate-700 dark:bg-[#2C2C2E] dark:text-[#D1D1D6]",
}

const CLOCK = [
  { key: "time_trouble", label: "hubInsights.clockTimeTrouble", color: "bg-red-500" },
  { key: "impulsive", label: "hubInsights.clockImpulsive", color: "bg-amber-500" },
  { key: "deliberate", label: "hubInsights.clockDeliberate", color: "bg-blue-600 dark:bg-[#0A84FF]" },
] as const

/** Mobile's In-Game Insights: one headline, where the clock went wrong, and the blind-spot themes. */
export function InGameInsightsCard({ diagnosis, className }: { diagnosis?: V2CoreBlindSpotDiagnosis; className?: string }) {
  const { t, getThemeName } = useI18n()
  const ready = Boolean(diagnosis?.sufficientData)
  const headline = ready && diagnosis ? headlineOf(diagnosis, t, getThemeName) : { title: t("hubInsights.insufficient"), tone: "neutral" as Tone }

  const shares = diagnosis?.clockTimingBreakdown
  const showClock = ready && shares !== undefined && shares.knownClockOwnMistakes > 0
  const percents = showClock && shares ? CLOCK.map(({ key }) => Math.round(shares.knownShares[key] * 100)) : []
  const legend = showClock ? CLOCK.map(({ label }, index) => t(label, { percent: String(percents[index]) })) : []
  const spots = ready ? (diagnosis?.topBlindspots ?? diagnosis?.significantBlindspots ?? []).slice(0, 6) : []

  return (
    <section
      className={cn("space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#38383A] dark:bg-[#1C1C1E]", className)}
      aria-labelledby="in-game-insights-title"
      data-testid="in-game-insights"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="in-game-insights-title" className="text-base font-semibold text-slate-900 dark:text-[#F2F2F7]">
          {t("hubInsights.title")}
        </h2>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[headline.tone])} data-testid="in-game-insights-headline">
          {headline.title}
        </span>
      </div>

      {showClock && (
        <div className="space-y-1.5" data-testid="in-game-insights-clock">
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2C2C2E]" aria-hidden="true">
            {CLOCK.map(({ key, color }, index) => (percents[index] > 0 ? <div key={key} className={color} style={{ flex: percents[index] }} /> : null))}
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-[#AEAEB2]">
            {legend.map((label, index) => (
              <li key={label} className="inline-flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", CLOCK[index]?.color)} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {spots.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" data-testid="in-game-insights-blindspots">
          {spots.map((spot) => (
            <li key={spot.theme}>
              <Link
                href={`/puzzles?tags=${encodeURIComponent(spot.theme)}`}
                className="inline-flex min-h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#D1D1D6] dark:hover:bg-[#2C2C2E]"
              >
                {getThemeName(spot.theme)} ({spot.totalCount})
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link
        href="/game-review/insights"
        className="flex items-center justify-between rounded-lg border-t border-slate-100 pt-3 text-sm font-medium text-blue-700 hover:underline dark:border-[#2C2C2E] dark:text-[#4DA3FF]"
        data-testid="in-game-insights-detailed"
      >
        {t("gameReview.viewDetailedInsights")}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  )
}

function headlineOf(
  diagnosis: V2CoreBlindSpotDiagnosis,
  t: ReturnType<typeof useI18n>["t"],
  getThemeName: (theme: string) => string,
): { title: string; tone: Tone } {
  const stats = diagnosis.headlineStats ?? {}
  const percent = (value?: number) => String(Math.round(value ?? 0))
  switch (diagnosis.headlineKind) {
    case "time_trouble":
      // Same colour as its segment in the clock bar.
      return { title: t("hubInsights.timeTrouble", { percent: percent((stats.dominantClockShare ?? 0) * 100) }), tone: "danger" }
    case "impulsive":
      return { title: t("hubInsights.impulsive", { percent: percent((stats.dominantClockShare ?? 0) * 100) }), tone: "warning" }
    case "tactical_blindspot":
      return {
        title: t("hubInsights.blindspot", { theme: stats.primaryBlindspotTheme ? getThemeName(stats.primaryBlindspotTheme) : t("hubInsights.tacticsFallback") }),
        tone: "accent",
      }
    case "escaped_blunders":
      return { title: t("hubInsights.escaped", { percent: percent(stats.escapedPercent) }), tone: "warning" }
    case "balanced":
      return stats.overallAccuracy !== undefined
        ? { title: t("hubInsights.balancedWithAccuracy", { percent: percent(stats.overallAccuracy) }), tone: "positive" }
        : { title: t("hubInsights.balanced"), tone: "positive" }
    default:
      return { title: t("hubInsights.insufficient"), tone: "neutral" }
  }
}
