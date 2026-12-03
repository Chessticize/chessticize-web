"use client"

import Link from "next/link"
import { ArrowRight, Swords, Target } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import type { V2BlindSpots, V2CoreBlindSpot, V2CoreBlindSpotDiagnosis, V2TrainingFocusEntry } from "@/hooks/useGameReviewData"
import type { TranslationKey } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const MAX_PICKS = 5

interface Pick {
  theme: string
  /** Set when the pick comes from the fused Training Focus. */
  focus?: V2TrainingFocusEntry
  blindspot?: V2CoreBlindSpot
}

const PROVENANCE_LABEL: Record<V2TrainingFocusEntry["provenance"], TranslationKey> = {
  pack: "diagnosis.focus.fromPractice",
  games: "diagnosis.focus.fromGames",
  pack_and_games: "diagnosis.focus.fromBoth",
}

function summaryKey(focus: V2TrainingFocusEntry): TranslationKey {
  if (focus.provenance === "games") return "diagnosis.focus.summary.fromGames"
  if (focus.reason === "completed_speed") return "diagnosis.focus.summary.speed"
  if (focus.reason === "both") return "diagnosis.focus.summary.both"
  return "diagnosis.focus.summary.solveRate"
}

function percent(value: number | undefined): string {
  return String(Math.round((value ?? 0) * 100))
}

/** In-game blind spots from the shared core diagnosis (mobile 2.0 rules). */
export function TrainingFocusCard({ blindSpots, timeClassSuffix }: { blindSpots: V2BlindSpots; timeClassSuffix: string }) {
  const { t, getThemeName, formatDate } = useI18n()
  const diagnosis = blindSpots.diagnosis
  const blindspots = [...diagnosis.significantBlindspots].sort((a, b) => b.priorityScore - a.priorityScore)
  const byTheme = new Map(blindspots.map((spot) => [spot.theme, spot]))
  // Mobile parity: the practice profile fused with the blind spots. Older diagnoses list blind spots only.
  const fused = diagnosis.trainingFocus?.focuses ?? []
  const picks: Pick[] =
    fused.length > 0
      ? fused.slice(0, MAX_PICKS).map((focus) => ({ theme: focus.theme, focus, blindspot: byTheme.get(focus.theme) }))
      : blindspots.slice(0, MAX_PICKS).map((spot) => ({ theme: spot.theme, blindspot: spot }))
  const shownThemes = new Set(picks.map((pick) => pick.theme))
  const alsoInGames = fused.length > 0 ? blindspots.filter((spot) => !shownThemes.has(spot.theme)) : []
  // The headline adds nothing when data is short (the body says so) or when it just names the top pick.
  const showHeadline =
    diagnosis.sufficientData &&
    !(diagnosis.headlineKind === "tactical_blindspot" && diagnosis.headlineStats.primaryBlindspotTheme === picks[0]?.theme)

  const clockHeadline = showHeadline && (diagnosis.headlineKind === "time_trouble" || diagnosis.headlineKind === "impulsive")

  return (
    <Card className="bg-white border-slate-200 shadow-sm dark:bg-[#1C1C1E] dark:border-[#38383A]" data-testid="training-focus">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">
          <Target className="h-4 w-4 text-blue-600 dark:text-[#4DA3FF]" aria-hidden="true" />
          <span>{t("diagnosis.trainingFocus")}</span>
        </CardTitle>
        {showHeadline && (
          <p className="text-sm font-medium text-slate-700 dark:text-[#D1D1D6]" data-testid="training-focus-headline">
            {headline(diagnosis, t, getThemeName)}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {fused.length === 0 && !diagnosis.sufficientData ? (
          <p className="text-sm text-slate-600 dark:text-[#AEAEB2]">
            {t("diagnosis.needMoreGames", { count: String(diagnosis.headlineStats.gamesRemaining ?? diagnosis.minGamesRequired) })}
          </p>
        ) : picks.length === 0 ? (
          // A clock headline already says what to work on; "no blind spot" under it reads as a contradiction.
          clockHeadline ? null : (
            <p className="text-sm text-slate-600 dark:text-[#AEAEB2]" data-testid="training-focus-none">{t("diagnosis.noBlindSpot")}</p>
          )
        ) : (
          <ul className="space-y-2.5">
            {picks.map(({ theme, focus, blindspot: spot }, index) => {
              const examples = diagnosis.examples?.[theme] ?? []
              const isFocus = index === 0
              // In-game-only picks are recognition drills on the user's own game puzzles (Arrow Duel),
              // as is the top blind spot of an older diagnosis.
              const gamesDrill = focus ? focus.provenance === "games" : isFocus
              const arrowDuel = gamesDrill || focus?.taskFamily === "arrow_duel"
              const practiceHref = gamesDrill
                ? `/review-queue?mode=arrow_duel&puzzle_source=user_game${timeClassSuffix}`
                : arrowDuel
                  ? "/puzzle-sprint/arrow-duel"
                  : `/puzzle-sprint/custom?theme=${encodeURIComponent(theme)}&duration=5&perPuzzle=30`
              return (
                <li
                  key={`${focus?.taskFamily ?? "games"}:${theme}`}
                  className={cn(
                    "rounded-lg border p-3",
                    isFocus ? "border-blue-200 bg-blue-50/50 dark:border-[#16467A] dark:bg-[#0B2A4D]/40" : "border-slate-100 dark:border-[#2C2C2E]",
                  )}
                  data-testid="blind-spot"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-[#F2F2F7]">{getThemeName(theme)}</span>
                      {focus ? (
                        <span
                          className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-[#38383A] dark:text-[#AEAEB2]"
                          data-testid="focus-provenance"
                        >
                          {t(PROVENANCE_LABEL[focus.provenance])}
                        </span>
                      ) : spot ? (
                      <span
                        className={cn(
                          "rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
                          spot.confidence === "established"
                            ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-[#FF6961]"
                            : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-[#FFD60A]",
                        )}
                      >
                        {spot.confidence === "established" ? t("diagnosis.confidence.established") : t("diagnosis.confidence.emerging")}
                      </span>
                      ) : null}
                    </div>
                    {spot && (
                      <span className="text-xs tabular-nums text-slate-600 dark:text-[#AEAEB2]">
                        {t("diagnosis.blindSpotGames", { count: String(spot.gameCount) })} · {t("diagnosis.blindSpotExcess", { value: spot.expectedExcessPer100.toFixed(1) })}
                        <span className="sr-only"> ({t("diagnosis.blindSpotExcessTitle")})</span>
                      </span>
                    )}
                  </div>
                  {focus && <p className="mt-1 text-sm text-slate-600 dark:text-[#AEAEB2]">{t(summaryKey(focus))}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Button
                      asChild
                      size="sm"
                      variant={isFocus ? "default" : "outline"}
                      className={cn(
                        "h-8 text-xs",
                        isFocus
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]",
                      )}
                    >
                      <Link href={practiceHref}>
                        {arrowDuel ? <Swords className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> : null}
                        {arrowDuel ? t("common.arrowDuel") : focus && focus.provenance === "pack" ? t("openings.puzzles.practice") : t("diagnosis.practiceBlindspot")}
                        <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Link
                      href={`/puzzles?tags=${encodeURIComponent(theme)}${timeClassSuffix}`}
                      className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:underline dark:text-[#4DA3FF]"
                    >
                      {t("diagnosis.yourPuzzles")}
                    </Link>
                    {examples.map((example, i) => (
                      <Link
                        key={example.puzzleId}
                        href={`/games/${encodeURIComponent(example.gameId)}?ply=${example.ply}`}
                        title={t("diagnosis.exampleTitle")}
                        aria-label={`${t("diagnosis.example", { n: String(i + 1) })}: ${t("diagnosis.exampleTitle")}`}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                        data-testid="blind-spot-example"
                      >
                        {t("diagnosis.example", { n: String(i + 1) })}
                      </Link>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {alsoInGames.length > 0 && (
          <p className="text-sm text-slate-600 dark:text-[#AEAEB2]" data-testid="also-in-games">
            {t("diagnosis.focus.alsoInGames", { themes: alsoInGames.map((spot) => getThemeName(spot.theme)).join(", ") })}
          </p>
        )}
        <div className="flex justify-end text-xs text-slate-500 dark:text-[#AEAEB2]">
          <span>{t("diagnosis.updated", { date: formatDate(blindSpots.computed_at, { month: "short", day: "numeric" }) })}</span>
        </div>
      </CardContent>
    </Card>
  )
}

function headline(
  diagnosis: V2CoreBlindSpotDiagnosis,
  t: ReturnType<typeof useI18n>["t"],
  getThemeName: (theme: string) => string,
): string {
  const stats = diagnosis.headlineStats
  switch (diagnosis.headlineKind) {
    case "time_trouble":
      return t("diagnosis.headline.timeTrouble", { percent: percent(stats.dominantClockShare) })
    case "impulsive":
      return t("diagnosis.headline.impulsive", { percent: percent(stats.dominantClockShare) })
    case "tactical_blindspot":
      return t("diagnosis.headline.blindspot", { theme: getThemeName(stats.primaryBlindspotTheme ?? "") })
    case "escaped_blunders":
      return t("diagnosis.headline.escaped", { percent: String(Math.round(stats.escapedPercent ?? 0)) })
    case "balanced":
      return stats.overallAccuracy !== undefined
        ? t("diagnosis.headline.balancedWithAccuracy", { percent: String(Math.round(stats.overallAccuracy)) })
        : t("diagnosis.headline.balanced")
    default:
      return t("diagnosis.headline.insufficient")
  }
}
