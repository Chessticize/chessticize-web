"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, Loader2 } from "lucide-react"
import { ChessBoard, type ChessBoardRef } from "@/components/puzzle-sprint/ChessBoard"
import { PunishmentLineControls } from "@/components/arrow-duel/PunishmentLineControls"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import { playbackHighlight, usePunishmentPlayback } from "@/hooks/usePunishmentPlayback"
import { buildPunishmentPlayback } from "@/lib/chess/punishment-line"
import { computeRefutationLine } from "@/lib/chess/refutation-line"
import { Chess } from "chess.js"

/** Applies a UCI or SAN move; returns the new FEN and the move in UCI. */
function applyMove(fen: string, move: string): { fen: string; uci: string } | null {
  try {
    const chess = new Chess(fen)
    const played = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
      ? chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), ...(move[4] ? { promotion: move[4] } : {}) })
      : chess.move(move)
    return { fen: chess.fen(), uci: `${played.from}${played.to}${played.promotion ?? ""}` }
  } catch {
    return null
  }
}

/**
 * After a wrong sprint Arrow Duel answer (when enabled in Settings): the browser's Stockfish finds
 * how the chosen move is punished and plays it back. The sprint clock is paused meanwhile.
 */
export function SprintPunishment({ fen, blunderMove, onContinue }: { fen: string; blunderMove: string; onContinue: () => void }) {
  const { t } = useI18n()
  const boardRef = useRef<ChessBoardRef>(null)
  const [line, setLine] = useState<string[] | null>(null)
  const blunder = useMemo(() => applyMove(fen, blunderMove), [fen, blunderMove])

  useEffect(() => {
    let cancelled = false
    setLine(null)
    if (!blunder) {
      setLine([])
      return
    }
    computeRefutationLine(blunder.fen)
      .then((pv) => !cancelled && setLine(pv))
      .catch(() => !cancelled && setLine([]))
    return () => {
      cancelled = true
    }
  }, [blunder])

  const playback = useMemo(
    () => (line?.length && blunder ? buildPunishmentPlayback(fen, blunder.uci, line) : null),
    [fen, blunder, line],
  )
  const controller = usePunishmentPlayback(boardRef, playback, playback !== null)

  return (
    <div className="flex h-full w-full max-w-[700px] flex-col items-center gap-2 sm:gap-3" data-testid="sprint-punishment">
      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        <ChessBoard
          ref={boardRef}
          key={`${fen}-${blunderMove}-punishment`}
          fen={fen}
          mode="analysis"
          // The board fixes its orientation on mount, before the line arrives: the player who chose sits at the bottom.
          orientation={fen.split(" ")[1] === "b" ? "black" : "white"}
          lastMoveHighlight={playbackHighlight(controller)}
          fitContainer="both"
          disabled
        />
      </div>
      <div className="w-full max-w-[520px] flex-shrink-0 space-y-2">
        {line === null ? (
          <div className="flex items-center justify-center gap-2 py-2 text-sm text-slate-600 dark:text-[#AEAEB2]" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("arrowDuel.punishment.loading")}
          </div>
        ) : controller ? (
          <PunishmentLineControls controller={controller} />
        ) : (
          <p className="py-2 text-center text-sm text-slate-600 dark:text-[#AEAEB2]" role="status">
            {t("arrowDuel.punishment.unavailable")}
          </p>
        )}
        <Button type="button" className="w-full" onClick={onContinue} data-testid="sprint-punishment-continue">
          {t("sprint.continueSprint")}
          <ArrowRight className="ml-1.5 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
