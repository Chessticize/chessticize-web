"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { Check, ListPlus, Loader2, Play, Search, SlidersHorizontal, Sparkles } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { HelpPopover } from "@/components/help/HelpPopover"
import { AddToReviewButton } from "@/components/puzzles/PuzzlePractice"
import { useI18n } from "@/components/i18n/i18n-provider"
import { bulkEnrollReviewQueue, getPuzzles, type ReviewMode, type V2PuzzleListItem } from "@/lib/api/library"
import type { TranslationKey } from "@/lib/i18n"
import {
  EMPTY_PUZZLE_LIBRARY_FILTERS,
  countActiveFilters,
  parsePuzzleLibraryFilters,
  puzzleLibraryFiltersToParams,
  puzzleLibraryFiltersToSearch,
  quickViewOf,
  withQuickView,
  type PuzzleLibraryFilters,
  type PuzzleQuickView,
  type PuzzleSort,
} from "@/lib/puzzle-library-filters"
import { useUserContext } from "@/hooks/useUserContext"
import { AnalysisHubHeader } from "@/components/analysis/AnalysisHubHeader"
import { listReviewMode, practiceHref } from "@/lib/puzzles/practice-links"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 20
const SELECT_CLASS = "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]"
const OUTLINE = "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
// Caught opportunities are highlights, not puzzles (the list leaves them out), so no filter for them.
const THEME_GROUPS = ["missed_opportunity", "own_mistake_punished", "own_mistake_escaped", "missed_attack"] as const
const TIME_CLASSES = ["rapid", "blitz", "bullet", "classical", "daily"] as const
const PHASES = ["opening", "middlegame", "endgame"] as const
const QUICK_VIEWS: Array<{ view: PuzzleQuickView; label: TranslationKey }> = [
  { view: "all", label: "puzzles.viewAll" },
  { view: "opening", label: "puzzles.viewOpening" },
  { view: "recommended", label: "puzzles.viewRecommended" },
]
// Phase and length tags say nothing about the tactic; badges show the theme instead.
const NON_THEME_TAGS = new Set(["opening", "middlegame", "endgame", "short", "long", "veryLong", "oneMove", "advantage", "crushing", "equality", "mate"])

export default function PuzzlesPage() {
  const { t, formatNumber } = useI18n()
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [draft, setDraft] = useState<PuzzleLibraryFilters>(EMPTY_PUZZLE_LIBRARY_FILTERS)
  const [filters, setFilters] = useState<PuzzleLibraryFilters>(EMPTY_PUZZLE_LIBRARY_FILTERS)
  const [urlReady, setUrlReady] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [puzzles, setPuzzles] = useState<V2PuzzleListItem[]>([])
  const [total, setTotal] = useState(0)
  const [recommendedTotal, setRecommendedTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bulk, setBulk] = useState<{ running: "recommended" | "all" | null; done: Set<"recommended" | "all">; message: string | null; failed: boolean }>({
    running: null,
    done: new Set(),
    message: null,
    failed: false,
  })
  const requestRef = useRef(0)

  useEffect(() => {
    const initial = parsePuzzleLibraryFilters(window.location.search)
    setDraft(initial)
    setFilters(initial)
    setUrlReady(true)
  }, [])

  // Keep the URL in sync so a filtered view can be shared, bookmarked and restored with Back.
  useEffect(() => {
    if (!urlReady) return
    const search = puzzleLibraryFiltersToSearch(filters)
    if (search !== window.location.search) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}`)
    }
  }, [filters, urlReady])

  const params = useMemo(() => puzzleLibraryFiltersToParams(filters), [filters])

  useEffect(() => {
    if (!user?.id || !urlReady) return
    const request = ++requestRef.current
    setIsLoading(true)
    setError(null)
    setBulk({ running: null, done: new Set(), message: null, failed: false })
    Promise.all([
      getPuzzles({ ...params, offset: 0, limit: PAGE_SIZE }),
      // How many of these are recommended, for "Add recommended (n)".
      filters.recommended ? Promise.resolve(null) : getPuzzles({ ...params, recommended: true, offset: 0, limit: 1 }),
    ])
      .then(([list, recommended]) => {
        if (request !== requestRef.current) return
        setPuzzles(list.puzzles)
        setTotal(list.total_count)
        setRecommendedTotal(recommended ? recommended.total_count : list.total_count)
      })
      .catch((loadError) => {
        if (request !== requestRef.current) return
        setPuzzles([])
        setTotal(0)
        setError(loadError instanceof Error ? loadError.message : t("puzzles.loadErrorTitle"))
      })
      .finally(() => {
        if (request === requestRef.current) setIsLoading(false)
      })
  }, [user?.id, urlReady, params, filters.recommended, t])

  const loadMore = async () => {
    const request = requestRef.current
    setIsLoadingMore(true)
    try {
      const list = await getPuzzles({ ...params, offset: puzzles.length, limit: PAGE_SIZE })
      if (request !== requestRef.current) return
      setPuzzles((current) => [...current, ...list.puzzles])
      setTotal(list.total_count)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("puzzles.loadErrorTitle"))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const addToReview = async (scope: "recommended" | "all") => {
    setBulk((current) => ({ ...current, running: scope, message: null, failed: false }))
    try {
      const result = await bulkEnrollReviewQueue(params, { recommendedOnly: scope === "recommended" })
      const added = result.added + result.restored
      setBulk((current) => ({
        running: null,
        done: new Set([...current.done, scope, ...(scope === "all" ? (["recommended"] as const) : [])]),
        message: t("puzzles.addedToReview", { count: formatNumber(added) }),
        failed: false,
      }))
      // Reflect the new state on the rows already shown.
      setPuzzles((current) =>
        current.map((puzzle) =>
          scope === "all" || puzzle.recommended_for_review
            ? { ...puzzle, review_modes: [...new Set([...(puzzle.review_modes ?? []), listReviewMode(puzzle)])] }
            : puzzle,
        ),
      )
    } catch {
      setBulk((current) => ({ ...current, running: null, message: t("reviewQueue.addError"), failed: true }))
    }
  }

  const updateFilters = useCallback((next: PuzzleLibraryFilters) => {
    setFilters(next)
    setDraft(next)
  }, [])

  const applyFilters = (event: FormEvent) => {
    event.preventDefault()
    updateFilters({ ...draft, username: draft.username.trim(), tag: draft.tag.trim() })
  }

  const setDraftField = <K extends keyof PuzzleLibraryFilters>(key: K, value: PuzzleLibraryFilters[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const profiles = user?.chess_profiles?.filter((profile) => (profile.games_fetched || 0) > 0) ?? []
  const activeFilterCount = countActiveFilters(filters)
  const quickView = quickViewOf(filters)
  const practiceLabel =
    quickView === "opening"
      ? t("puzzles.practiceOpening", { count: formatNumber(total) })
      : activeFilterCount > 0 || quickView === "recommended"
        ? t("puzzles.practiceFiltered", { count: formatNumber(total) })
        : t("puzzles.practiceAll", { count: formatNumber(total) })

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D12]">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <AnalysisHubHeader active="puzzles" practice={{ href: practiceHref(filters), label: practiceLabel, count: isLoading || error ? null : total }} />

          {userError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{userError}</div>}

          {isLoadingUser ? (
            <LoadingState />
          ) : !user?.id ? (
            <EmptyState title={t("puzzles.signInTitle")} message={t("puzzles.signInMessage")} />
          ) : (
            <>
              <div className="mb-3 flex items-start justify-between gap-2">
                <div role="group" aria-label={t("puzzles.viewLabel")} className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {QUICK_VIEWS.map(({ view, label }) => (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={quickView === view}
                      data-testid={`puzzle-view-${view}`}
                      onClick={() => updateFilters(withQuickView(filters, view))}
                      className={cn(
                        "inline-flex min-h-8 items-center whitespace-nowrap rounded-full border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                        quickView === view
                          ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-[#16467A] dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#D1D1D6] dark:hover:bg-[#2C2C2E]",
                      )}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={showFilters}
                  aria-controls="puzzle-filters"
                  onClick={() => setShowFilters((value) => !value)}
                  data-testid="puzzles-filter-toggle"
                  className={cn("h-9 shrink-0 gap-1.5", OUTLINE, showFilters && "border-blue-300 bg-blue-50 text-blue-700 dark:border-[#16467A] dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]")}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">{t("puzzles.filters")}</span>
                  {activeFilterCount > 0 && <span className="tabular-nums">· {activeFilterCount}</span>}
                </Button>
              </div>

              {showFilters && (
                <form
                  id="puzzle-filters"
                  onSubmit={applyFilters}
                  className="mb-3 grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-[#38383A] dark:bg-[#1C1C1E]"
                  data-testid="puzzles-filters"
                >
                  {profiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 sm:col-span-2 lg:col-span-4">
                      {profiles.map((profile) => {
                        const active = filters.platform === profile.platform && filters.username === profile.username
                        return (
                          <button
                            key={`${profile.platform}-${profile.username}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              updateFilters(active ? { ...filters, platform: "", username: "" } : { ...filters, platform: profile.platform, username: profile.username })
                            }
                            className={cn(
                              "rounded-full border px-3 py-1 text-sm",
                              active ? "border-blue-600 bg-blue-600 text-white" : OUTLINE,
                            )}
                          >
                            {profile.platform} / {profile.username}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  <Field label={t("reviewQueue.timeControl")} htmlFor="time-class">
                    <select id="time-class" value={draft.timeClass} onChange={(event) => setDraftField("timeClass", event.target.value)} className={SELECT_CLASS}>
                      <option value="">{t("common.all")}</option>
                      {TIME_CLASSES.map((timeClass) => (
                        <option key={timeClass} value={timeClass}>{t(`timeClass.${timeClass}` as TranslationKey)}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t("puzzles.themeGroup")} htmlFor="theme-group">
                    <select id="theme-group" value={draft.themeGroup} onChange={(event) => setDraftField("themeGroup", event.target.value)} className={SELECT_CLASS}>
                      <option value="">{t("common.all")}</option>
                      {THEME_GROUPS.map((group) => (
                        <option key={group} value={group}>{t(`themeGroup.${group}` as TranslationKey)}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t("puzzles.gamePhase")} htmlFor="game-phase">
                    <select id="game-phase" value={draft.gamePhase} onChange={(event) => setDraftField("gamePhase", event.target.value)} className={SELECT_CLASS}>
                      <option value="">{t("common.all")}</option>
                      {PHASES.map((phase) => (
                        <option key={phase} value={phase}>{t(`puzzles.phase.${phase}` as TranslationKey)}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t("puzzles.tag")} htmlFor="tag">
                    <Input id="tag" value={draft.tag} onChange={(event) => setDraftField("tag", event.target.value)} className="h-10 bg-white dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]" />
                  </Field>
                  <div className="space-y-1.5" role="group" aria-labelledby="difficulty-label">
                    <Label id="difficulty-label">{t("puzzles.difficulty")}</Label>
                    <div className="flex items-center gap-2">
                      <Input aria-label={`${t("puzzles.difficulty")} ${t("puzzles.difficultyMin")}`} inputMode="numeric" type="number" min={0} max={4000} value={draft.minDifficulty} onChange={(event) => setDraftField("minDifficulty", event.target.value)} placeholder={t("puzzles.difficultyMin")} className="h-10 bg-white tabular-nums dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]" />
                      <span className="text-slate-400" aria-hidden>–</span>
                      <Input aria-label={`${t("puzzles.difficulty")} ${t("puzzles.difficultyMax")}`} inputMode="numeric" type="number" min={0} max={4000} value={draft.maxDifficulty} onChange={(event) => setDraftField("maxDifficulty", event.target.value)} placeholder={t("puzzles.difficultyMax")} className="h-10 bg-white tabular-nums dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]" />
                    </div>
                  </div>
                  <Field label={t("puzzles.sortLabel")} htmlFor="sort">
                    <select id="sort" value={draft.sort} onChange={(event) => setDraftField("sort", event.target.value as PuzzleSort)} className={SELECT_CLASS}>
                      <option value="">{t("puzzles.sortNewest")}</option>
                      <option value="difficulty_desc">{t("puzzles.sortHardest")}</option>
                      <option value="difficulty_asc">{t("puzzles.sortEasiest")}</option>
                    </select>
                  </Field>
                  <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
                    <Button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                      <Search className="h-4 w-4 mr-2" />
                      {t("common.apply")}
                    </Button>
                    <Button type="button" variant="outline" className={OUTLINE} onClick={() => updateFilters({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, phaseTag: filters.phaseTag, recommended: filters.recommended })}>
                      {t("common.clear")}
                    </Button>
                  </div>
                </form>
              )}

              {total > 0 && !error && (
                <div className="mb-3 space-y-2" data-testid="puzzles-actions">
                  <div className="flex flex-wrap items-center gap-2">
                    {recommendedTotal > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <BulkButton
                          done={bulk.done.has("recommended")}
                          running={bulk.running === "recommended"}
                          onClick={() => void addToReview("recommended")}
                          label={t("puzzles.addRecommended", { count: formatNumber(recommendedTotal) })}
                          doneLabel={t("puzzles.recommendedInReview")}
                          icon={<Sparkles className="mr-1.5 h-4 w-4" />}
                          testId="puzzles-add-recommended"
                        />
                        <HelpPopover title={t("puzzles.recommendedCriteria.title")} testId="puzzles-recommended-help" align="start">
                          <p>{t("puzzles.recommendedCriteria.body")}</p>
                        </HelpPopover>
                      </span>
                    )}
                    <BulkButton
                      done={bulk.done.has("all")}
                      running={bulk.running === "all"}
                      onClick={() => void addToReview("all")}
                      label={t("puzzles.addAllToReview")}
                      doneLabel={t("puzzles.allInReview")}
                      icon={<ListPlus className="mr-1.5 h-4 w-4" />}
                      testId="puzzles-add-all"
                    />
                    {bulk.message && (
                      <span className={cn("text-sm", bulk.failed ? "text-red-700 dark:text-[#FF6961]" : "text-slate-600 dark:text-[#AEAEB2]")} role={bulk.failed ? "alert" : "status"}>
                        {bulk.message}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {isLoading && puzzles.length === 0 ? (
                <LoadingState />
              ) : error ? (
                <EmptyState title={t("puzzles.loadErrorTitle")} message={error} />
              ) : puzzles.length === 0 ? (
                <EmptyState title={t("puzzles.emptyTitle")} message={t("puzzles.emptyMessage")} />
              ) : (
                <ul
                  aria-busy={isLoading}
                  className={cn(
                    "divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-[#2C2C2E] dark:border-[#38383A] dark:bg-[#1C1C1E]",
                    isLoading && "opacity-60",
                  )}
                  data-testid="puzzles-list"
                >
                  {puzzles.map((puzzle, index) => (
                    <PuzzleRow key={puzzle.id} puzzle={puzzle} href={practiceHref(filters, index)} />
                  ))}
                </ul>
              )}

              {puzzles.length > 0 && puzzles.length < total && (
                <div className="mt-3 flex justify-center">
                  <Button type="button" variant="outline" onClick={() => void loadMore()} disabled={isLoadingMore} data-testid="puzzles-show-more" className={OUTLINE}>
                    {isLoadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t("games.showMore", { shown: formatNumber(puzzles.length), total: formatNumber(total) })}
                  </Button>
                </div>
              )}
            </>
          )}
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}

function isThisYear(iso: string): boolean {
  const date = new Date(iso)
  return !Number.isNaN(date.getTime()) && date.getFullYear() === new Date().getFullYear()
}

function PuzzleRow({ puzzle, href }: { puzzle: V2PuzzleListItem; href: string }) {
  const { t, formatDate, getThemeName, formatNumber } = useI18n()
  const [reviewModes, setReviewModes] = useState(puzzle.review_modes ?? [])
  useEffect(() => setReviewModes(puzzle.review_modes ?? []), [puzzle.review_modes])
  const mode = listReviewMode(puzzle)
  const opponent = puzzle.game.opponent?.username
  const move = t("puzzles.moveOnly", { move: String(puzzle.game_move) })
  const timeClass = puzzle.game.time_class && (TIME_CLASSES as readonly string[]).includes(puzzle.game.time_class) ? t(`games.timeClass.${puzzle.game.time_class}` as TranslationKey) : puzzle.game.time_control
  const themes = puzzle.tags.filter((tag) => !NON_THEME_TAGS.has(tag) && getThemeName(tag) !== tag).slice(0, 2)

  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-4" data-testid="puzzle-row">
      <div className="min-w-0 flex-1">
        <Link href={href} className="block rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          {/* Only the opponent truncates; the move number always stays visible. */}
          <span className="flex min-w-0 text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
            {opponent && <span className="truncate">{t("games.vs", { opponent })}</span>}
            <span className="shrink-0 whitespace-pre">{opponent ? ` · ${move}` : move}</span>
          </span>
        </Link>
        <span className="flex min-w-0 items-center gap-1 text-xs text-slate-500 dark:text-[#AEAEB2]">
          <span className="truncate">
            {timeClass} · {formatDate(puzzle.game.game_time, isThisYear(puzzle.game.game_time) ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })} ·
          </span>
          <Link
            href={`/games/${encodeURIComponent(puzzle.game.id)}`}
            className="inline-flex min-h-6 shrink-0 items-center rounded font-medium text-blue-700 hover:underline dark:text-[#4DA3FF]"
            data-testid="puzzle-row-game"
          >
            {t("puzzles.openGame")}
          </Link>
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1">
          {puzzle.puzzle_kind === "arrow_duel" && <Tag tone="accent">{t("common.arrowDuel")}</Tag>}
          {puzzle.recommended_for_review && <Tag tone="positive">{t("puzzles.recommendedBadge")}</Tag>}
          {puzzle.difficulty_rating !== undefined && <Tag>~{formatNumber(puzzle.difficulty_rating)}</Tag>}
          {themes.map((theme) => (
            <Tag key={theme}>{getThemeName(theme)}</Tag>
          ))}
        </span>
      </div>
      {/* Solve now, or schedule it for later in Review. */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Button asChild size="sm" className="h-8 bg-blue-600 text-xs text-white hover:bg-blue-700">
          <Link href={href} data-testid="puzzle-row-solve">
            <Play className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            {t("puzzles.solve")}
          </Link>
        </Button>
        <AddToReviewButton
          puzzleId={puzzle.id}
          mode={mode}
          inReview={reviewModes.includes(mode)}
          onEnrolled={(enrolled) => setReviewModes((current) => [...new Set([...current, enrolled])])}
          className="h-8 text-xs"
        />
      </div>
    </li>
  )
}

function BulkButton({ done, running, onClick, label, doneLabel, icon, testId }: { done: boolean; running: boolean; onClick: () => void; label: string; doneLabel: string; icon: React.ReactNode; testId: string }) {
  if (done) {
    return (
      <span className="inline-flex h-9 items-center gap-1.5 px-1 text-sm font-medium text-emerald-700 dark:text-[#4CD964]" data-testid={testId} role="status">
        <Check className="h-4 w-4" aria-hidden="true" />
        {doneLabel}
      </span>
    )
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={running} data-testid={testId} className={cn("h-9", OUTLINE)}>
      {running ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : icon}
      {label}
    </Button>
  )
}

function Tag({ children, tone }: { children: React.ReactNode; tone?: "accent" | "positive" }) {
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        tone === "accent"
          ? "bg-blue-50 text-blue-700 dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]"
          : tone === "positive"
            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-[#4CD964]"
            : "bg-slate-100 text-slate-700 dark:bg-[#2C2C2E] dark:text-[#D1D1D6]",
      )}
    >
      {children}
    </span>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center py-12 text-slate-500 dark:text-[#AEAEB2]">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  )
}

function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#38383A] dark:bg-[#1C1C1E]">
      <h2 className="text-base font-semibold text-slate-900 dark:text-[#F2F2F7]">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-[#AEAEB2]">{message}</p>
    </div>
  )
}
