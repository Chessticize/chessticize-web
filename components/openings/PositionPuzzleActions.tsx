"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Crosshair, ListOrdered } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AddToReviewButton } from "@/components/puzzles/PuzzlePractice"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getPuzzle, getPuzzles, type ReviewMode, type V2PuzzleListItem } from "@/lib/api/library"
import type { RepertoireColor, RepertoireFinding } from "@/lib/openings/repertoire"
import { fullmoveNumber, matchOpeningPuzzle, primaryReviewMode } from "@/lib/puzzles/decision-position"

const PAGE_SIZE = 100
const MAX_PAGES = 5

// Matched puzzles per finding, kept for the session so moving around the tree doesn't refetch.
const matchCache = new Map<string, Promise<V2PuzzleListItem | null>>()

/**
 * Candidate puzzles sit within a move of the position: the opponent's setup move can be in the
 * previous fullmove, and stored move numbers differ slightly between extractor versions.
 */
async function findPositionPuzzle(color: RepertoireColor, finding: RepertoireFinding): Promise<V2PuzzleListItem | null> {
  const move = fullmoveNumber(finding.fullFen)
  const candidates: V2PuzzleListItem[] = []
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response = await getPuzzles({
      user_color: color,
      game_move_min: Math.max(0, move - 2),
      game_move_max: move + 1,
      include_solution: true,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    })
    candidates.push(...response.puzzles)
    if (candidates.length >= response.total_count || response.puzzles.length < PAGE_SIZE) break
  }
  const match = matchOpeningPuzzle(candidates, { fen: finding.fullFen, playedUci: finding.playedUci })
  if (!match) return null
  // The detail adds the Arrow Duel and review status.
  return (await getPuzzle(match.id, { includeSolution: true })).puzzle
}

function cacheKey(color: RepertoireColor, finding: RepertoireFinding) {
  return `${color}|${finding.id}|${finding.fenKey}`
}

function cachedPositionPuzzle(color: RepertoireColor, finding: RepertoireFinding) {
  const key = cacheKey(color, finding)
  let pending = matchCache.get(key)
  if (!pending) {
    pending = findPositionPuzzle(color, finding)
    pending.catch(() => matchCache.delete(key))
    matchCache.set(key, pending)
  }
  return pending
}

/** Mobile parity: the finding's game puzzle as one drill (Arrow Duel or Line Drill) plus Add to Review. */
export function PositionPuzzleActions({ color, finding }: { color: RepertoireColor; finding: RepertoireFinding }) {
  const { t } = useI18n()
  const [puzzle, setPuzzle] = useState<V2PuzzleListItem | null>(null)
  const [reviewModes, setReviewModes] = useState<ReviewMode[]>([])

  useEffect(() => {
    let cancelled = false
    setPuzzle(null)
    cachedPositionPuzzle(color, finding)
      .then((match) => {
        if (cancelled) return
        setPuzzle(match)
        setReviewModes(match?.review_modes ?? [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [color, finding])

  if (!puzzle) return null

  const reviewMode = primaryReviewMode(puzzle)
  const isLeak = Boolean(finding.playedUci && finding.bestUci && finding.playedUci !== finding.bestUci)
  const drill = reviewMode === "arrow_duel" && isLeak ? "arrow_duel" : puzzle.moves?.length ? "line" : null
  const href = drill ? `/puzzles/${encodeURIComponent(puzzle.id)}?practice=${drill}` : null

  return (
    <div className="mt-3 flex flex-wrap items-start gap-2" data-testid="openings-position-puzzle">
      {href && (
        <Button asChild size="sm">
          <Link href={href} data-testid={`openings-drill-${drill}`}>
            {drill === "arrow_duel" ? <Crosshair className="mr-1.5 h-4 w-4" /> : <ListOrdered className="mr-1.5 h-4 w-4" />}
            {drill === "arrow_duel" ? t("common.arrowDuel") : t("openings.action.lineDrill")}
          </Link>
        </Button>
      )}
      <AddToReviewButton
        puzzleId={puzzle.id}
        mode={reviewMode}
        inReview={reviewModes.includes(reviewMode)}
        onEnrolled={(mode) => {
          const modes = [...new Set([...reviewModes, mode])]
          setReviewModes(modes)
          // Revisiting the position should still show "In Review".
          matchCache.set(cacheKey(color, finding), Promise.resolve({ ...puzzle, review_modes: modes }))
        }}
      />
    </div>
  )
}
