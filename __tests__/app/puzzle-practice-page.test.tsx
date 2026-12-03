import React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import PuzzlePracticePage from "@/app/puzzles/practice/page"
import { getPuzzle, getPuzzles, type V2PuzzleListItem } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { vi } from "vitest"

vi.mock("@/components/navigation", () => ({ default: () => <nav data-testid="navigation" /> }))
vi.mock("@/components/footer", () => ({ default: () => <footer data-testid="footer" /> }))
vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/library", () => ({ getPuzzles: vi.fn(), getPuzzle: vi.fn(), enrollReviewQueueItem: vi.fn() }))
vi.mock("@/components/puzzle-sprint/ChessBoard", () => ({
  ChessBoard: ({ fen, mode, onPuzzleComplete, onMoveChosen }: { fen: string; mode: string; onPuzzleComplete?: (ok: boolean) => void; onMoveChosen?: (m: string, ok: boolean) => void }) => (
    <button type="button" data-testid="board" data-fen={fen} data-mode={mode} onClick={() => (mode === "arrowduel" ? onMoveChosen?.("x", true) : onPuzzleComplete?.(true))} />
  ),
}))

const mockGetPuzzles = vi.mocked(getPuzzles)
const mockGetPuzzle = vi.mocked(getPuzzle)

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? — White's Arrow Duel comes after Black's blunder.
const FEN = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3"
function puzzle(id: string, duel: boolean): V2PuzzleListItem {
  return {
    id,
    puzzle_source: "user_game",
    game_id: `game-${id}`,
    game_move: 3,
    fen: FEN,
    moves: ["g8f6", "h5f7"],
    theme: "opponent_blunder_missed",
    user_color: "white",
    puzzle_color: "white",
    zugzwang: false,
    tags: [],
    ...(duel ? { arrow_duel: { blunder_move: "d2d3", best_move: "h5f7" } } : {}),
    game: { id: `game-${id}`, platform: "lichess.org", username: "me", game_time: "2026-11-30T12:00:00Z", time_control: "5+0", rated: true, result: "mate", opponent: { username: "carol" } },
    created_at: "2026-11-30T12:00:00Z",
    updated_at: "2026-11-30T12:00:00Z",
  }
}

describe("PuzzlePracticePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseUserContextValue()
    mockGetPuzzles.mockResolvedValue({ puzzles: [puzzle("p1", true), puzzle("p2", false)], total_count: 2, offset: 0, limit: 50 })
    mockGetPuzzle.mockImplementation(async (id) => ({ puzzle: puzzle(id, id === "p1") }))
  })

  it("steps through the filtered list with Arrow Duel first when the puzzle has one", async () => {
    window.history.replaceState({}, "", "/puzzles/practice?time_class=blitz")
    render(<PuzzlePracticePage />)

    expect(await screen.findByTestId("practice-session")).toBeInTheDocument()
    expect(mockGetPuzzles).toHaveBeenCalledWith(expect.objectContaining({ time_class: "blitz", offset: 0, limit: 50 }))
    expect(screen.getByTestId("practice-progress")).toHaveTextContent("1 / 2")
    expect(screen.getByTestId("board")).toHaveAttribute("data-mode", "arrowduel")
    expect(screen.getByTestId("practice-provenance")).toHaveTextContent("vs carol · Move 3 · View Game ›")
    expect(screen.getByTestId("practice-provenance")).toHaveAttribute("href", "/games/game-p1?ply=5")

    // Answer, then move on.
    await userEvent.click(screen.getByTestId("board"))
    await userEvent.click(screen.getByTestId("practice-next"))
    await waitFor(() => expect(screen.getByTestId("practice-progress")).toHaveTextContent("2 / 2"))
    expect(window.location.search).toBe("?time_class=blitz&start=1")
    await waitFor(() => expect(screen.getByTestId("board")).toHaveAttribute("data-mode", "puzzle"))
    expect(screen.queryByTestId("practice-next")).not.toBeInTheDocument()

    // The last answer ends the set with a way back to the filtered list.
    await userEvent.click(screen.getByTestId("board"))
    expect(screen.getByTestId("practice-finished")).toHaveTextContent("That's the last puzzle in this set.")
    expect(screen.getByRole("link", { name: "Back to puzzles" })).toHaveAttribute("href", "/puzzles?time_class=blitz")
  })

  it("starts at the requested index and moves with the arrow keys", async () => {
    window.history.replaceState({}, "", "/puzzles/practice?start=1")
    render(<PuzzlePracticePage />)
    await waitFor(() => expect(screen.getByTestId("practice-progress")).toHaveTextContent("2 / 2"))
    await userEvent.keyboard("{ArrowLeft}")
    await waitFor(() => expect(screen.getByTestId("practice-progress")).toHaveTextContent("1 / 2"))
  })
})

function mockUseUserContextValue() {
  vi.mocked(useUserContext).mockReturnValue({
    user: { id: "user-1", email: "u@example.com", registered_at: "", updated_at: "", last_sign_in_at: "", elos: [], chess_profiles: [] },
    isLoading: false,
    error: null,
    refreshUser: vi.fn(),
    updateChessProfiles: vi.fn(),
  } as never)
}
