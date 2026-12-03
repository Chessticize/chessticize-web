import { describe, expect, it } from "vitest"

import {
  arrowDuelDecisionFen,
  fullmoveNumber,
  matchOpeningPuzzle,
  positionKey,
  primaryReviewMode,
} from "@/lib/puzzles/decision-position"

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 — Black to move (the user's decision: g6 holds, Nf6?? loses).
const DECISION = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3"
// One ply earlier: White to move, 3.Bc4 is the opponent's setup move.
const BEFORE = "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3"

function puzzle(id: string, fen: string, moves: string[], gameTime = "2026-11-01T00:00:00Z") {
  return { id, fen, moves, game: { game_time: gameTime } as never }
}

describe("positionKey", () => {
  it("ignores en passant and move counters", () => {
    expect(positionKey("8/8/8/8/4P3/8/8/4K2k b - e3 0 1")).toBe(positionKey("8/8/8/8/4P3/8/8/4K2k b - - 5 9"))
    expect(positionKey(DECISION)).not.toBe(positionKey(BEFORE))
  })

  it("reads the fullmove number", () => {
    expect(fullmoveNumber(DECISION)).toBe(3)
    expect(fullmoveNumber("bad")).toBe(1)
  })
})

describe("matchOpeningPuzzle", () => {
  it("matches a puzzle starting at the position or reaching it after the setup move", () => {
    const startsHere = puzzle("a", DECISION, ["g8f6", "h5f7"])
    const afterSetup = puzzle("b", BEFORE, ["f1c4", "g7g6"])
    const elsewhere = puzzle("c", BEFORE, ["f1e2", "g8f6"])
    expect(matchOpeningPuzzle([elsewhere, afterSetup], { fen: DECISION })?.id).toBe("b")
    expect(matchOpeningPuzzle([elsewhere, startsHere], { fen: DECISION })?.id).toBe("a")
    expect(matchOpeningPuzzle([elsewhere], { fen: DECISION })).toBeNull()
  })

  it("prefers the puzzle where the user played the finding's move, then the most recent game", () => {
    const older = puzzle("old", BEFORE, ["f1c4", "g7g6"], "2026-01-01T00:00:00Z")
    const newer = puzzle("new", BEFORE, ["f1c4", "g7g6"], "2026-06-01T00:00:00Z")
    const played = puzzle("played", DECISION, ["g8f6", "h5f7"], "2025-01-01T00:00:00Z")
    expect(matchOpeningPuzzle([older, newer], { fen: DECISION })?.id).toBe("new")
    expect(matchOpeningPuzzle([older, newer, played], { fen: DECISION, playedUci: "g8f6" })?.id).toBe("played")
    expect(matchOpeningPuzzle([older, newer, played], { fen: DECISION, playedUci: "d7d6" })?.id).toBe("new")
  })
})

describe("arrowDuelDecisionFen", () => {
  const duel = { blunder_move: "g8f6", best_move: "g7g6" }

  it("uses the puzzle FEN when both candidates are legal there", () => {
    expect(arrowDuelDecisionFen({ fen: DECISION, moves: ["g8f6"], arrow_duel: duel })).toBe(DECISION)
    expect(primaryReviewMode({ fen: DECISION, moves: ["g8f6"], arrow_duel: duel })).toBe("arrow_duel")
  })

  it("advances past the opponent's move for opponent_blunder_missed puzzles", () => {
    expect(positionKey(arrowDuelDecisionFen({ fen: BEFORE, moves: ["f1c4", "g7g6"], arrow_duel: duel })!)).toBe(positionKey(DECISION))
  })

  it("returns null without a usable duel", () => {
    expect(arrowDuelDecisionFen({ fen: DECISION, moves: [] })).toBeNull()
    expect(arrowDuelDecisionFen({ fen: DECISION, moves: [], arrow_duel: { blunder_move: "a1a8", best_move: "g7g6" } })).toBeNull()
    expect(primaryReviewMode({ fen: DECISION, moves: [] })).toBe("regular")
  })
})
