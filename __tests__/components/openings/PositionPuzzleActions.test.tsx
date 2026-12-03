import React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { vi } from "vitest"
import { PositionPuzzleActions } from "@/components/openings/PositionPuzzleActions"
import { enrollReviewQueueItem, getPuzzle, getPuzzles, type V2PuzzleListItem } from "@/lib/api/library"
import type { RepertoireFinding } from "@/lib/openings/repertoire"

vi.mock("@/lib/api/library", () => ({
  getPuzzle: vi.fn(),
  getPuzzles: vi.fn(),
  enrollReviewQueueItem: vi.fn(),
}))

const mockGetPuzzle = vi.mocked(getPuzzle)
const mockGetPuzzles = vi.mocked(getPuzzles)
const mockEnroll = vi.mocked(enrollReviewQueueItem)

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 — Black (the user) to move; they keep playing 3...Nf6??.
const DECISION = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3"
const BEFORE = "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3"

let findingSeq = 0
function finding(overrides: Partial<RepertoireFinding> = {}): RepertoireFinding {
  findingSeq += 1
  return {
    id: `finding-${findingSeq}`,
    quadrant: "active_leak",
    fenKey: DECISION.split(" ").slice(0, 4).join(" "),
    fullFen: DECISION,
    canonicalLine: "1. e4 e5 2. Qh5 Nc6 3. Bc4",
    ply: 5,
    playedSan: "Nf6",
    playedUci: "g8f6",
    bestSan: "g6",
    bestUci: "g7g6",
    visits: 4,
    moveCount: 3,
    edgeWins: 0,
    edgeDraws: 0,
    edgeLosses: 3,
    actualScorePct: 0,
    baselineScorePct: 50,
    scoreDeficitPct: 50,
    sampleGameIds: [],
    ...overrides,
  }
}

function puzzle(id: string, fen: string, moves: string[], extra: Partial<V2PuzzleListItem> = {}): V2PuzzleListItem {
  return {
    id,
    puzzle_source: "user_game",
    game_id: `game-${id}`,
    game_move: 3,
    fen,
    moves,
    theme: "own_mistake_punished",
    user_color: "black",
    puzzle_color: "white",
    zugzwang: false,
    tags: [],
    game: { id: `game-${id}`, platform: "lichess.org", username: "bob", game_time: "2026-06-01T00:00:00Z", time_control: "5+0", rated: true, result: "mate" },
    created_at: "2026-06-01T00:00:00Z",
    updated_at: "2026-06-01T00:00:00Z",
    ...extra,
  }
}

describe("PositionPuzzleActions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("finds the game puzzle for the position and offers its Arrow Duel and Review", async () => {
    const own = puzzle("own", DECISION, ["g8f6", "h5f7"])
    const other = puzzle("other", BEFORE, ["f1e2", "g8f6"])
    mockGetPuzzles.mockResolvedValue({ puzzles: [other, own], total_count: 2, offset: 0, limit: 100 })
    mockGetPuzzle.mockResolvedValue({ puzzle: { ...own, arrow_duel: { blunder_move: "g8f6", best_move: "g7g6" } } })
    mockEnroll.mockResolvedValue({ review_item_id: "r1", mode: "arrow_duel", status: "added", next_due_at: "2026-06-01T00:00:00Z" })

    render(<PositionPuzzleActions color="black" finding={finding()} />)

    const drill = await screen.findByTestId("openings-drill-arrow_duel")
    expect(drill).toHaveAttribute("href", "/puzzles/own?practice=arrow_duel")
    expect(mockGetPuzzles).toHaveBeenCalledWith(expect.objectContaining({ user_color: "black", game_move_min: 1, game_move_max: 4, include_solution: true }))
    expect(mockGetPuzzle).toHaveBeenCalledWith("own", { includeSolution: true })

    await userEvent.click(screen.getByTestId("add-to-review"))
    expect(mockEnroll).toHaveBeenCalledWith("own", "arrow_duel")
    await waitFor(() => expect(screen.getByTestId("add-to-review")).toHaveTextContent("In Review"))
  })

  it("falls back to the Line Drill and shows nothing without a matching puzzle", async () => {
    const line = puzzle("line", BEFORE, ["f1c4", "g7g6"], { theme: "opponent_mistake_caught", review_modes: ["regular"] })
    mockGetPuzzles.mockResolvedValue({ puzzles: [line], total_count: 1, offset: 0, limit: 100 })
    mockGetPuzzle.mockResolvedValue({ puzzle: line })

    const { unmount } = render(<PositionPuzzleActions color="black" finding={finding()} />)
    expect(await screen.findByTestId("openings-drill-line")).toHaveAttribute("href", "/puzzles/line?practice=line")
    expect(screen.getByTestId("add-to-review")).toHaveTextContent("In Review")
    unmount()

    mockGetPuzzles.mockResolvedValue({ puzzles: [], total_count: 0, offset: 0, limit: 100 })
    render(<PositionPuzzleActions color="black" finding={finding()} />)
    await waitFor(() => expect(mockGetPuzzles).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId("openings-position-puzzle")).not.toBeInTheDocument()
    expect(mockGetPuzzle).toHaveBeenCalledTimes(1)
  })

  it("pages through candidates", async () => {
    const filler = Array.from({ length: 100 }, (_, i) => puzzle(`f${i}`, BEFORE, ["f1e2", "g8f6"]))
    const own = puzzle("own", DECISION, ["g8f6", "h5f7"])
    mockGetPuzzles
      .mockResolvedValueOnce({ puzzles: filler, total_count: 101, offset: 0, limit: 100 })
      .mockResolvedValueOnce({ puzzles: [own], total_count: 101, offset: 100, limit: 100 })
    mockGetPuzzle.mockResolvedValue({ puzzle: own })

    render(<PositionPuzzleActions color="black" finding={finding()} />)

    expect(await screen.findByTestId("openings-drill-line")).toHaveAttribute("href", "/puzzles/own?practice=line")
    expect(mockGetPuzzles).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 100 }))
  })
})
