import React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import PuzzleDetailPage from "@/app/puzzles/[puzzleID]/page"
import { enrollReviewQueueItem, getPuzzle, type V2PuzzleListItem } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { useParams } from "next/navigation"
import { vi } from "vitest"

vi.mock("@/components/navigation", () => ({
  default: () => <nav data-testid="navigation" />,
}))

vi.mock("@/components/footer", () => ({
  default: () => <footer data-testid="footer" />,
}))

vi.mock("@/hooks/useUserContext", () => ({
  useUserContext: vi.fn(),
}))

vi.mock("@/lib/api/library", () => ({
  getPuzzle: vi.fn(),
  enrollReviewQueueItem: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useParams: vi.fn(),
}))

// The board is covered by its own tests; here it only needs the imperative API.
vi.mock("@/components/puzzle-sprint/ChessBoard", () => ({
  ChessBoard: React.forwardRef(({ fen, mode }: { fen: string; mode?: string }, ref) => {
    React.useImperativeHandle(ref, () => ({ makeMove: () => undefined, setPosition: () => undefined }))
    return <div data-testid="board" data-fen={fen} data-mode={mode} />
  }),
}))

const mockGetPuzzle = vi.mocked(getPuzzle)
const mockEnroll = vi.mocked(enrollReviewQueueItem)

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? — White's Arrow Duel (Qxf7# vs d3) comes after Black's blunder.
const duelPuzzle = (overrides: Partial<V2PuzzleListItem> = {}): V2PuzzleListItem => ({
  id: "puzzle-1",
  puzzle_source: "user_game",
  game_id: "game-1",
  game_move: 3,
  game_phase: "opening",
  fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3",
  moves: ["g8f6", "h5f7"],
  theme: "opponent_blunder_missed",
  theme_group: "missed_attack",
  user_color: "white",
  puzzle_color: "white",
  zugzwang: false,
  tags: [],
  puzzle_kind: "arrow_duel",
  arrow_duel: { blunder_move: "d2d3", best_move: "h5f7", punishment_line: ["f6h5"] },
  game: {
    id: "game-1",
    platform: "lichess.org",
    username: "bob",
    game_time: "2026-06-19T12:00:00Z",
    time_control: "5+0",
    rated: true,
    result: "mate",
  },
  created_at: "2026-06-19T12:01:00Z",
  updated_at: "2026-06-19T12:02:00Z",
  ...overrides,
})
const mockUseUserContext = vi.mocked(useUserContext)
const mockUseParams = vi.mocked(useParams)

describe("PuzzleDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseParams.mockReturnValue({ puzzleID: "puzzle-1" })
    mockUseUserContext.mockReturnValue({
      user: {
        id: "user-1",
        email: "user@example.com",
        registered_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
        last_sign_in_at: "2026-01-01T00:00:00Z",
        elos: [],
        chess_profiles: [],
      },
      isLoading: false,
      error: null,
      refreshUser: vi.fn(),
      updateChessProfiles: vi.fn(),
    })
  })

  it("loads and renders v2 puzzle detail", async () => {
    mockGetPuzzle.mockResolvedValue({
      puzzle: {
        id: "puzzle-1",
        puzzle_source: "user_game",
        game_id: "game-1",
        game_move: 32,
        game_phase: "middlegame",
        fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
        theme: "opponent_blunder_missed",
        theme_group: "missed_attack",
        user_color: "white",
        puzzle_color: "black",
        zugzwang: false,
        tags: ["fork", "attack"],
        game: {
          id: "game/1",
          platform: "chess.com",
          username: "bob",
          game_time: "2026-06-19T12:00:00Z",
          time_control: "10+0",
          time_class: "rapid",
          rated: true,
          result: "resign",
        },
        created_at: "2026-06-19T12:01:00Z",
        updated_at: "2026-06-19T12:02:00Z",
      },
    })

    render(<PuzzleDetailPage />)

    expect(await screen.findByText("Opponent Blunder Missed")).toBeInTheDocument()
    expect(screen.getByText("Missed Attack")).toBeInTheDocument()
    expect(screen.getByText("chess.com / bob")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /view game details/i })).toHaveAttribute("href", "/games/game%2F1")
    expect(mockGetPuzzle).toHaveBeenCalledWith("puzzle-1", { includeSolution: true })
    // No Arrow Duel line, no reveal, nothing to practice.
    expect(screen.queryByTestId("show-punishment")).not.toBeInTheDocument()
    expect(screen.queryByTestId("add-to-review")).not.toBeInTheDocument()
  })

  it("practices the Arrow Duel and the line on demand", async () => {
    mockGetPuzzle.mockResolvedValue({ puzzle: duelPuzzle() })

    render(<PuzzleDetailPage />)

    const duelButton = await screen.findByTestId("practice-arrow_duel-button")
    expect(screen.queryByTestId("board")).not.toBeInTheDocument()

    await userEvent.click(duelButton)
    const duelBoard = screen.getByTestId("practice-arrow_duel").querySelector("[data-testid=board]")!
    expect(duelBoard.getAttribute("data-mode")).toBe("arrowduel")
    // Decision position: after the opponent's 3...Nf6.
    expect(duelBoard.getAttribute("data-fen")).toContain("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w")

    await userEvent.click(screen.getByTestId("practice-line-button"))
    expect(screen.queryByTestId("practice-arrow_duel")).not.toBeInTheDocument()
    const lineBoard = screen.getByTestId("practice-line").querySelector("[data-testid=board]")!
    expect(lineBoard.getAttribute("data-mode")).toBe("puzzle")
    expect(lineBoard.getAttribute("data-fen")).toBe(duelPuzzle().fen)
  })

  it("opens the drill requested in the URL", async () => {
    window.history.replaceState(null, "", "/puzzles/puzzle-1?practice=line")
    mockGetPuzzle.mockResolvedValue({ puzzle: duelPuzzle() })

    render(<PuzzleDetailPage />)

    expect(await screen.findByTestId("practice-line")).toBeInTheDocument()
    expect(screen.getByTestId("practice-line-button")).toHaveAttribute("aria-pressed", "true")
    window.history.replaceState(null, "", "/")
  })

  it("adds the puzzle to Review in its Arrow Duel mode", async () => {
    mockGetPuzzle.mockResolvedValue({ puzzle: duelPuzzle() })
    mockEnroll.mockResolvedValue({ review_item_id: "r1", mode: "arrow_duel", status: "added", next_due_at: "2026-06-19T12:00:00Z" })

    render(<PuzzleDetailPage />)

    const add = await screen.findByTestId("add-to-review")
    expect(add).toHaveTextContent("Add to Review")
    await userEvent.click(add)
    expect(mockEnroll).toHaveBeenCalledWith("puzzle-1", "arrow_duel")
    await waitFor(() => expect(screen.getByTestId("add-to-review")).toHaveTextContent("In Review"))
    expect(screen.queryByRole("button", { name: /Review/ })).not.toBeInTheDocument()
  })

  it("shows In Review when the puzzle is already enrolled, and errors when adding fails", async () => {
    mockGetPuzzle.mockResolvedValue({ puzzle: duelPuzzle({ review_modes: ["arrow_duel"] }) })
    const { unmount } = render(<PuzzleDetailPage />)
    expect(await screen.findByTestId("add-to-review")).toHaveTextContent("In Review")
    unmount()

    // Without an Arrow Duel the line is what goes to Review.
    mockGetPuzzle.mockResolvedValue({ puzzle: duelPuzzle({ arrow_duel: undefined, review_modes: ["arrow_duel"] }) })
    mockEnroll.mockRejectedValue(new Error("nope"))
    render(<PuzzleDetailPage />)
    const add = await screen.findByTestId("add-to-review")
    expect(add).toHaveTextContent("Add to Review")
    expect(screen.queryByTestId("practice-arrow_duel-button")).not.toBeInTheDocument()
    await userEvent.click(add)
    expect(mockEnroll).toHaveBeenCalledWith("puzzle-1", "regular")
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't add to Review")
  })

  it("reveals the Arrow Duel punishment line from the decision position on request", async () => {
    mockGetPuzzle.mockResolvedValue({
      puzzle: {
        id: "puzzle-1",
        puzzle_source: "user_game",
        game_id: "game-1",
        game_move: 3,
        game_phase: "opening",
        // Before the opponent's 3...Nf6??; the duel is White's choice after it.
        fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3",
        moves: ["g8f6", "h5f7"],
        theme: "opponent_blunder_missed",
        theme_group: "missed_attack",
        user_color: "white",
        puzzle_color: "white",
        zugzwang: false,
        tags: [],
        puzzle_kind: "arrow_duel",
        arrow_duel: { blunder_move: "d2d3", best_move: "h5f7", punishment_line: ["f6h5"] },
        game: {
          id: "game-1",
          platform: "lichess.org",
          username: "bob",
          game_time: "2026-06-19T12:00:00Z",
          time_control: "5+0",
          rated: true,
          result: "mate",
        },
        created_at: "2026-06-19T12:01:00Z",
        updated_at: "2026-06-19T12:02:00Z",
      },
    })

    render(<PuzzleDetailPage />)

    const reveal = await screen.findByTestId("show-punishment")
    expect(screen.queryByTestId("punishment-line")).not.toBeInTheDocument()
    await userEvent.click(reveal)
    const line = screen.getByTestId("punishment-line")
    expect(line).toHaveTextContent("Why d3 loses")
    expect(line).toHaveTextContent("Nxh5")
    expect(screen.getByTestId("board").getAttribute("data-fen")).toContain("r1bqkb1r/pppp1ppp/2n2n2/4p2Q")
  })

  it("shows an error state when the puzzle cannot load", async () => {
    mockGetPuzzle.mockRejectedValue(new Error("Failed to load puzzle"))

    render(<PuzzleDetailPage />)

    expect(await screen.findByText("Could not load puzzle")).toBeInTheDocument()
    expect(screen.getByText("Failed to load puzzle")).toBeInTheDocument()
  })

  it("clears loaded puzzle details when the user is no longer available", async () => {
    mockGetPuzzle.mockResolvedValue({
      puzzle: {
        id: "puzzle-1",
        puzzle_source: "user_game",
        game_id: "game-1",
        game_move: 32,
        game_phase: "middlegame",
        fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
        theme: "opponent_blunder_missed",
        theme_group: "missed_attack",
        user_color: "white",
        puzzle_color: "black",
        zugzwang: false,
        tags: ["fork", "attack"],
        game: {
          id: "game-1",
          platform: "chess.com",
          username: "bob",
          game_time: "2026-06-19T12:00:00Z",
          time_control: "10+0",
          time_class: "rapid",
          rated: true,
          result: "resign",
        },
        created_at: "2026-06-19T12:01:00Z",
        updated_at: "2026-06-19T12:02:00Z",
      },
    })

    const { rerender } = render(<PuzzleDetailPage />)

    expect(await screen.findByText("Opponent Blunder Missed")).toBeInTheDocument()

    mockUseUserContext.mockReturnValue({
      user: null,
      isLoading: false,
      error: null,
      refreshUser: vi.fn(),
      updateChessProfiles: vi.fn(),
    })
    rerender(<PuzzleDetailPage />)

    await waitFor(() => {
      expect(screen.queryByText("Opponent Blunder Missed")).not.toBeInTheDocument()
    })
    expect(screen.getByText("Sign in to view this puzzle")).toBeInTheDocument()
  })
})
