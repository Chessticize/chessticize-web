import { Chess } from "chess.js"
import type { ReviewMode, V2PuzzleListItem } from "@/lib/api/library"

/**
 * Position identity used to match puzzles to opening positions: placement, side to move and
 * castling rights. The en-passant field is ignored because FEN writers disagree on when to set it.
 */
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 3).join(" ")
}

export function fullmoveNumber(fen: string): number {
  const parsed = Number.parseInt(fen.trim().split(/\s+/)[5] ?? "", 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

export function fenAfterUci(fen: string, uci: string | undefined): string | null {
  if (!uci || uci.length < 4) return null
  try {
    const chess = new Chess(fen)
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
    return chess.fen()
  } catch {
    return null
  }
}

function isLegal(fen: string, uci: string): boolean {
  return fenAfterUci(fen, uci) !== null
}

/**
 * Where the Arrow Duel choice is made. Most puzzles start there; for opponent_blunder_missed the
 * stored FEN is before the opponent's blunder (moves[0]) and the choice comes after it.
 */
export function arrowDuelDecisionFen(puzzle: Pick<V2PuzzleListItem, "fen" | "moves" | "arrow_duel">): string | null {
  const duel = puzzle.arrow_duel
  if (!duel?.best_move || !duel.blunder_move || duel.best_move === duel.blunder_move) return null
  const legalAt = (fen: string) => isLegal(fen, duel.best_move) && isLegal(fen, duel.blunder_move)
  if (legalAt(puzzle.fen)) return puzzle.fen
  const after = fenAfterUci(puzzle.fen, puzzle.moves?.[0])
  return after && legalAt(after) ? after : null
}

/** The review mode a puzzle's primary drill trains: Arrow Duel when it has one, otherwise the line. */
export function primaryReviewMode(puzzle: Pick<V2PuzzleListItem, "fen" | "moves" | "arrow_duel">): ReviewMode {
  return arrowDuelDecisionFen(puzzle) ? "arrow_duel" : "regular"
}

export interface OpeningPositionTarget {
  /** FEN of the position where the user is to move. */
  fen: string
  /** The move the user usually plays there, if known. */
  playedUci?: string
}

type Rank = readonly [number, string, string]

/**
 * Picks the game puzzle for an opening position, mirroring mobile's
 * `findGamePuzzleForOpeningNode`: the puzzle's decision position (its FEN, or the position after
 * the opponent's setup move) must be the target. Prefers the puzzle where the user played the
 * finding's move from that position, then the most recent game. `moves` must be included.
 */
export function matchOpeningPuzzle<T extends Pick<V2PuzzleListItem, "id" | "fen" | "moves" | "game">>(
  puzzles: readonly T[],
  target: OpeningPositionTarget,
): T | null {
  const key = positionKey(target.fen)
  const played = target.playedUci?.trim().toLowerCase()
  let best: T | null = null
  let bestRank: Rank | null = null
  for (const puzzle of puzzles) {
    const startsHere = positionKey(puzzle.fen) === key
    const after = startsHere ? null : fenAfterUci(puzzle.fen, puzzle.moves?.[0])
    if (!startsHere && (!after || positionKey(after) !== key)) continue
    const matchesPlayed = startsHere && played !== undefined && puzzle.moves?.[0]?.toLowerCase() === played ? 1 : 0
    const rank: Rank = [matchesPlayed, puzzle.game?.game_time ?? "", puzzle.id]
    if (
      !bestRank ||
      (rank[0] !== bestRank[0] ? rank[0] > bestRank[0] : rank[1] !== bestRank[1] ? rank[1] > bestRank[1] : rank[2] < bestRank[2])
    ) {
      best = puzzle
      bestRank = rank
    }
  }
  return best
}
