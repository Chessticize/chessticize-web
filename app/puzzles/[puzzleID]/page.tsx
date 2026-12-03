"use client"

import { useMemo, useRef, useState, useEffect } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Crosshair, Gamepad2, ListOrdered, Loader2 } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { getPuzzle, type ReviewMode, type V2PuzzleListItem } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { playbackHighlight, usePunishmentPlayback } from "@/hooks/usePunishmentPlayback"
import { useI18n } from "@/components/i18n/i18n-provider"
import { ChessBoard, type ChessBoardRef } from "@/components/puzzle-sprint/ChessBoard"
import { PunishmentLineControls } from "@/components/arrow-duel/PunishmentLineControls"
import { buildPunishmentPlayback, playbackOrientation, type PunishmentPlayback } from "@/lib/chess/punishment-line"
import { Chess } from "chess.js"
import { AddToReviewButton, PuzzlePractice, parsePracticeMode, type PracticeMode } from "@/components/puzzles/PuzzlePractice"
import { primaryReviewMode } from "@/lib/puzzles/decision-position"

export default function PuzzleDetailPage() {
  const params = useParams<{ puzzleID: string }>()
  const puzzleID = Array.isArray(params.puzzleID) ? params.puzzleID[0] : params.puzzleID
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [puzzle, setPuzzle] = useState<V2PuzzleListItem | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id || !puzzleID) {
      setPuzzle(null)
      setError(null)
      setIsLoading(false)
      return
    }

    let cancelled = false
    const loadPuzzle = async () => {
      try {
        setIsLoading(true)
        setError(null)
        setPuzzle(null)
        // The solution stays hidden in the UI until the user asks for the Arrow Duel line.
        const response = await getPuzzle(puzzleID, { includeSolution: true })
        if (!cancelled) {
          setPuzzle(response.puzzle)
        }
      } catch (loadError) {
        if (!cancelled) {
          setPuzzle(null)
          setError(loadError instanceof Error ? loadError.message : "Failed to load puzzle")
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadPuzzle()

    return () => {
      cancelled = true
    }
  }, [user?.id, puzzleID])

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <div className="mb-6 sm:mb-8">
            <Link href="/puzzles" className="inline-block mb-4">
              <Button variant="outline" size="sm" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Puzzles
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">Puzzle Detail</h1>
              <p className="text-sm sm:text-base text-slate-500 mt-1">Generated tactical position from your games.</p>
            </div>
          </div>

          {userError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {userError}
            </div>
          )}

          {isLoadingUser ? (
            <LoadingState label="Loading user data..." />
          ) : !user?.id ? (
            <EmptyState title="Sign in to view this puzzle" message="Generated puzzle details appear here after sign-in." />
          ) : isLoading ? (
            <LoadingState label="Loading puzzle..." />
          ) : error ? (
            <EmptyState title="Could not load puzzle" message={error} />
          ) : puzzle ? (
            <PuzzleDetail puzzle={puzzle} />
          ) : (
            <EmptyState title="Puzzle not found" message="This puzzle is unavailable or no longer belongs to your account." />
          )}
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}

function PuzzleDetail({ puzzle }: { puzzle: V2PuzzleListItem }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>{formatLabel(puzzle.theme)}</CardTitle>
              <p className="mt-1 text-sm text-gray-600">{formatLabel(puzzle.theme_group || "unclassified")}</p>
            </div>
            <Badge variant="outline">{formatLabel(puzzle.puzzle_color)}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border bg-gray-50 p-3 font-mono text-xs text-gray-800 break-all">
            {puzzle.fen}
          </div>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DetailItem label="Move" value={`${puzzle.game_move}`} />
            <DetailItem label="Phase" value={formatLabel(puzzle.game_phase || "unknown")} />
            <DetailItem label="User Color" value={formatLabel(puzzle.user_color)} />
            <DetailItem label="Zugzwang" value={puzzle.zugzwang ? "Yes" : "No"} />
            <DetailItem label="Imported" value={formatDateTime(puzzle.created_at)} />
            <DetailItem label="Updated" value={formatDateTime(puzzle.updated_at)} />
          </dl>
          {puzzle.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {puzzle.tags.map(tag => (
                <Badge key={tag} variant="outline">{tag}</Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <PracticeCard puzzle={puzzle} />

      <ArrowDuelPunishment puzzle={puzzle} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Gamepad2 className="h-5 w-5" />
            Source Game
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DetailItem label="Profile" value={`${puzzle.game.platform} / ${puzzle.game.username}`} />
            <DetailItem label="Played" value={formatDateTime(puzzle.game.game_time)} />
            <DetailItem label="Time Control" value={puzzle.game.time_control} />
            <DetailItem label="Time Class" value={formatLabel(puzzle.game.time_class || "unknown")} />
            <DetailItem label="Result" value={formatLabel(puzzle.game.result)} />
            <DetailItem label="Rated" value={puzzle.game.rated ? "Rated" : "Casual"} />
          </dl>
          <Link href={`/games/${encodeURIComponent(puzzle.game.id)}`} className="mt-6 inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline">
            View game details
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}

function PracticeCard({ puzzle }: { puzzle: V2PuzzleListItem }) {
  const { t } = useI18n()
  const reviewMode = useMemo(() => primaryReviewMode(puzzle), [puzzle])
  const hasDuel = reviewMode === "arrow_duel"
  const hasLine = Boolean(puzzle.moves?.length)
  const [mode, setMode] = useState<PracticeMode | null>(null)
  const [reviewModes, setReviewModes] = useState<ReviewMode[]>(puzzle.review_modes ?? [])

  // ?practice=line|arrow_duel opens a drill directly (links from Openings).
  useEffect(() => {
    const requested = parsePracticeMode(new URLSearchParams(window.location.search).get("practice"))
    if (requested === "arrow_duel" && hasDuel) setMode("arrow_duel")
    else if (requested && hasLine) setMode("line")
  }, [hasDuel, hasLine])

  useEffect(() => setReviewModes(puzzle.review_modes ?? []), [puzzle])

  if (!hasDuel && !hasLine) return null

  const drillButton = (target: PracticeMode, label: string, Icon: typeof Crosshair) => (
    <Button
      type="button"
      size="sm"
      variant={mode === target ? "default" : "outline"}
      aria-pressed={mode === target}
      data-testid={`practice-${target}-button`}
      onClick={() => setMode(mode === target ? null : target)}
    >
      <Icon className="mr-1.5 h-4 w-4" />
      {label}
    </Button>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("openings.puzzles.practice")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-start gap-2">
          {hasDuel && drillButton("arrow_duel", t("common.arrowDuel"), Crosshair)}
          {hasLine && drillButton("line", t("openings.action.lineDrill"), ListOrdered)}
          <AddToReviewButton
            puzzleId={puzzle.id}
            mode={reviewMode}
            inReview={reviewModes.includes(reviewMode)}
            onEnrolled={(enrolled) => setReviewModes((current) => (current.includes(enrolled) ? current : [...current, enrolled]))}
          />
        </div>
        {mode && <PuzzlePractice puzzle={puzzle} mode={mode} />}
      </CardContent>
    </Card>
  )
}

/** Arrow Duel line for the decision position; for opponent_blunder_missed that is after moves[0]. */
function arrowDuelPlayback(puzzle: V2PuzzleListItem): PunishmentPlayback | null {
  const duel = puzzle.arrow_duel
  if (!duel?.punishment_line?.length) return null
  const direct = buildPunishmentPlayback(puzzle.fen, duel.blunder_move, duel.punishment_line)
  if (direct || !puzzle.moves?.[0]) return direct
  try {
    const chess = new Chess(puzzle.fen)
    const first = puzzle.moves[0]
    chess.move({ from: first.slice(0, 2), to: first.slice(2, 4), ...(first[4] ? { promotion: first[4] } : {}) })
    return buildPunishmentPlayback(chess.fen(), duel.blunder_move, duel.punishment_line)
  } catch {
    return null
  }
}

function ArrowDuelPunishment({ puzzle }: { puzzle: V2PuzzleListItem }) {
  const { t } = useI18n()
  const boardRef = useRef<ChessBoardRef>(null)
  const playback = useMemo(() => arrowDuelPlayback(puzzle), [puzzle])
  const [revealed, setRevealed] = useState(false)
  const controller = usePunishmentPlayback(boardRef, playback, revealed)
  if (!playback) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("common.arrowDuel")}</CardTitle>
      </CardHeader>
      <CardContent>
        {!revealed || !controller ? (
          <Button type="button" variant="outline" onClick={() => setRevealed(true)} data-testid="show-punishment">
            {t("arrowDuel.punishment.show")}
          </Button>
        ) : (
          <div className="max-w-[380px] space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-1.5 dark:border-[#38383A] dark:bg-[#1C1C1E]">
              <ChessBoard
                ref={boardRef}
                key={`${puzzle.id}-punishment`}
                fen={playback.startFen}
                mode="analysis"
                orientation={playbackOrientation(playback)}
                lastMoveHighlight={playbackHighlight(controller)}
                disabled
              />
            </div>
            <PunishmentLineControls controller={controller} />
            <Button type="button" variant="ghost" size="sm" onClick={() => setRevealed(false)}>
              {t("common.hide")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-gray-900">{value}</dd>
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
    <div className="rounded-lg border bg-white py-12 px-6 text-center">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mt-2 text-sm text-gray-600">{message}</p>
    </div>
  )
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value))
}

function formatLabel(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
}
