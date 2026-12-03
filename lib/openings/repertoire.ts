/**
 * Opening Repertoire snapshot (schema 1) written by the worker with the shared
 * @chessticize/core classifier, and helpers for exploring it on the web.
 */

export type RepertoireColor = "white" | "black"

export type EngineScore =
  | { kind: "cp"; whiteCentipawns: number; sideToMoveCentipawns: number }
  | { kind: "mate"; whiteMate: number; sideToMoveMate: number }

export interface RepertoireEdge {
  san: string
  uci: string
  toFenKey: string
  count: number
  recentCount: number
  wins: number
  draws: number
  losses: number
  scorePct: number
  sampleGameIds: string[]
}

export interface RepertoireNode {
  fullFen: string
  turn: "w" | "b"
  isUserTurn: boolean
  visits: number
  recentVisits: number
  wins: number
  draws: number
  losses: number
  scorePct: number
  minPly: number
  canonicalLine: string
  topOpeningName?: string
  moves: RepertoireEdge[]
}

export interface RepertoireTree {
  color: "w" | "b"
  startFenKey: string
  totalGames: number
  recentGames: number
  baselineScorePct: number
  minVisits: number
  nodes: Record<string, RepertoireNode>
}

export type RepertoireQuadrant = "active_leak" | "working_trap" | "practical_blind_spot" | "core_strength" | "resolved_habit"

export interface RepertoireFinding {
  id: string
  quadrant: RepertoireQuadrant
  blindSpotKind?: "tactical" | "positional"
  fenKey: string
  fullFen: string
  canonicalLine: string
  ply: number
  openingName?: string
  playedSan?: string
  playedUci?: string
  bestSan?: string
  bestUci?: string
  bestPvSan?: string
  refutationSan?: string
  refutationPvSan?: string
  visits: number
  moveCount: number
  edgeWins: number
  edgeDraws: number
  edgeLosses: number
  actualScorePct: number
  baselineScorePct: number
  scoreDeficitPct: number
  observedPunishRate?: number
  effectivePunishProb?: number
  sampleGameIds: string[]
}

export interface RepertoireMainLine {
  fenKey: string
  canonicalLine: string
  openingName?: string
  visits: number
  sharePct: number
  scorePct: number
  isAbandoned: boolean
}

export interface RepertoireDrift {
  fenKey: string
  canonicalLine: string
  previousTopMoveSan: string
  currentTopMoveSan: string
}

export interface ColorRepertoire {
  totalGames: number
  recentGames: number
  baselineScorePct: number
  mainLines: RepertoireMainLine[]
  drift: RepertoireDrift[]
  activeLeaks: RepertoireFinding[]
  practicalBlindSpots: RepertoireFinding[]
  workingTraps: RepertoireFinding[]
  coreStrengths: RepertoireFinding[]
  resolvedHabits: RepertoireFinding[]
  /** IDs into practicalBlindSpots. */
  tacticalBlindSpots: string[]
  positionalBlindSpots: string[]
}

export interface RepertoireSnapshot {
  schema: 1
  coreVersion: string
  totalGames: number
  white: ColorRepertoire
  black: ColorRepertoire
  trees: { white: RepertoireTree; black: RepertoireTree }
  evals: Record<string, { move: string; score: EngineScore; pv?: string[] }>
  computedAt: string
}

export const MIN_REPERTOIRE_GAMES = 5

export function parseRepertoireSnapshot(raw: unknown): RepertoireSnapshot | null {
  if (!raw || typeof raw !== "object") return null
  const doc = raw as Partial<RepertoireSnapshot>
  if (doc.schema !== 1 || !doc.trees?.white || !doc.trees?.black || !doc.white || !doc.black) return null
  return { ...doc, evals: doc.evals ?? {} } as RepertoireSnapshot
}

/** "1. e4 e5 2. Nf3" -> ["e4", "e5", "Nf3"]; "(start)" -> []. */
export function parseCanonicalLine(line: string): string[] {
  if (!line || line === "(start)") return []
  return line
    .split(/\s+/)
    .filter((token) => token !== "" && !/^\d+\.+$/.test(token))
}

/** ["e4", "e5", "Nf3"] -> "1. e4 e5 2. Nf3". */
export function formatMoveLine(sans: readonly string[]): string {
  return sans.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(" ")
}

export interface LineStep {
  fenKey: string
  node: RepertoireNode
  /** The move that led here (undefined at the start). */
  edge?: RepertoireEdge
}

/** Follows `sans` from the start position; stops at the first move the tree doesn't have. */
export function walkLine(tree: RepertoireTree, sans: readonly string[]): LineStep[] {
  const start = tree.nodes[tree.startFenKey]
  if (!start) return []
  const steps: LineStep[] = [{ fenKey: tree.startFenKey, node: start }]
  for (const san of sans) {
    const current = steps[steps.length - 1]!
    const edge = current.node.moves.find((move) => move.san === san)
    const next = edge ? tree.nodes[edge.toFenKey] : undefined
    if (!edge || !next) break
    steps.push({ fenKey: edge.toFenKey, node: next, edge })
  }
  return steps
}

/** Engine eval from the user's side: "+0.4", "−1.2", "#3", "#−2". */
export function formatUserEval(score: EngineScore | undefined, color: RepertoireColor): string | null {
  if (!score) return null
  const sign = color === "white" ? 1 : -1
  if (score.kind === "mate") {
    const mate = score.whiteMate * sign
    return mate >= 0 ? `#${mate}` : `#−${Math.abs(mate)}`
  }
  const pawns = (score.whiteCentipawns * sign) / 100
  if (Math.abs(pawns) < 0.05) return "0.0"
  return `${pawns > 0 ? "+" : "−"}${Math.abs(pawns).toFixed(1)}`
}

export type FindingSection = "activeLeaks" | "tacticalBlindSpots" | "positionalBlindSpots" | "workingTraps" | "coreStrengths" | "resolvedHabits"

export const FINDING_SECTIONS: readonly FindingSection[] = [
  "activeLeaks",
  "tacticalBlindSpots",
  "positionalBlindSpots",
  "workingTraps",
  "coreStrengths",
  "resolvedHabits",
]

export function findingsForSection(repertoire: ColorRepertoire, section: FindingSection): RepertoireFinding[] {
  switch (section) {
    case "tacticalBlindSpots":
    case "positionalBlindSpots": {
      const ids = new Set(repertoire[section])
      return repertoire.practicalBlindSpots.filter((finding) => ids.has(finding.id))
    }
    default:
      return repertoire[section] ?? []
  }
}

export function sharePct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0
}
