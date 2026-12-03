import React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import GameDetailPage from "@/app/games/[gameID]/page"
import { getGameReview, getGameWithPgn } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { useParams } from "next/navigation"
import { vi } from "vitest"

vi.mock("@/components/navigation", () => ({ default: () => <nav data-testid="navigation" /> }))
vi.mock("@/components/footer", () => ({ default: () => <footer data-testid="footer" /> }))
vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/library", () => ({ getGameWithPgn: vi.fn(), getGameReview: vi.fn() }))
vi.mock("next/navigation", () => ({ useParams: vi.fn() }))
// The board and the WASM engine are covered by their own tests and E2E; here we test the page wiring.
const boardMoves = vi.hoisted(() => [] as string[])
vi.mock("@/components/puzzle-sprint/ChessBoard", () => ({
  ChessBoard: React.forwardRef(({ fen, onPositionChange, squareBadges }: { fen: string; onPositionChange?: (fen: string) => void; squareBadges?: Array<{ square: string; label: string }> }, ref) => {
    // Like the real board, a programmatic move reports the new position.
    React.useImperativeHandle(ref, () => ({
      makeMove: (move: string) => {
        boardMoves.push(move)
        onPositionChange?.(`${fen} after ${move}`)
      },
      setPosition: () => undefined,
    }))
    return <div data-testid="board" data-fen={fen} data-badge={squareBadges?.map((b) => `${b.square}:${b.label}`).join(",") ?? ""} />
  }),
}))
vi.mock("@/components/puzzle-sprint/InteractiveAnalysis", () => ({
  InteractiveAnalysis: ({ fen, onAnalysisUpdate }: { fen: string; onAnalysisUpdate?: (lines: unknown[]) => void }) => (
    <button type="button" data-testid="engine" data-fen={fen} onClick={() => onAnalysisUpdate?.([{ uciMoves: ["b5c6"], moves: ["Bxc6"], evaluation: 1.5, depth: 18 }])} />
  ),
}))

const mockGetGame = vi.mocked(getGameWithPgn)
const mockGetReview = vi.mocked(getGameReview)
const mockUseUserContext = vi.mocked(useUserContext)
const mockUseParams = vi.mocked(useParams)

const PGN = `[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 1-0`

const game = {
  id: "game-1",
  platform: "lichess.org",
  username: "alice",
  user_color: "white",
  game_time: "2026-06-19T12:00:00Z",
  time_control: "5+0",
  time_class: "blitz",
  rated: true,
  url: "https://lichess.org/game-1",
  winner: "white",
  result: "mate",
  has_review: true,
  pgn: PGN,
  created_at: "2026-06-19T12:01:00Z",
  updated_at: "2026-06-19T12:02:00Z",
}

function reviewDoc() {
  const sans = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6"]
  const ucis = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5c6", "d7c6"]
  return {
    schema: 1,
    extractor_version: "core@1.0.0",
    white_accuracy: 81.4,
    black_accuracy: 62.0,
    key_moment_plies: [6],
    summary: { w: { accuracy: 81.4, classifications: {} }, b: { accuracy: 62, classifications: {} } },
    plies: sans.map((san, i) => ({
      ply: i + 1,
      move_number: Math.ceil((i + 1) / 2),
      color: i % 2 === 0 ? "w" : "b",
      san,
      uci: ucis[i],
      eval: { cp: i === 5 ? 180 : 20 },
      white_win: i === 5 ? 66 : 52,
      loss: i === 5 ? 14 : 0,
      classification: i === 5 ? "mistake" : "best",
      ...(i === 5 ? { best_move: "g8f6", key_moment: true } : {}),
    })),
  }
}

describe("GameDetailPage (single-game review)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState({}, "", "/games/game-1")
    mockUseParams.mockReturnValue({ gameID: "game-1" })
    mockUseUserContext.mockReturnValue({
      user: { id: "user-1", email: "user@example.com", registered_at: "", updated_at: "", last_sign_in_at: "", elos: [], chess_profiles: [] },
      isLoading: false,
      error: null,
      refreshUser: vi.fn(),
      updateChessProfiles: vi.fn(),
    } as unknown as ReturnType<typeof useUserContext>)
  })

  it("renders accuracy, key moments and the mistake's best move; navigation updates the URL", async () => {
    mockGetGame.mockResolvedValue({ game })
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "analyzed", review: reviewDoc() })

    render(<GameDetailPage />)

    expect(await screen.findByText("lichess.org / alice")).toBeInTheDocument()
    expect(screen.getByTestId("accuracy")).toHaveTextContent("81.4")
    expect(screen.getByTestId("accuracy")).toHaveTextContent("62.0")
    expect(screen.getByRole("link", { name: /open original game/i })).toHaveAttribute("href", "https://lichess.org/game-1")

    await userEvent.click(screen.getByRole("button", { name: "3… a6?" }))
    expect(window.location.search).toBe("?ply=6")
    // The card renders in two layout slots (mobile under the board, desktop in the rail); CSS shows one.
    expect(screen.getAllByTestId("current-move")[0]).toHaveTextContent("Mistake")
    expect(screen.getAllByText("Best was Nf6")[0]).toBeInTheDocument()
    expect(screen.getByTestId("board").getAttribute("data-fen")).toContain("r1bqkbnr/1ppp1ppp/p1n5")

    // Modified keys belong to the browser / OS, not move navigation.
    fireEvent.keyDown(window, { key: "ArrowRight", metaKey: true })
    expect(window.location.search).toBe("?ply=6")
    fireEvent.keyDown(window, { key: "ArrowRight" })
    await waitFor(() => expect(window.location.search).toBe("?ply=7"))
    fireEvent.keyDown(window, { key: "ArrowUp" })
    await waitFor(() => expect(window.location.search).toBe("?ply=6"))
    fireEvent.keyDown(window, { key: "Home" })
    await waitFor(() => expect(window.location.search).toBe("?ply=0"))
    expect(mockGetGame).toHaveBeenCalledWith("game-1")
  })

  it("Why? plays back the engine's refutation as a punishment line", async () => {
    window.history.replaceState({}, "", "/games/game-1?ply=6")
    mockGetGame.mockResolvedValue({ game })
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "analyzed", review: reviewDoc() })

    render(<GameDetailPage />)

    // The mistake carries mobile's badge on its destination square.
    await waitFor(() => expect(screen.getByTestId("board")).toHaveAttribute("data-badge", "a6:?"))
    await userEvent.click((await screen.findAllByTestId("why"))[0])
    expect(screen.queryByTestId("punishment-line")).not.toBeInTheDocument()
    // The analysis of the position after 3...a6 supplies the line once it is deep enough.
    await userEvent.click(screen.getAllByTestId("engine")[0])
    const line = (await screen.findAllByTestId("punishment-line"))[0]
    expect(line).toHaveTextContent("Why a6 loses")
    expect(line).toHaveTextContent("Bxc6")
    expect(screen.getByTestId("board")).toHaveAttribute("data-badge", "")
    expect(screen.queryByTestId("why")).not.toBeInTheDocument()

    await userEvent.click(screen.getAllByTestId("close-why")[0])
    expect(screen.queryByTestId("punishment-line")).not.toBeInTheDocument()
    expect(screen.getAllByTestId("why").length).toBeGreaterThan(0)
  })

  it("Next Key jumps to the next key moment or error", async () => {
    window.history.replaceState({}, "", "/games/game-1?ply=1")
    mockGetGame.mockResolvedValue({ game })
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "analyzed", review: reviewDoc() })

    render(<GameDetailPage />)

    await userEvent.click((await screen.findAllByTestId("next-key"))[0])
    expect(window.location.search).toBe("?ply=6")
    expect(screen.queryByTestId("next-key")).not.toBeInTheDocument()
    expect(screen.getByTestId("board")).toHaveAttribute("data-badge", "a6:?")
  })


  it("restores ?ply= and still lets the user browse a game without a review", async () => {
    window.history.replaceState({}, "", "/games/game-1?ply=3")
    mockGetGame.mockResolvedValue({ game: { ...game, has_review: false } })
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "not_analyzed" })

    render(<GameDetailPage />)

    expect(await screen.findByTestId("not-analyzed")).toBeInTheDocument()
    expect(screen.queryByTestId("eval-graph")).not.toBeInTheDocument()
    expect(screen.queryByTestId("current-move")).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("button", { name: "Nf3" })).toHaveAttribute("aria-current", "step"))
  })

  it("shows an error state when the game cannot load", async () => {
    mockGetGame.mockRejectedValue(new Error("Failed to load game"))
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "not_analyzed" })

    render(<GameDetailPage />)

    expect(await screen.findByText("Could not load game")).toBeInTheDocument()
    expect(screen.getByText("Failed to load game")).toBeInTheDocument()
  })

  it("shows not found for a 404", async () => {
    mockGetGame.mockRejectedValue(Object.assign(new Error("Failed to load game"), { status: 404 }))
    mockGetReview.mockResolvedValue({ game_id: "game-1", status: "not_analyzed" })

    render(<GameDetailPage />)

    expect(await screen.findByText("Game not found")).toBeInTheDocument()
  })
})
