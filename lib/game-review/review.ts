import { Chess } from "chess.js"

/** Classification labels produced by the shared core (mobile) game review. */
export type MoveClassification =
  | "book"
  | "best"
  | "great"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder"
  | "missed_win"

/** One ply of the review document written by the worker (schema 1). */
export interface ReviewPly {
  ply: number
  move_number: number
  color: "w" | "b"
  san: string
  uci: string
  eval: { cp: number } | { mate: number }
  white_win: number
  loss: number
  classification: MoveClassification | string
  best_move?: string
  clock?: number
  key_moment?: true
}

export interface ReviewDocument {
  schema: number
  extractor_version: string
  white_accuracy: number
  black_accuracy: number
  key_moment_plies: number[]
  summary: Record<"w" | "b", { accuracy: number; classifications: Record<string, number> }>
  plies: ReviewPly[]
}

/** A position in the game: index 0 is the start, index n is after ply n. */
export interface GamePosition {
  ply: number
  fen: string
  san?: string
  uci?: string
  color?: "w" | "b"
}

export function parseReviewDocument(raw: unknown): ReviewDocument | null {
  if (!raw || typeof raw !== "object") return null
  const doc = raw as Partial<ReviewDocument>
  if (doc.schema !== 1 || !Array.isArray(doc.plies)) return null
  return {
    schema: 1,
    extractor_version: doc.extractor_version ?? "",
    white_accuracy: doc.white_accuracy ?? 0,
    black_accuracy: doc.black_accuracy ?? 0,
    key_moment_plies: Array.isArray(doc.key_moment_plies) ? doc.key_moment_plies : [],
    summary: doc.summary ?? { w: { accuracy: 0, classifications: {} }, b: { accuracy: 0, classifications: {} } },
    plies: doc.plies,
  }
}

/** Replays a PGN into positions; returns null when it cannot be parsed. */
export function positionsFromPgn(pgn: string): GamePosition[] | null {
  const game = new Chess()
  try {
    game.loadPgn(pgn)
  } catch {
    return null
  }
  const history = game.history({ verbose: true })
  const replay = new Chess()
  const header = game.header()
  if (header.SetUp === "1" && header.FEN) {
    replay.load(header.FEN)
  }
  const positions: GamePosition[] = [{ ply: 0, fen: replay.fen() }]
  history.forEach((move, index) => {
    replay.move(move.san)
    positions.push({
      ply: index + 1,
      fen: replay.fen(),
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ""}`,
      color: move.color,
    })
  })
  return positions
}

/** Mobile's classification badges (glyph and fill); good and book moves get no glyph in lists. */
export const CLASSIFICATION_BADGE: Record<string, { glyph: string; color: string }> = {
  best: { glyph: "★", color: "#1B6F31" },
  great: { glyph: "!", color: "#0066D6" },
  good: { glyph: "✓", color: "#1A6B2E" },
  // Darker than mobile's #8E8E93 so the white glyph stays readable at small sizes.
  book: { glyph: "B", color: "#6E6E73" },
  inaccuracy: { glyph: "?!", color: "#A35A00" },
  mistake: { glyph: "?", color: "#A04000" },
  blunder: { glyph: "??", color: "#C8102E" },
  missed_win: { glyph: "✕", color: "#A80D26" },
}

/** Glyph shown next to a move in lists and chips (none for good and book moves). */
export function classificationGlyph(classification: string): string {
  if (classification === "good" || classification === "book") return ""
  return CLASSIFICATION_BADGE[classification]?.glyph ?? ""
}

/** Moments worth stopping at, as on mobile: errors and great moves. */
export function isCriticalClassification(classification: string): boolean {
  return classification === "blunder" || classification === "mistake" || classification === "missed_win" || classification === "great"
}

/** Key moments plus every critical move, sorted. */
export function criticalPlies(keyMoments: readonly number[], plies: readonly ReviewPly[]): number[] {
  const set = new Set(keyMoments)
  for (const ply of plies) if (isCriticalClassification(ply.classification)) set.add(ply.ply)
  return [...set].sort((a, b) => a - b)
}

export function isError(classification: string): boolean {
  return classification === "mistake" || classification === "blunder" || classification === "missed_win" || classification === "inaccuracy"
}

/** Eval from White's point of view: "+1.4", "−0.3", "#3", "#−2". */
export function formatEval(value: ReviewPly["eval"]): string {
  if ("mate" in value) {
    return value.mate >= 0 ? `#${value.mate}` : `#−${Math.abs(value.mate)}`
  }
  const pawns = value.cp / 100
  if (Math.abs(pawns) < 0.05) return "0.0"
  return `${pawns > 0 ? "+" : "−"}${Math.abs(pawns).toFixed(1)}`
}

export function nextKeyMoment(keyMoments: readonly number[], ply: number, direction: 1 | -1): number | null {
  const sorted = [...keyMoments].sort((a, b) => a - b)
  if (direction > 0) return sorted.find((p) => p > ply) ?? null
  return [...sorted].reverse().find((p) => p < ply) ?? null
}

export function clampPly(ply: number, lastPly: number): number {
  if (!Number.isFinite(ply)) return 0
  return Math.max(0, Math.min(lastPly, Math.trunc(ply)))
}
