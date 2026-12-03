"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ChevronRight, Loader2, RefreshCw, SlidersHorizontal, X } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import { analyzeGame, getGames, type GameAnalysisStatus, type V2GameListItem } from "@/lib/api/library"
import type { TranslationKey } from "@/lib/i18n"
import { useUserContext } from "@/hooks/useUserContext"
import { useGameReviewData } from "@/hooks/useGameReviewData"
import { AnalysisHubHeader } from "@/components/analysis/AnalysisHubHeader"
import { InGameInsightsCard } from "@/components/analysis/InGameInsightsCard"
import { ConnectProfileCard, ImportStateCard } from "@/components/analysis/ImportStateCard"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 20
const POLL_MS = 15_000
const TIME_CLASSES = ["bullet", "blitz", "rapid", "classical", "daily"] as const
const RESULTS = ["win", "loss", "draw"] as const

interface GameFilters {
  profile: string // "platform:username" or ""
  timeClass: string
  result: string
}

const EMPTY_FILTERS: GameFilters = { profile: "", timeClass: "", result: "" }

type Outcome = "win" | "loss" | "draw"

function outcomeOf(game: V2GameListItem): Outcome {
  if (game.winner === game.user_color) return "win"
  if (game.winner === "white" || game.winner === "black") return "loss"
  return "draw"
}

// Mobile's soft result circles: they mark the row without competing with the primary actions.
const OUTCOME_STYLE: Record<Outcome, string> = {
  win: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-[#4CD964]",
  loss: "bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-[#FF6961]",
  draw: "border border-slate-300 text-slate-600 dark:border-[#48484A] dark:text-[#AEAEB2]",
}

export default function GamesPage() {
  const { t, formatDate } = useI18n()
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [filters, setFilters] = useState<GameFilters>(EMPTY_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [games, setGames] = useState<V2GameListItem[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const requestRef = useRef(0)
  // The All-games diagnosis and import state; the Sync action pulls the next import forward.
  const { data: reviewData, importStatus, importJob, isLoading: isLoadingReview, isRefreshingImport, refreshImport } = useGameReviewData()

  const query = useCallback(
    (offset: number, limit: number) => {
      const [platform, username] = filters.profile ? filters.profile.split(":") : ["", ""]
      return getGames({ platform, username, time_class: filters.timeClass, result: filters.result, offset, limit })
    },
    [filters],
  )

  useEffect(() => {
    if (!user?.id) return
    const request = ++requestRef.current
    setIsLoading(true)
    setError(null)
    query(0, PAGE_SIZE)
      .then((response) => {
        if (request !== requestRef.current) return
        setGames(response.games)
        setTotal(response.total_count)
      })
      .catch((loadError) => {
        if (request !== requestRef.current) return
        setGames([])
        setError(loadError instanceof Error ? loadError.message : String(loadError))
      })
      .finally(() => {
        if (request === requestRef.current) setIsLoading(false)
      })
  }, [user?.id, query])

  // While games are queued or being analyzed, refresh the shown rows now and then.
  const pending = games.some((game) => game.analysis_status === "queued" || game.analysis_status === "analyzing")
  useEffect(() => {
    if (!pending) return
    const timer = setInterval(() => {
      const request = requestRef.current
      query(0, Math.max(PAGE_SIZE, games.length))
        .then((response) => {
          if (request !== requestRef.current) return
          setGames(response.games)
          setTotal(response.total_count)
        })
        .catch(() => {})
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [pending, query, games.length])

  const loadMore = async () => {
    const request = requestRef.current
    setIsLoadingMore(true)
    try {
      const response = await query(games.length, PAGE_SIZE)
      if (request !== requestRef.current) return
      setGames((current) => [...current, ...response.games])
      setTotal(response.total_count)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const startAnalysis = async (game: V2GameListItem) => {
    setActionError(null)
    setGames((current) => current.map((g) => (g.id === game.id ? { ...g, analysis_status: "queued" } : g)))
    try {
      const { analysis_status } = await analyzeGame(game.id)
      setGames((current) => current.map((g) => (g.id === game.id ? { ...g, analysis_status } : g)))
    } catch {
      setGames((current) => current.map((g) => (g.id === game.id ? { ...g, analysis_status: game.analysis_status } : g)))
      setActionError(t("games.analyzeError"))
    }
  }

  const profiles = user?.chess_profiles?.filter((profile) => (profile.games_fetched || 0) > 0) ?? []
  const hasProfiles = (user?.chess_profiles?.length ?? 0) > 0
  const hasImportedGames = importStatus?.summary.has_imported_games ?? (profiles.length > 0 || games.length > 0)
  const activeFilters: Array<{ key: keyof GameFilters; label: string }> = [
    ...(filters.profile ? [{ key: "profile" as const, label: filters.profile.replace(":", " / ") }] : []),
    ...(filters.timeClass ? [{ key: "timeClass" as const, label: t(`games.timeClass.${filters.timeClass}` as TranslationKey) }] : []),
    ...(filters.result ? [{ key: "result" as const, label: t(`games.result.${filters.result}` as TranslationKey) }] : []),
  ]
  const setFilter = (key: keyof GameFilters, value: string) => setFilters((current) => ({ ...current, [key]: current[key] === value ? "" : value }))

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D12]">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <AnalysisHubHeader active="games" />

          {userError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-[#FF6961]">{userError}</div>}

          {isLoadingUser ? (
            <LoadingState />
          ) : !user?.id ? (
            <EmptyState title={t("games.signInTitle")} />
          ) : !hasProfiles ? (
            <ConnectProfileCard />
          ) : !hasImportedGames && isLoadingReview && !importStatus ? (
            <LoadingState />
          ) : !hasImportedGames ? (
            <ImportStateCard importStatus={importStatus} importJob={importJob} isRefreshing={isRefreshingImport} onRefresh={() => void refreshImport()} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
              <aside className="lg:sticky lg:top-20 lg:order-last">
                <InGameInsightsCard diagnosis={reviewData?.diagnosis?.blind_spots?.diagnosis} />
              </aside>
              <div className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void refreshImport()}
                  disabled={isRefreshingImport}
                  data-testid="games-sync"
                  className="h-9 gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]"
                >
                  <RefreshCw className={cn("h-4 w-4", isRefreshingImport && "animate-spin")} aria-hidden="true" />
                  {isRefreshingImport ? t("hub.syncing") : t("hub.sync")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={showFilters}
                  aria-controls="game-filters"
                  onClick={() => setShowFilters((value) => !value)}
                  data-testid="games-filter-toggle"
                  className={cn(
                    "h-9 gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]",
                    showFilters && "border-blue-300 bg-blue-50 text-blue-700 dark:border-[#16467A] dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]",
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  {t("games.filters")}
                  {activeFilters.length > 0 && <span className="tabular-nums">· {activeFilters.length}</span>}
                </Button>
              </div>

              {showFilters && (
                <div id="game-filters" className="mb-3 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-[#38383A] dark:bg-[#1C1C1E]" data-testid="games-filters">
                  {profiles.length > 1 && (
                    <ChipRow label={t("games.filterAccount")}>
                      {profiles.map((profile) => {
                        const key = `${profile.platform}:${profile.username}`
                        return (
                          <Chip key={key} active={filters.profile === key} onClick={() => setFilter("profile", key)}>
                            {profile.platform} / {profile.username}
                          </Chip>
                        )
                      })}
                    </ChipRow>
                  )}
                  <ChipRow label={t("games.filterTimeClass")}>
                    {TIME_CLASSES.map((timeClass) => (
                      <Chip key={timeClass} active={filters.timeClass === timeClass} onClick={() => setFilter("timeClass", timeClass)}>
                        {t(`games.timeClass.${timeClass}` as TranslationKey)}
                      </Chip>
                    ))}
                  </ChipRow>
                  <ChipRow label={t("games.filterResult")}>
                    {RESULTS.map((result) => (
                      <Chip key={result} active={filters.result === result} onClick={() => setFilter("result", result)}>
                        {t(`games.result.${result}` as TranslationKey)}
                      </Chip>
                    ))}
                  </ChipRow>
                </div>
              )}

              {activeFilters.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-1.5" data-testid="games-active-filters">
                  {activeFilters.map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      onClick={() => setFilters((current) => ({ ...current, [filter.key]: "" }))}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]"
                    >
                      {filter.label}
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
                  <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="px-1.5 text-xs font-medium text-slate-600 hover:underline dark:text-[#AEAEB2]">
                    {t("games.resetFilters")}
                  </button>
                </div>
              )}

              {actionError && <p className="mb-3 text-sm text-red-700 dark:text-[#FF6961]" role="alert">{actionError}</p>}

              {isLoading && games.length === 0 ? (
                <LoadingState />
              ) : error ? (
                <EmptyState title={error} />
              ) : games.length === 0 ? (
                activeFilters.length > 0 ? <EmptyState title={t("games.filteredEmpty")} /> : <EmptyState title={t("games.emptyTitle")} body={t("games.emptyBody")} />
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-[#2C2C2E] dark:border-[#38383A] dark:bg-[#1C1C1E]" data-testid="games-list">
                  <li className="flex items-center justify-between px-3 py-2 text-xs text-slate-500 sm:px-4 dark:text-[#AEAEB2]" aria-hidden="true">
                    <span>{t("hub.headerGame")}</span>
                    <span>{t("hub.headerAccuracyPuzzles")}</span>
                  </li>
                  {games.map((game) => (
                    <GameRow key={game.id} game={game} formatDate={formatDate} onAnalyze={() => void startAnalysis(game)} />
                  ))}
                </ul>
              )}

              {games.length > 0 && games.length < total && (
                <div className="mt-3 flex justify-center">
                  <Button type="button" variant="outline" onClick={() => void loadMore()} disabled={isLoadingMore} data-testid="games-show-more" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]">
                    {isLoadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t("games.showMore", { shown: String(games.length), total: String(total) })}
                  </Button>
                </div>
              )}
              </div>
            </div>
          )}
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}

function sameYear(iso: string): boolean {
  const date = new Date(iso)
  return !Number.isNaN(date.getTime()) && date.getFullYear() === new Date().getFullYear()
}

function GameRow({
  game,
  formatDate,
  onAnalyze,
}: {
  game: V2GameListItem
  formatDate: ReturnType<typeof useI18n>["formatDate"]
  onAnalyze: () => void
}) {
  const { t } = useI18n()
  const outcome = outcomeOf(game)
  const opponent = game.opponent ? `${game.opponent.username}${game.opponent.rating ? ` (${game.opponent.rating})` : ""}` : "?"
  const timeClass = game.time_class && (TIME_CLASSES as readonly string[]).includes(game.time_class) ? t(`games.timeClass.${game.time_class}` as TranslationKey) : game.time_control
  const meta = [game.user_color === "white" ? t("common.white") : t("common.black"), timeClass, formatDate(game.game_time, sameYear(game.game_time) ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })].join(" · ")
  const playedWhite = game.user_color === "white"
  const status: GameAnalysisStatus = game.analysis_status ?? (game.has_review ? "analyzed" : "not_analyzed")
  const puzzles = game.puzzle_count ?? 0
  const href = `/games/${encodeURIComponent(game.id)}`

  return (
    <li className="flex items-center gap-3 px-3 py-2.5 sm:px-4" data-testid="game-row" data-status={status}>
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg">
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold", OUTCOME_STYLE[outcome])} aria-label={t(`games.result.${outcome}` as TranslationKey)}>
          {t(`games.result.${outcome}Short` as TranslationKey)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">{opponent}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-[#AEAEB2]">
            <span
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-[2px] border",
                playedWhite ? "border-slate-400 bg-white dark:border-[#8E8E93] dark:bg-[#F2F2F7]" : "border-slate-800 bg-slate-900 dark:border-[#AEAEB2] dark:bg-[#48484A]",
              )}
              aria-hidden="true"
            />
            <span className="truncate">{meta}</span>
          </span>
        </span>
      </Link>
      {status === "analyzed" ? (
        <Link href={href} className="flex shrink-0 items-center gap-1 rounded-md px-1 text-xs font-medium tabular-nums sm:text-sm text-blue-700 hover:underline dark:text-[#4DA3FF]" data-testid="game-row-summary">
          {[game.user_accuracy !== undefined ? `${Math.round(game.user_accuracy)}%` : null, puzzles > 0 ? t(puzzles === 1 ? "games.puzzlesOne" : "games.puzzlesOther", { count: String(puzzles) }) : t("games.noPuzzles")]
            .filter(Boolean)
            .join(" · ")}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : status === "not_analyzed" ? (
        <Button type="button" size="sm" variant="outline" onClick={onAnalyze} data-testid="game-row-analyze" className="h-8 shrink-0 border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]">
          {t("games.analyze")}
        </Button>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#AEAEB2]" data-testid="game-row-pending">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          {status === "analyzing" ? t("games.analyzing") : t("games.queued")}
        </span>
      )}
    </li>
  )
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {children}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        active
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]",
      )}
    >
      {children}
    </button>
  )
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center py-12 text-slate-500 dark:text-[#AEAEB2]">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  )
}

function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#38383A] dark:bg-[#1C1C1E]">
      <h2 className="text-base font-semibold text-slate-900 dark:text-[#F2F2F7]">{title}</h2>
      {body && <p className="mt-2 text-sm text-slate-600 dark:text-[#AEAEB2]">{body}</p>}
    </div>
  )
}
