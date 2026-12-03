"use client"

import { HelpPopover } from "@/components/help/HelpPopover"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ExternalLink, Loader2 } from "lucide-react"
import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { Button } from "@/components/ui/button"
import { ChessBoard, type ChessBoardRef } from "@/components/puzzle-sprint/ChessBoard"
import { InteractiveAnalysis } from "@/components/puzzle-sprint/InteractiveAnalysis"
import { EvalGraph } from "@/components/game-review/single/EvalGraph"
import { GlyphPill, MoveList } from "@/components/game-review/single/MoveList"
import { PunishmentLineControls } from "@/components/arrow-duel/PunishmentLineControls"
import { playbackHighlight, usePunishmentPlayback } from "@/hooks/usePunishmentPlayback"
import { buildPunishmentPlayback } from "@/lib/chess/punishment-line"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getGameReview, getGameWithPgn, type V2GameListItem } from "@/lib/api/library"
import type { TranslationKey } from "@/lib/i18n"
import { en } from "@/lib/i18n/locales/en"
import { uciMoveToSan } from "@/lib/chess/san-helpers"
import {
  CLASSIFICATION_BADGE,
  clampPly,
  classificationGlyph,
  criticalPlies,
  formatEval,
  isError,
  nextKeyMoment,
  parseReviewDocument,
  positionsFromPgn,
  type GamePosition,
  type ReviewDocument,
  type ReviewPly,
} from "@/lib/game-review/review"
import { useUserContext } from "@/hooks/useUserContext"

type EngineLine = Parameters<NonNullable<Parameters<typeof InteractiveAnalysis>[0]["onAnalysisUpdate"]>>[0][number]

function readPlyFromUrl(): number | null {
  const raw = new URLSearchParams(window.location.search).get("ply")
  if (raw === null) return null
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) ? value : null
}

export default function GameReviewPage() {
  const { t } = useI18n()
  const params = useParams<{ gameID: string }>()
  const gameID = Array.isArray(params.gameID) ? params.gameID[0] : params.gameID
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [game, setGame] = useState<V2GameListItem | null>(null)
  const [review, setReview] = useState<ReviewDocument | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    if (!user?.id || !gameID) return
    let cancelled = false
    const load = async () => {
      try {
        setIsLoading(true)
        setError(null)
        setNotFound(false)
        const [detail, reviewResponse] = await Promise.all([
          getGameWithPgn(gameID),
          getGameReview(gameID).catch(() => null),
        ])
        if (cancelled) return
        setGame(detail.game)
        setReview(reviewResponse?.status === "analyzed" ? parseReviewDocument(reviewResponse.review) : null)
      } catch (loadError) {
        if (cancelled) return
        const status = (loadError as { status?: number }).status
        if (status === 404) {
          setNotFound(true)
        } else {
          setError(loadError instanceof Error ? loadError.message : t("gameDetail.loadErrorTitle"))
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [user?.id, gameID, t])

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D12]">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <div className="mb-4 flex items-center gap-3">
            <Link href="/games" aria-label={t("gameDetail.backToGames")} title={t("gameDetail.backToGames")}>
              <Button variant="outline" size="sm" className="h-9 w-9 p-0 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">{t("gameDetail.title")}</h1>
              {/* Which game this is, up front: opponent, result, speed. */}
              {game && (
                <p className="truncate text-sm text-slate-500 dark:text-[#AEAEB2]" data-testid="game-identity">
                  {[
                    game.opponent ? t("games.vs", { opponent: `${game.opponent.username}${game.opponent.rating ? ` (${game.opponent.rating})` : ""}` }) : null,
                    t(`games.result.${game.winner === game.user_color ? "win" : game.winner === "white" || game.winner === "black" ? "loss" : "draw"}` as TranslationKey),
                    game.time_class && ["bullet", "blitz", "rapid", "classical", "daily"].includes(game.time_class) ? t(`games.timeClass.${game.time_class}` as TranslationKey) : game.time_control,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <HelpPopover title={t("gameDetail.help.title")} testId="game-review-help">
              <p>{t("gameDetail.help.body")}</p>
            </HelpPopover>
          </div>

          {userError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{userError}</div>
          )}

          {isLoadingUser || (isLoading && !game) ? (
            <LoadingState label={t("gameDetail.loading")} />
          ) : !user?.id ? (
            <EmptyState title={t("gameDetail.signInTitle")} message={t("gameDetail.signInMessage")} />
          ) : error ? (
            <EmptyState title={t("gameDetail.loadErrorTitle")} message={error} />
          ) : notFound || !game ? (
            <EmptyState title={t("gameDetail.notFoundTitle")} message={t("gameDetail.notFoundMessage")} />
          ) : (
            <GameReview game={game} review={review} />
          )}
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}

const CARD = "rounded-2xl border border-slate-200 dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] p-4 shadow-sm"
const OUTLINE_BUTTON = "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"

function GameReview({ game, review }: { game: V2GameListItem; review: ReviewDocument | null }) {
  const { t, formatDate } = useI18n()
  const boardRef = useRef<ChessBoardRef>(null)
  const boardCardRef = useRef<HTMLDivElement>(null)
  const positions = useMemo<GamePosition[]>(() => (game.pgn ? positionsFromPgn(game.pgn) : null) ?? [], [game.pgn])
  const lastPly = Math.max(0, positions.length - 1)
  const reviewByPly = useMemo(() => new Map<number, ReviewPly>((review?.plies ?? []).map((p) => [p.ply, p])), [review])
  const keyMoments = review?.key_moment_plies ?? []
  // Next Key stops at key moments and at every error or great move, as on mobile.
  const critical = useMemo(() => criticalPlies(review?.key_moment_plies ?? [], review?.plies ?? []), [review])
  // Restore ?ply= on first render so the board never flashes the start position.
  const [ply, setPly] = useState(() => clampPly(readPlyFromUrl() ?? 0, lastPly))
  const [showAnalysis, setShowAnalysis] = useState(true)
  const [engineLines, setEngineLines] = useState<EngineLine[]>([])
  const [exploreFen, setExploreFen] = useState<string | null>(null)
  const [whyRequested, setWhyRequested] = useState(false)
  const [whyLine, setWhyLine] = useState<string[] | null>(null)

  const goTo = useCallback(
    (next: number) => {
      const target = clampPly(next, lastPly)
      setPly(target)
      setExploreFen(null)
      setEngineLines([])
      setWhyRequested(false)
      setWhyLine(null)
      const url = new URL(window.location.href)
      url.searchParams.set("ply", String(target))
      window.history.replaceState(window.history.state, "", url.toString())
    },
    [lastPly],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest('[role="listbox"], [role="menu"], [role="dialog"], [role="combobox"]'))
      ) {
        return
      }
      if (event.key === "ArrowLeft") goTo(ply - 1)
      else if (event.key === "ArrowRight") goTo(ply + 1)
      else if (event.key === "Home") goTo(0)
      else if (event.key === "End") goTo(lastPly)
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const next = nextKeyMoment(critical, ply, event.key === "ArrowDown" ? 1 : -1)
        if (next === null) return
        goTo(next)
      } else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [goTo, ply, lastPly, critical])

  // "Why?": the engine already analyzes the position after the move; its main line is the
  // refutation, played back like mobile's punishment line once it is deep enough.
  useEffect(() => {
    if (!whyRequested) return
    const line = engineLines[0]
    const take = () => {
      const moves = engineLines[0]?.uciMoves?.slice(0, 8) ?? []
      setWhyLine(moves.length > 0 ? moves : [])
      setWhyRequested(false)
    }
    if (line?.uciMoves?.length && line.depth >= 12) {
      take()
      return
    }
    const timer = setTimeout(take, 2500)
    return () => clearTimeout(timer)
  }, [whyRequested, engineLines])

  const position = positions[ply]
  const current = ply > 0 ? reviewByPly.get(ply) : undefined
  const before = ply > 0 ? positions[ply - 1] : undefined
  const bestSan = current?.best_move && before && current.best_move !== current.uci ? uciMoveToSan(before.fen, current.best_move) : null
  const showBest = Boolean(current && bestSan && isError(current.classification))
  const canAskWhy = Boolean(current && isError(current.classification)) && !exploreFen && !whyRequested && whyLine === null
  const nextCritical = nextKeyMoment(critical, ply, 1)
  const whyPlayback = useMemo(
    () => (whyLine && whyLine.length > 0 && before && current ? buildPunishmentPlayback(before.fen, current.uci, whyLine) : null),
    [whyLine, before, current],
  )
  const why = usePunishmentPlayback(boardRef, whyPlayback, whyPlayback !== null)
  const badge = current && !exploreFen && whyLine === null ? CLASSIFICATION_BADGE[current.classification] : undefined
  const closeWhy = () => {
    setWhyLine(null)
    if (position) boardRef.current?.setPosition(position.fen)
  }
  const userIsWhite = game.user_color === "white"
  const engineFen = exploreFen ?? position?.fen ?? ""

  const askWhy = () => {
    setShowAnalysis(true)
    setWhyRequested(true)
    boardCardRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
  }
  const backToGame = () => {
    if (position) boardRef.current?.setPosition(position.fen)
    setExploreFen(null)
    setEngineLines([])
  }

  const currentMoveCard = review && (
    <section className={`${CARD} min-h-[5.5rem]`} data-testid="current-move" aria-live="polite">
      {current ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-1.5 text-base text-slate-900 dark:text-[#F2F2F7]">
              {CLASSIFICATION_BADGE[current.classification] && (
                <GlyphPill glyph={CLASSIFICATION_BADGE[current.classification]!.glyph} color={CLASSIFICATION_BADGE[current.classification]!.color} className="ml-0 h-5 min-w-5 text-[11px]" />
              )}
              <span className="font-mono">{current.move_number}{current.color === "w" ? "." : "…"} {current.san}</span>
              <span className="text-slate-600 dark:text-[#AEAEB2]">· {translatedOr(t, `gameDetail.class.${current.classification}`, current.classification)}</span>
              <span className="font-mono text-sm tabular-nums text-slate-500 dark:text-[#AEAEB2]">({formatEval(current.eval)})</span>
            </div>
            <div className="flex items-center gap-2">
              {canAskWhy && (
                <Button size="sm" variant="outline" data-testid="why" onClick={askWhy} className={OUTLINE_BUTTON}>
                  {t("gameDetail.why")}
                </Button>
              )}
              {whyRequested && <Loader2 className="h-4 w-4 animate-spin text-slate-500" aria-label={t("gameDetail.why")} />}
              {nextCritical !== null && (
                <Button size="sm" variant="ghost" data-testid="next-key" onClick={() => goTo(nextCritical)} aria-label={t("gameDetail.nextKeyA11y")} className="text-blue-700 dark:text-[#4DA3FF]">
                  {t("gameDetail.nextKey")}
                </Button>
              )}
            </div>
          </div>
          {showBest && <p className="mt-2 text-sm text-slate-700 dark:text-[#D1D1D6]">{t("gameDetail.bestWas", { move: bestSan ?? "" })}</p>}
          {why && <PunishmentLineControls controller={why} onClose={closeWhy} className="mt-3" />}
          {whyLine !== null && whyLine.length === 0 && (
            <p className="mt-2 text-sm text-slate-600 dark:text-[#AEAEB2]">{t("arrowDuel.punishment.unavailable")}</p>
          )}
        </>
      ) : (
        <div className="flex items-center justify-between">
          <span className="font-mono text-base text-slate-400">{position && ply === 0 ? "—" : ""}</span>
          {nextCritical !== null && (
            <Button size="sm" variant="ghost" data-testid="next-key" onClick={() => goTo(nextCritical)} aria-label={t("gameDetail.nextKeyA11y")} className="text-blue-700 dark:text-[#4DA3FF]">
              {t("gameDetail.nextKey")}
            </Button>
          )}
        </div>
      )}
    </section>
  )

  if (positions.length === 0) {
    return <EmptyState title={t("gameDetail.loadErrorTitle")} message={t("gameDetail.pgnUnavailable")} />
  }

  return (
    <div className="max-w-[540px] mx-auto flex flex-col gap-4 lg:mx-0 lg:max-w-none lg:grid lg:grid-cols-[minmax(400px,min(620px,calc(100vh_-_230px)))_minmax(320px,1fr)] lg:gap-x-6 lg:items-start">
      <div className="space-y-3">
        <div ref={boardCardRef} data-testid="board-card" className="rounded-2xl border border-slate-200 dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] p-2 sm:p-2.5 shadow-sm">
          {position && (
            <ChessBoard
              ref={boardRef}
              key={position.fen}
              fen={position.fen}
              mode="analysis"
              orientation={userIsWhite ? "white" : "black"}
              analysisLines={showAnalysis && !why ? engineLines : []}
              showAnalysisArrows={showAnalysis && !why}
              lastMoveHighlight={why ? playbackHighlight(why) : null}
              squareBadges={badge && current ? [{ square: current.uci.slice(2, 4), label: badge.glyph, color: badge.color, title: translatedOr(t, `gameDetail.class.${current.classification}`, current.classification) }] : undefined}
              onPositionChange={(fen) => setExploreFen(fen === position.fen ? null : fen)}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <NavButton label={t("gameDetail.firstMove")} onClick={() => goTo(0)} disabled={ply === 0}><ChevronFirst className="h-4 w-4" /></NavButton>
            <NavButton label={t("gameDetail.previousMove")} onClick={() => goTo(ply - 1)} disabled={ply === 0}><ChevronLeft className="h-4 w-4" /></NavButton>
            <NavButton label={t("gameDetail.nextMove")} onClick={() => goTo(ply + 1)} disabled={ply >= lastPly}><ChevronRight className="h-4 w-4" /></NavButton>
            <NavButton label={t("gameDetail.lastMove")} onClick={() => goTo(lastPly)} disabled={ply >= lastPly}><ChevronLast className="h-4 w-4" /></NavButton>
          </div>
          <div className="flex items-center gap-2">
            {exploreFen && (
              <Button type="button" variant="outline" size="sm" onClick={backToGame} data-testid="back-to-game" className={OUTLINE_BUTTON}>
                {t("gameDetail.backToGamePosition")}
              </Button>
            )}
            <button
              type="button"
              aria-pressed={showAnalysis}
              onClick={() => setShowAnalysis((v) => !v)}
              data-testid="toggle-analysis"
              className={`rounded-full border px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                showAnalysis
                  ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-[#16467A] dark:bg-[#0B2A4D]/60 dark:text-[#4DA3FF]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#AEAEB2]"
              }`}
            >
              {t("gameDetail.analysis")}
            </button>
          </div>
        </div>

        {currentMoveCard && <div className="lg:hidden">{currentMoveCard}</div>}

        {review && review.plies.length > 0 && (
          <EvalGraph plies={review.plies} currentPly={ply} keyMomentPlies={keyMoments} onSelect={goTo} label={t("gameDetail.evaluation")} />
        )}

        {critical.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label={t("gameDetail.keyMoments")} role="group">
            <span className="mr-1 text-xs font-medium text-slate-500 dark:text-[#AEAEB2]">{t("gameDetail.keyMoments")}</span>
            {critical.map((moment) => {
              const item = reviewByPly.get(moment)
              if (!item) return null
              return (
                <button
                  key={moment}
                  type="button"
                  onClick={() => goTo(moment)}
                  aria-current={moment === ply ? "step" : undefined}
                  className={`rounded-md border px-2 py-1 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    moment === ply ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7]"
                  }`}
                >
                  {item.move_number}{item.color === "w" ? "." : "…"} {item.san}{classificationGlyph(item.classification)}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-4">
        {currentMoveCard && <div className="hidden lg:block">{currentMoveCard}</div>}

        <section className={CARD}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-semibold text-slate-900 dark:text-[#F2F2F7]">{game.platform} / {game.username}</div>
              <div className="text-xs text-slate-500 dark:text-[#AEAEB2]">
                {formatDate(game.game_time, { month: "short", day: "numeric", year: "numeric" })} · {game.time_control} · {game.rated ? t("gameDetail.rated") : t("gameDetail.casual")}
              </div>
            </div>
            {game.url && (
              <Link href={game.url} target="_blank" rel="noopener noreferrer" aria-label={t("gameDetail.openOriginal")} title={t("gameDetail.openOriginal")} className="shrink-0 text-blue-700 hover:text-blue-800 dark:text-[#4DA3FF]">
                <ExternalLink className="h-4 w-4" />
              </Link>
            )}
          </div>
          {review ? (
            <dl className="mt-3 grid grid-cols-2 gap-3" data-testid="accuracy">
              {(userIsWhite ? (["w", "b"] as const) : (["b", "w"] as const)).map((side) => (
                <div key={side} className="rounded-lg bg-slate-50 dark:bg-[#262628] p-2">
                  <dt className="text-xs text-slate-500 dark:text-[#AEAEB2]">{t("gameDetail.accuracy")} · {side === "w" ? t("common.white") : t("common.black")}</dt>
                  <dd className="text-xl font-semibold tabular-nums text-slate-900 dark:text-[#F2F2F7]">{(side === "w" ? review.white_accuracy : review.black_accuracy).toFixed(1)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-slate-600 dark:text-[#AEAEB2]" data-testid="not-analyzed">{t("gameDetail.notAnalyzed")}</p>
          )}
        </section>

        <section className={CARD}>
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">{t("gameDetail.moves")}</h2>
          <MoveList positions={positions} reviewByPly={reviewByPly} currentPly={ply} onSelect={goTo} label={t("gameDetail.moves")} classificationLabel={(c) => translatedOr(t, `gameDetail.class.${c}`, c)} />
        </section>

        {showAnalysis && engineFen && (
          <InteractiveAnalysis fen={engineFen} onMakeMove={(move) => boardRef.current?.makeMove(move)} onAnalysisUpdate={setEngineLines} />
        )}
      </div>
    </div>
  )
}

function translatedOr(t: ReturnType<typeof useI18n>["t"], key: string, fallback: string): string {
  return key in en ? t(key as TranslationKey) : fallback
}

function NavButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <Button type="button" variant="outline" size="sm" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={`h-9 w-9 p-0 ${OUTLINE_BUTTON}`}>
      {children}
    </Button>
  )
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-gray-600 dark:text-[#AEAEB2]">
      <Loader2 className="h-5 w-5 animate-spin mr-2" />
      {label}
    </div>
  )
}

function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="py-12 px-6 text-center">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#F2F2F7]">{title}</h2>
      <p className="mt-2 text-sm text-gray-600 dark:text-[#AEAEB2]">{message}</p>
    </div>
  )
}
