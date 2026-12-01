"use client"

import { useEffect, useMemo, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Eye, Loader2, Search } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getPuzzles, type V2PuzzleListItem, type V2PuzzleListResponse } from "@/lib/api/library"
import type { TranslationKey } from "@/lib/i18n"
import { en } from "@/lib/i18n/locales/en"
import {
  EMPTY_PUZZLE_LIBRARY_FILTERS,
  countActiveFilters,
  nextDifficultySort,
  parsePuzzleLibraryFilters,
  parsePuzzleLibraryOffset,
  puzzleLibraryFiltersToParams,
  puzzleLibraryFiltersToSearch,
  quickViewOf,
  withOffset,
  withQuickView,
  type PuzzleLibraryFilters,
  type PuzzleQuickView,
  type PuzzleSort,
} from "@/lib/puzzle-library-filters"
import { useUserContext } from "@/hooks/useUserContext"

const PAGE_SIZE = 20
const SELECT_CLASS = "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
const THEME_GROUPS = ["missed_opportunity", "caught_opportunity", "own_mistake_punished", "own_mistake_escaped", "missed_attack", "caught_attack"] as const
const TIME_CLASSES = ["rapid", "blitz", "bullet", "classical", "daily"] as const
const PHASES = ["opening", "middlegame", "endgame"] as const
const QUICK_VIEWS: Array<{ view: PuzzleQuickView; label: TranslationKey }> = [
  { view: "all", label: "puzzles.viewAll" },
  { view: "opening", label: "puzzles.viewOpening" },
  { view: "recommended", label: "puzzles.viewRecommended" },
]

type T = ReturnType<typeof useI18n>["t"]

export default function PuzzlesPage() {
  const { t, formatNumber } = useI18n()
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [draft, setDraft] = useState<PuzzleLibraryFilters>(EMPTY_PUZZLE_LIBRARY_FILTERS)
  const [filters, setFilters] = useState<PuzzleLibraryFilters>(EMPTY_PUZZLE_LIBRARY_FILTERS)
  const [urlReady, setUrlReady] = useState(false)
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState<V2PuzzleListResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const initial = parsePuzzleLibraryFilters(window.location.search)
    setDraft(initial)
    setFilters(initial)
    setOffset(parsePuzzleLibraryOffset(window.location.search, PAGE_SIZE))
    setUrlReady(true)
  }, [])

  // Keep the URL in sync so a filtered view can be shared, bookmarked and restored with Back.
  useEffect(() => {
    if (!urlReady) return
    const search = withOffset(puzzleLibraryFiltersToSearch(filters), offset)
    if (search !== window.location.search) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}`)
    }
  }, [filters, offset, urlReady])

  useEffect(() => {
    if (!user?.id || !urlReady) return

    let cancelled = false
    const loadPuzzles = async () => {
      try {
        setIsLoading(true)
        setError(null)
        const puzzles = await getPuzzles({ ...puzzleLibraryFiltersToParams(filters), offset, limit: PAGE_SIZE })
        if (!cancelled) {
          setData(puzzles)
        }
      } catch (loadError) {
        if (!cancelled) {
          setData(null)
          setError(loadError instanceof Error ? loadError.message : t("puzzles.loadErrorTitle"))
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadPuzzles()

    return () => {
      cancelled = true
    }
  }, [user?.id, urlReady, filters, offset, t])

  // A stale or shared ?offset= beyond the results falls back to the first page.
  useEffect(() => {
    if (data && offset > 0 && offset >= data.total_count) {
      setOffset(0)
    }
  }, [data, offset])

  const totalCount = data?.total_count ?? 0
  const puzzles = data?.puzzles ?? []
  const hasNextPage = offset + PAGE_SIZE < totalCount
  const pageStart = totalCount === 0 ? 0 : offset + 1
  const pageEnd = Math.min(offset + PAGE_SIZE, totalCount)
  const importedProfiles = user?.chess_profiles?.filter(profile => (profile.games_fetched || 0) > 0) ?? []
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters])
  const quickView = quickViewOf(filters)

  const updateFilters = (next: PuzzleLibraryFilters) => {
    setFilters(next)
    setDraft(next)
    setOffset(0)
  }

  const applyFilters = (event: FormEvent) => {
    event.preventDefault()
    updateFilters({ ...draft, username: draft.username.trim(), tag: draft.tag.trim() })
  }

  const setDraftField = <K extends keyof PuzzleLibraryFilters>(key: K, value: PuzzleLibraryFilters[K]) => {
    setDraft(current => ({ ...current, [key]: value }))
  }

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <div className="mb-6 sm:mb-8">
            <Link href="/game-review" className="inline-block mb-4">
              <Button variant="outline" size="sm" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50">
                <ArrowLeft className="h-4 w-4 mr-2" />
                {t("puzzles.backToAnalysis")}
              </Button>
            </Link>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">{t("puzzles.title")}</h1>
                <p className="text-sm sm:text-base text-slate-500 mt-1">{t("puzzles.subtitle")}</p>
              </div>
              <Badge variant="outline" className="self-start sm:self-auto bg-blue-50/80 border-blue-200 text-blue-700 tabular-nums px-3 py-1">
                {t("puzzles.count", { count: formatNumber(totalCount) })}
              </Badge>
            </div>
          </div>

          {userError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {userError}
            </div>
          )}

          {isLoadingUser ? (
            <LoadingState label={t("puzzles.loadingUser")} />
          ) : !user?.id ? (
            <EmptyState title={t("puzzles.signInTitle")} message={t("puzzles.signInMessage")} />
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div role="group" aria-label={t("puzzles.viewLabel")} className="grid w-full grid-cols-3 rounded-lg border border-slate-200 bg-white p-1 shadow-sm sm:inline-grid sm:w-auto sm:auto-cols-max sm:grid-flow-col sm:grid-cols-none">
                  {QUICK_VIEWS.map(({ view, label }) => (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={quickView === view}
                      data-testid={`puzzle-view-${view}`}
                      onClick={() => updateFilters(withQuickView(filters, view))}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:px-3 sm:text-sm ${quickView === view ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-600 md:hidden">
                  {t("puzzles.sortLabel")}
                  <select
                    value={filters.sort}
                    onChange={(event) => updateFilters({ ...filters, sort: event.target.value as PuzzleSort })}
                    className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900"
                  >
                    <option value="">{t("puzzles.sortNewest")}</option>
                    <option value="difficulty_desc">{t("puzzles.sortHardest")}</option>
                    <option value="difficulty_asc">{t("puzzles.sortEasiest")}</option>
                  </select>
                </label>
              </div>

              <Card className="mb-6 bg-white border-slate-200 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900">
                    <Search className="h-4 w-4 text-slate-500" />
                    {t("puzzles.filters")}
                    {activeFilterCount > 0 && <Badge variant="secondary" className="bg-slate-100 text-slate-700 shadow-none">{activeFilterCount}</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={applyFilters} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-2">
                      <Label htmlFor="platform">{t("puzzles.platform")}</Label>
                      <select id="platform" value={draft.platform} onChange={(event) => setDraftField("platform", event.target.value)} className={SELECT_CLASS}>
                        <option value="">{t("common.all")}</option>
                        <option value="lichess.org">Lichess</option>
                        <option value="chess.com">Chess.com</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="username">{t("puzzles.username")}</Label>
                      <Input id="username" value={draft.username} onChange={(event) => setDraftField("username", event.target.value)} placeholder="zsmickycat" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="time-class">{t("reviewQueue.timeControl")}</Label>
                      <select id="time-class" value={draft.timeClass} onChange={(event) => setDraftField("timeClass", event.target.value)} className={SELECT_CLASS}>
                        <option value="">{t("common.all")}</option>
                        {TIME_CLASSES.map(timeClass => (
                          <option key={timeClass} value={timeClass}>{t(`timeClass.${timeClass}`)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="theme-group">{t("puzzles.themeGroup")}</Label>
                      <select id="theme-group" value={draft.themeGroup} onChange={(event) => setDraftField("themeGroup", event.target.value)} className={SELECT_CLASS}>
                        <option value="">{t("common.all")}</option>
                        {THEME_GROUPS.map(group => (
                          <option key={group} value={group}>{t(`themeGroup.${group}`)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="game-phase">{t("puzzles.gamePhase")}</Label>
                      <select id="game-phase" value={draft.gamePhase} onChange={(event) => setDraftField("gamePhase", event.target.value)} className={SELECT_CLASS}>
                        <option value="">{t("common.all")}</option>
                        {PHASES.map(phase => (
                          <option key={phase} value={phase}>{t(`puzzles.phase.${phase}`)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tag">{t("puzzles.tag")}</Label>
                      <Input id="tag" value={draft.tag} onChange={(event) => setDraftField("tag", event.target.value)} placeholder="fork" />
                    </div>
                    <div className="space-y-2" role="group" aria-labelledby="difficulty-label">
                      <Label id="difficulty-label">{t("puzzles.difficulty")}</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={`${t("puzzles.difficulty")} ${t("puzzles.difficultyMin")}`}
                          inputMode="numeric"
                          type="number"
                          min={0}
                          max={4000}
                          value={draft.minDifficulty}
                          onChange={(event) => setDraftField("minDifficulty", event.target.value)}
                          placeholder={t("puzzles.difficultyMin")}
                          className="tabular-nums"
                        />
                        <span className="text-slate-400" aria-hidden>–</span>
                        <Input
                          aria-label={`${t("puzzles.difficulty")} ${t("puzzles.difficultyMax")}`}
                          inputMode="numeric"
                          type="number"
                          min={0}
                          max={4000}
                          value={draft.maxDifficulty}
                          onChange={(event) => setDraftField("maxDifficulty", event.target.value)}
                          placeholder={t("puzzles.difficultyMax")}
                          className="tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex items-end gap-2">
                      <Button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                        <Search className="h-4 w-4 mr-2" />
                        {t("common.apply")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="border-slate-200 text-slate-700 hover:bg-slate-50"
                        onClick={() => updateFilters({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, phaseTag: filters.phaseTag, recommended: filters.recommended, sort: filters.sort })}
                      >
                        {t("common.clear")}
                      </Button>
                    </div>
                  </form>
                  {importedProfiles.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {importedProfiles.map(profile => (
                        <button
                          key={`${profile.platform}-${profile.username}`}
                          type="button"
                          onClick={() => updateFilters({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, platform: profile.platform, username: profile.username, timeClass: filters.timeClass, phaseTag: filters.phaseTag, recommended: filters.recommended, sort: filters.sort })}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          {profile.platform} / {profile.username}
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-white border-slate-200 shadow-sm">
                <CardContent className="p-0">
                  {isLoading && !data ? (
                    <LoadingState label={t("puzzles.loading")} />
                  ) : error ? (
                    <EmptyState title={t("puzzles.loadErrorTitle")} message={error} />
                  ) : puzzles.length === 0 ? (
                    <EmptyState title={t("puzzles.emptyTitle")} message={t("puzzles.emptyMessage")} />
                  ) : (
                    <PuzzleList
                      puzzles={puzzles}
                      dimmed={isLoading}
                      showRecommendedMarker={quickView !== "recommended"}
                      sort={filters.sort}
                      onToggleSort={() => updateFilters({ ...filters, sort: nextDifficultySort(filters.sort) })}
                    />
                  )}
                </CardContent>
              </Card>

              {!error && totalCount > 0 && (
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-gray-600 tabular-nums">
                    {t("puzzles.showing", { start: formatNumber(pageStart), end: formatNumber(pageEnd), total: formatNumber(totalCount) })}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" disabled={offset === 0 || isLoading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
                      <ChevronLeft className="h-4 w-4 mr-2" />
                      {t("common.previous")}
                    </Button>
                    <Button variant="outline" disabled={!hasNextPage || isLoading} onClick={() => setOffset(offset + PAGE_SIZE)}>
                      {t("common.next")}
                      <ChevronRight className="h-4 w-4 ml-2" />
                    </Button>
                  </div>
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

function translatedOr(t: T, key: string, fallback: string): string {
  return key in en ? t(key as TranslationKey) : fallback
}

function humanize(value: string): string {
  return value.replace(/_/g, " ").toLowerCase().replace(/\b\w/, (char) => char.toUpperCase())
}

function themeLabel(t: T, theme: string): string {
  return translatedOr(t, `puzzleTheme.${theme.toLowerCase()}`, humanize(theme))
}

function themeGroupLabel(t: T, group: string | undefined): string {
  return group ? translatedOr(t, `themeGroup.${group}`, humanize(group)) : t("puzzles.unclassified")
}

function phaseLabel(t: T, phase: string | undefined): string {
  return phase && (PHASES as readonly string[]).includes(phase) ? t(`puzzles.phase.${phase}` as TranslationKey) : t("puzzles.phase.unknown")
}

function colorLabel(t: T, color: string): string {
  return color === "black" ? t("common.black") : t("common.white")
}

/** Difficulty rating with a dot marking puzzles recommended for Review; older puzzles have no rating. */
function Difficulty({ puzzle, showRecommendedMarker }: { puzzle: V2PuzzleListItem; showRecommendedMarker: boolean }) {
  const { t, formatNumber } = useI18n()
  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      {puzzle.difficulty_rating === undefined ? (
        <span className="text-slate-400" title={t("puzzles.notRated")}>
          <span aria-hidden>–</span>
          <span className="sr-only">{t("puzzles.notRated")}</span>
        </span>
      ) : (
        <span className="font-medium text-slate-900">{formatNumber(puzzle.difficulty_rating)}</span>
      )}
      {showRecommendedMarker && puzzle.recommended_for_review && (
        <span
          className="h-2 w-2 rounded-full bg-blue-600"
          role="img"
          aria-label={t("puzzles.viewRecommended")}
          title={t("puzzles.viewRecommended")}
          data-testid="puzzle-recommended"
        />
      )}
    </span>
  )
}

function PuzzleList({
  puzzles,
  sort,
  onToggleSort,
  dimmed,
  showRecommendedMarker,
}: {
  puzzles: V2PuzzleListItem[]
  sort: PuzzleSort
  onToggleSort: () => void
  dimmed: boolean
  showRecommendedMarker: boolean
}) {
  const { t, formatDate } = useI18n()
  return (
    <div aria-busy={dimmed} className={dimmed ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <div className="divide-y md:hidden">
        {puzzles.map(puzzle => (
          <div key={puzzle.id} className="p-4" data-testid="puzzle-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-medium text-gray-900">{themeLabel(t, puzzle.theme)}</div>
                <div className="text-sm text-gray-500">{themeGroupLabel(t, puzzle.theme_group)}</div>
              </div>
              <Badge variant="outline">{colorLabel(t, puzzle.puzzle_color)}</Badge>
            </div>
            <div className="mt-3 font-mono text-xs text-gray-700 break-all">{puzzle.fen}</div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs uppercase text-gray-500">{t("puzzles.colGame")}</div>
                <div>{puzzle.game.platform} / {puzzle.game.username}</div>
              </div>
              <div>
                <div className="text-xs uppercase text-gray-500">{t("puzzles.colMove")}</div>
                <div>{puzzle.game_move} · {phaseLabel(t, puzzle.phase_tag ?? puzzle.game_phase)}</div>
              </div>
              <div>
                <div className="text-xs uppercase text-gray-500">{t("puzzles.difficulty")}</div>
                <Difficulty puzzle={puzzle} showRecommendedMarker={showRecommendedMarker} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {puzzle.tags.slice(0, 4).map(tag => (
                <Badge key={tag} variant="outline">{tag}</Badge>
              ))}
            </div>
            <Link href={`/puzzles/${encodeURIComponent(puzzle.id)}`} className="mt-3 inline-flex items-center text-sm font-medium text-blue-600 hover:underline">
              {t("puzzles.details")}
              <Eye className="h-3.5 w-3.5 ml-1" />
            </Link>
          </div>
        ))}
      </div>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="hidden lg:table-cell">{t("puzzles.colPuzzle")}</TableHead>
              <TableHead>{t("puzzles.colGame")}</TableHead>
              <TableHead>{t("puzzles.colTheme")}</TableHead>
              <TableHead aria-sort={sort === "difficulty_asc" ? "ascending" : sort === "difficulty_desc" ? "descending" : "none"}>
                <button type="button" onClick={onToggleSort} className="inline-flex items-center gap-1 rounded-sm hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" data-testid="sort-difficulty">
                  {t("puzzles.difficulty")}
                  {sort === "difficulty_desc" ? <ArrowDown className="h-3.5 w-3.5" /> : sort === "difficulty_asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />}
                </button>
              </TableHead>
              <TableHead>{t("puzzles.colMove")}</TableHead>
              <TableHead>{t("puzzles.colColor")}</TableHead>
              <TableHead className="text-right">{t("puzzles.colActions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {puzzles.map(puzzle => (
              <TableRow key={puzzle.id}>
                <TableCell className="hidden lg:table-cell">
                  <div className="font-mono text-xs text-gray-700 max-w-[260px] truncate">{puzzle.fen}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {puzzle.tags.slice(0, 3).map(tag => (
                      <Badge key={tag} variant="outline">{tag}</Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-gray-900">{puzzle.game.platform} / {puzzle.game.username}</div>
                  <div className="text-xs text-gray-500">{formatDate(puzzle.game.game_time, { month: "short", day: "numeric", year: "numeric" })} · {puzzle.game.time_control}</div>
                  <div className="mt-1 flex flex-wrap gap-1 lg:hidden">
                    {puzzle.tags.slice(0, 3).map(tag => (
                      <Badge key={tag} variant="outline">{tag}</Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div>{themeLabel(t, puzzle.theme)}</div>
                  <div className="text-xs text-gray-500">{themeGroupLabel(t, puzzle.theme_group)}</div>
                </TableCell>
                <TableCell>
                  <Difficulty puzzle={puzzle} showRecommendedMarker={showRecommendedMarker} />
                </TableCell>
                <TableCell>
                  <div>{puzzle.game_move}</div>
                  <div className="text-xs text-gray-500">{phaseLabel(t, puzzle.phase_tag ?? puzzle.game_phase)}</div>
                </TableCell>
                <TableCell>{colorLabel(t, puzzle.puzzle_color)}</TableCell>
                <TableCell className="text-right">
                  <Link href={`/puzzles/${encodeURIComponent(puzzle.id)}`} className="inline-flex items-center text-sm font-medium text-blue-600 hover:underline">
                    {t("puzzles.details")}
                    <Eye className="h-3.5 w-3.5 ml-1" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-gray-600">
      <Loader2 className="h-5 w-5 animate-spin mr-2" />
      {label}
    </div>
  )
}

function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="py-12 px-6 text-center">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mt-2 text-sm text-gray-600">{message}</p>
    </div>
  )
}
