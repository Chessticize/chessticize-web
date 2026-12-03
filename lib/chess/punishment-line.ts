import { Chess, type Square } from "chess.js"

export interface PunishmentPlaybackStep {
  uci: string
  san: string
  /** The first step is the losing candidate; the rest are the punishing line. */
  kind: "blunder" | "reply"
  fenAfter: string
}

export interface PunishmentPlayback {
  startFen: string
  steps: PunishmentPlaybackStep[]
}

function playUci(chess: Chess, uci: string) {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(uci.trim())
  if (!match) return null
  try {
    return chess.move({
      from: match[1].toLowerCase() as Square,
      to: match[2].toLowerCase() as Square,
      ...(match[3] ? { promotion: match[3].toLowerCase() } : {}),
    })
  } catch {
    return null
  }
}

/**
 * Replays the losing candidate and the stored punishment line from the decision
 * position. Stops at the first illegal move; returns null when there is nothing
 * to show beyond the blunder itself.
 */
export function buildPunishmentPlayback(
  fen: string | undefined,
  blunderMove: string | undefined,
  punishmentLine: readonly string[] | undefined,
): PunishmentPlayback | null {
  if (!fen || !blunderMove || !punishmentLine || punishmentLine.length === 0) return null
  let chess: Chess
  try {
    chess = new Chess(fen)
  } catch {
    return null
  }
  const steps: PunishmentPlaybackStep[] = []
  for (const [index, uci] of [blunderMove, ...punishmentLine].entries()) {
    const move = playUci(chess, uci)
    if (!move) break
    steps.push({ uci, san: move.san, kind: index === 0 ? "blunder" : "reply", fenAfter: chess.fen() })
  }
  if (steps.length < 2) return null
  return { startFen: fen, steps }
}

/** FEN shown at a playback index: 0 is the decision position, n is after step n. */
export function playbackFenAt(playback: PunishmentPlayback, index: number): string {
  if (index <= 0) return playback.startFen
  return playback.steps[Math.min(index, playback.steps.length) - 1].fenAfter
}

/** The player choosing between the arrows sits at the bottom of the board. */
export function playbackOrientation(playback: PunishmentPlayback): "white" | "black" {
  return playback.startFen.split(" ")[1] === "b" ? "black" : "white"
}
