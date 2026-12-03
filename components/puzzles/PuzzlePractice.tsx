"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, CheckCircle2, Loader2, Plus, RotateCcw, XCircle } from "lucide-react"
import { ChessBoard } from "@/components/puzzle-sprint/ChessBoard"
import { ArrowDuelIndicator, TurnIndicator } from "@/components/puzzle-sprint/SprintIndicators"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import { enrollReviewQueueItem, type ReviewMode, type V2PuzzleListItem } from "@/lib/api/library"
import { deterministicArrowOrder } from "@/lib/chess/san-helpers"
import { arrowDuelDecisionFen } from "@/lib/puzzles/decision-position"
import { cn } from "@/lib/utils"

export type PracticeMode = "line" | "arrow_duel"

export function parsePracticeMode(value: string | null | undefined): PracticeMode | null {
  return value === "line" || value === "arrow_duel" ? value : null
}

type PracticePuzzle = Pick<V2PuzzleListItem, "id" | "fen" | "moves" | "arrow_duel">

/** Solve one game puzzle outside the review queue: its line, or its Arrow Duel choice. */
export function PuzzlePractice({
  puzzle,
  mode,
  onResult,
  asideTop,
  asideBottom,
}: {
  puzzle: PracticePuzzle
  mode: PracticeMode
  onResult?: (correct: boolean) => void
  /** With side content, desktop puts the board left and the prompt/result plus this content right. */
  asideTop?: React.ReactNode
  asideBottom?: React.ReactNode
}) {
  const { t } = useI18n()
  const [round, setRound] = useState(0)
  const [solved, setSolved] = useState<boolean | null>(null)
  const duelFen = useMemo(() => arrowDuelDecisionFen(puzzle), [puzzle])
  const duel = puzzle.arrow_duel
  const candidates = useMemo(
    () => (duel ? deterministicArrowOrder(puzzle.id, [duel.blunder_move, duel.best_move]) : undefined),
    [duel, puzzle.id],
  )

  useEffect(() => {
    setSolved(null)
    setRound(0)
  }, [mode, puzzle.id])

  const isDuel = mode === "arrow_duel" && duelFen && duel && candidates
  if (!isDuel && !puzzle.moves?.length) return null

  const status = (
    <>
      {/* Once answered, the strip above the board carries the result instead of the prompt. */}
      {solved === null ? (
        isDuel ? <ArrowDuelIndicator fen={duelFen} /> : <TurnIndicator fen={puzzle.fen} />
      ) : (
        <div
          className={cn(
            "flex min-h-[54px] items-center justify-between gap-3 rounded-xl border px-3 py-2",
            solved
              ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40"
              : "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
          )}
          role="status"
        >
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-sm font-semibold",
              solved ? "text-emerald-700 dark:text-[#4CD964]" : "text-red-700 dark:text-[#FF6961]",
            )}
          >
            {solved ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {solved ? t("reviewQueue.correct") : t("reviewQueue.incorrect")}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-white dark:bg-[#262628]"
            onClick={() => {
              setSolved(null)
              setRound((value) => value + 1)
            }}
          >
            <RotateCcw className="mr-1.5 h-4 w-4" />
            {t("common.tryAgain")}
          </Button>
        </div>
      )}
    </>
  )
  const board = (
    <div className="rounded-xl border border-slate-200 bg-white p-1.5 dark:border-[#38383A] dark:bg-[#1C1C1E]">
      {isDuel ? (
        <ChessBoard
          key={`${puzzle.id}-duel-${round}`}
          fen={duelFen}
          mode="arrowduel"
          candidateMoves={candidates}
          bestMove={duel.best_move}
          blunderMove={duel.blunder_move}
          disabled={solved !== null}
          onMoveChosen={(_move, isCorrect) => {
            setSolved(isCorrect)
            onResult?.(isCorrect)
          }}
        />
      ) : (
        <ChessBoard
          key={`${puzzle.id}-line-${round}`}
          fen={puzzle.fen}
          solutionMoves={puzzle.moves ?? []}
          mode="puzzle"
          disabled={solved !== null}
          onPuzzleComplete={(success) => {
            setSolved(success)
            onResult?.(success)
          }}
        />
      )}
    </div>
  )

  if (asideTop === undefined && asideBottom === undefined) {
    return (
      <div className="max-w-[520px] space-y-3" data-testid={`practice-${mode}`}>
        {status}
        {board}
      </div>
    )
  }

  // Phones: side content, prompt, board, then what's next. Desktop: board left, the rest right.
  return (
    <div
      className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,min(520px,calc(100vh_-_250px)))_minmax(260px,1fr)] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-6"
      data-testid={`practice-${mode}`}
    >
      {asideTop && <div className="space-y-3 lg:col-start-2 lg:row-start-1">{asideTop}</div>}
      <div className="lg:col-start-2 lg:row-start-2">{status}</div>
      <div className="lg:col-start-1 lg:row-span-4 lg:row-start-1">{board}</div>
      {asideBottom && <div className="lg:col-start-2 lg:row-start-3">{asideBottom}</div>}
    </div>
  )
}

/** "Add to Review" that turns into a quiet "In Review" once the puzzle is enrolled. */
export function AddToReviewButton({
  puzzleId,
  mode,
  inReview,
  onEnrolled,
  className,
}: {
  puzzleId: string
  mode: ReviewMode
  inReview: boolean
  onEnrolled: (mode: ReviewMode) => void
  className?: string
}) {
  const { t } = useI18n()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  if (inReview) {
    return (
      <span
        className={cn("inline-flex h-9 items-center gap-1.5 px-1 text-sm font-medium text-emerald-700 dark:text-[#4CD964]", className)}
        data-testid="add-to-review"
        role="status"
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        {t("openings.action.inReview")}
      </span>
    )
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        data-testid="add-to-review"
        className={className}
        onClick={async () => {
          setPending(true)
          setFailed(false)
          try {
            await enrollReviewQueueItem(puzzleId, mode)
            onEnrolled(mode)
          } catch {
            setFailed(true)
          } finally {
            setPending(false)
          }
        }}
      >
        {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
        {t("openings.action.addToReview")}
      </Button>
      {failed && (
        <span className="text-xs text-red-700 dark:text-[#FF6961]" role="alert">
          {t("reviewQueue.addError")}
        </span>
      )}
    </span>
  )
}
