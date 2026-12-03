"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Crosshair, ListOrdered, Loader2 } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Button } from "@/components/ui/button"
import { AddToReviewButton, PuzzlePractice, type PracticeMode } from "@/components/puzzles/PuzzlePractice"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getPuzzle, getPuzzles, type ReviewMode, type V2PuzzleListItem } from "@/lib/api/library"
import { parsePuzzleLibraryFilters, puzzleLibraryFiltersToParams, puzzleLibraryFiltersToSearch } from "@/lib/puzzle-library-filters"
import { primaryReviewMode } from "@/lib/puzzles/decision-position"
import { useUserContext } from "@/hooks/useUserContext"
import { cn } from "@/lib/utils"

const WINDOW = 50
const OUTLINE = "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"

/** Plies played before a FEN, for opening the source game at the puzzle position. */
function pliesBeforeFen(fen: string): number {
  const parts = fen.trim().split(/\s+/)
  const fullmove = Number.parseInt(parts[5] ?? "1", 10)
  return Math.max(0, ((Number.isFinite(fullmove) ? fullmove : 1) - 1) * 2 + (parts[1] === "b" ? 1 : 0))
}

/** Mobile's "Practice My Game Puzzles": step through the filtered list one puzzle at a time. */
export default function PuzzlePracticePage() {
  const { t, formatNumber } = useI18n()
  const { user, isLoading: isLoadingUser } = useUserContext()
  const [setup, setSetup] = useState<{ search: string; start: number } | null>(null)
  const [items, setItems] = useState<Array<V2PuzzleListItem | undefined>>([])
  const [total, setTotal] = useState<number | null>(null)
  const [index, setIndex] = useState(0)
  const [detail, setDetail] = useState<V2PuzzleListItem | null>(null)
  const [mode, setMode] = useState<PracticeMode>("line")
  const [answered, setAnswered] = useState(false)
  const [reviewModes, setReviewModes] = useState<ReviewMode[]>([])
  const [error, setError] = useState<string | null>(null)
  const loadedWindows = useRef(new Set<number>())

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const start = Math.max(0, Number.parseInt(params.get("start") ?? "0", 10) || 0)
    params.delete("start")
    const query = params.toString()
    setSetup({ search: query ? `?${query}` : "", start })
    setIndex(start)
  }, [])

  const filterParams = useMemo(() => (setup ? puzzleLibraryFiltersToParams(parsePuzzleLibraryFilters(setup.search)) : null), [setup])
  const backHref = `/puzzles${setup ? puzzleLibraryFiltersToSearch(parsePuzzleLibraryFilters(setup.search)) : ""}`

  const ensureWindow = useCallback(
    async (at: number) => {
      if (!filterParams) return
      const offset = Math.floor(at / WINDOW) * WINDOW
      if (loadedWindows.current.has(offset)) return
      loadedWindows.current.add(offset)
      try {
        const response = await getPuzzles({ ...filterParams, offset, limit: WINDOW })
        setTotal(response.total_count)
        setItems((current) => {
          const next = [...current]
          response.puzzles.forEach((puzzle, i) => {
            next[offset + i] = puzzle
          })
          return next
        })
      } catch (loadError) {
        loadedWindows.current.delete(offset)
        setError(loadError instanceof Error ? loadError.message : String(loadError))
      }
    },
    [filterParams],
  )

  useEffect(() => {
    if (!user?.id || !filterParams) return
    void ensureWindow(index)
    void ensureWindow(index + 1)
  }, [user?.id, filterParams, index, ensureWindow])

  const current = items[index]
  useEffect(() => {
    if (!current) return
    let cancelled = false
    setDetail(null)
    setAnswered(false)
    getPuzzle(current.id, { includeSolution: true })
      .then(({ puzzle }) => {
        if (cancelled) return
        setDetail(puzzle)
        setMode(primaryReviewMode(puzzle) === "arrow_duel" ? "arrow_duel" : "line")
        setReviewModes(puzzle.review_modes ?? [])
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : String(loadError))
      })
    return () => {
      cancelled = true
    }
  }, [current])

  const canPrevious = index > 0
  const canNext = total !== null && index + 1 < total
  const go = useCallback(
    (next: number) => {
      if (total === null || next < 0 || next >= total) return
      setIndex(next)
      const url = new URL(window.location.href)
      if (next > 0) url.searchParams.set("start", String(next))
      else url.searchParams.delete("start")
      window.history.replaceState(window.history.state, "", url.toString())
    },
    [total],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) return
      if (event.key === "ArrowRight" && canNext) go(index + 1)
      else if (event.key === "ArrowLeft" && canPrevious) go(index - 1)
      else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [go, index, canNext, canPrevious])

  const reviewMode: ReviewMode = detail ? primaryReviewMode(detail) : "regular"
  const hasDuel = reviewMode === "arrow_duel"
  const opponent = detail?.game.opponent?.username
  const provenance = detail
    ? opponent
      ? t("puzzles.provenanceWithOpponent", { opponent, move: String(detail.game_move) })
      : t("puzzles.provenanceMoveOnly", { move: String(detail.game_move) })
    : ""

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D12]">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <div className="mx-auto max-w-[520px] lg:max-w-none">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Button asChild variant="outline" size="sm" className={cn("h-9 w-9 shrink-0 p-0", OUTLINE)}>
                <Link href={backHref} aria-label={t("common.back")} title={t("common.back")}>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <h1 className="truncate text-xl font-semibold sm:text-2xl tracking-tight text-slate-900 dark:text-[#F2F2F7]">{t("hub.puzzlesPlain")}</h1>
              {total !== null && total > 0 && (
                <span className="text-sm tabular-nums text-slate-500 dark:text-[#AEAEB2]" data-testid="practice-progress">
                  {formatNumber(index + 1)} / {formatNumber(total)}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" variant="outline" size="sm" aria-label={t("puzzles.prevA11y")} title={t("puzzles.prevA11y")} disabled={!canPrevious} onClick={() => go(index - 1)} className={cn("h-9 w-9 p-0", OUTLINE)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" aria-label={t("puzzles.nextA11y")} title={t("puzzles.nextA11y")} disabled={!canNext} onClick={() => go(index + 1)} className={cn("h-9 w-9 p-0", OUTLINE)} data-testid="practice-next-icon">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {isLoadingUser || (!error && (!detail || total === null) && total !== 0) ? (
            <div className="flex items-center justify-center py-12 text-slate-500 dark:text-[#AEAEB2]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : error ? (
            <p className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600 dark:border-[#38383A] dark:bg-[#1C1C1E] dark:text-[#AEAEB2]">{error}</p>
          ) : total === 0 || !detail ? (
            <p className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600 dark:border-[#38383A] dark:bg-[#1C1C1E] dark:text-[#AEAEB2]">{t("puzzles.emptyTitle")}</p>
          ) : (
            <div data-testid="practice-session">
              <PuzzlePractice
                key={`${detail.id}-${mode}`}
                puzzle={detail}
                mode={mode}
                onResult={() => setAnswered(true)}
                asideTop={
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/games/${encodeURIComponent(detail.game.id)}?ply=${pliesBeforeFen(detail.fen)}`}
                        className="min-w-0 truncate rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-[#2C2C2E] dark:text-[#D1D1D6]"
                        data-testid="practice-provenance"
                      >
                        {provenance}
                      </Link>
                      <AddToReviewButton
                        puzzleId={detail.id}
                        mode={reviewMode}
                        inReview={reviewModes.includes(reviewMode)}
                        onEnrolled={(enrolled) => setReviewModes((modes) => [...new Set([...modes, enrolled])])}
                        className="h-8 shrink-0 text-xs"
                      />
                    </div>
                    {hasDuel && (
                      <div className="flex gap-1.5" role="group">
                        {([
                          ["arrow_duel", t("common.arrowDuel"), Crosshair],
                          ["line", t("openings.action.lineDrill"), ListOrdered],
                        ] as const).map(([value, label, Icon]) => (
                          <Button
                            key={value}
                            type="button"
                            size="sm"
                            variant={mode === value ? "default" : "outline"}
                            aria-pressed={mode === value}
                            onClick={() => setMode(value)}
                            className={mode === value ? undefined : OUTLINE}
                          >
                            <Icon className="mr-1.5 h-4 w-4" />
                            {label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </>
                }
                asideBottom={
                  answered ? (
                    <>
                      {answered && canNext && (
                        <Button type="button" className="w-full" onClick={() => go(index + 1)} data-testid="practice-next">
                          {t("puzzles.practiceNext")}
                          <ArrowRight className="ml-1.5 h-4 w-4" />
                        </Button>
                      )}
                      {answered && !canNext && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-[#38383A] dark:bg-[#1C1C1E]" data-testid="practice-finished">
                          <span className="min-w-0 text-sm font-medium text-slate-700 dark:text-[#D1D1D6]">
                            {t("puzzles.practiceDone")}
                          </span>
                          <Button asChild size="sm" className="shrink-0">
                            <Link href={backHref}>{t("puzzles.backToPuzzles")}</Link>
                          </Button>
                        </div>
                      )}
                    </>
                  ) : undefined
                }
              />
            </div>
          )}
          </div>
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}
