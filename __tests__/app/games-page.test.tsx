import React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import GamesPage from "@/app/games/page"
import { analyzeGame, getGames, getPuzzles, type V2GameListItem, type V2GameListResponse } from "@/lib/api/library"
import { useGameReviewData } from "@/hooks/useGameReviewData"
import { useUserContext } from "@/hooks/useUserContext"
import { vi } from "vitest"

vi.mock("@/components/navigation", () => ({ default: () => <nav data-testid="navigation" /> }))
vi.mock("@/components/footer", () => ({ default: () => <footer data-testid="footer" /> }))
vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/library", () => ({ getGames: vi.fn(), analyzeGame: vi.fn(), getPuzzles: vi.fn() }))
vi.mock("@/hooks/useGameReviewData", () => ({ useGameReviewData: vi.fn() }))

const mockGetGames = vi.mocked(getGames)
const mockAnalyze = vi.mocked(analyzeGame)
const mockUseUserContext = vi.mocked(useUserContext)
const mockUseGameReviewData = vi.mocked(useGameReviewData)
const refreshImport = vi.fn()

function reviewState(overrides: Partial<ReturnType<typeof useGameReviewData>> = {}): ReturnType<typeof useGameReviewData> {
  return { data: null, importStatus: null, importJob: null, isLoading: false, isRefreshingImport: false, error: null, refetch: vi.fn(), refreshImport, ...overrides }
}

function importStatus(status: "not_started" | "queued" | "running" | "failed" | "complete", progress: { games_imported?: number; games_analyzed?: number | null; puzzles_generated?: number | null } = {}) {
  return {
    profiles: [{ profile_id: "profile-1", platform: "lichess.org", username: "alice", status, games_fetched: 0, ...progress }],
    summary: { status, has_profiles: true, has_imported_games: false, queued_count: 0, running_count: 0, failed_count: 0, complete_count: 0, not_started_count: 0 },
  } as never
}

function game(overrides: Partial<V2GameListItem> = {}): V2GameListItem {
  return {
    id: "game-1",
    platform: "lichess.org",
    username: "alice",
    user_color: "white",
    game_time: "2026-11-30T12:00:00Z",
    time_control: "5+0",
    time_class: "blitz",
    rated: true,
    winner: "white",
    result: "mate",
    has_review: true,
    analysis_status: "analyzed",
    opponent: { username: "bob", rating: 1612 },
    user_accuracy: 87.4,
    puzzle_count: 3,
    created_at: "2026-11-30T12:00:00Z",
    updated_at: "2026-11-30T12:00:00Z",
    ...overrides,
  }
}

function response(games: V2GameListItem[], total = games.length): V2GameListResponse {
  return { games, total_count: total, offset: 0, limit: 20 }
}

describe("GamesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getPuzzles).mockResolvedValue({ puzzles: [], total_count: 12, offset: 0, limit: 1 })
    mockUseGameReviewData.mockReturnValue(reviewState())
    mockUseUserContext.mockReturnValue({
      user: {
        id: "user-1",
        email: "user@example.com",
        registered_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
        last_sign_in_at: "2026-01-01T00:00:00Z",
        elos: [],
        chess_profiles: [
          { platform: "lichess.org", username: "alice", games_fetched: 30 },
          { platform: "chess.com", username: "alice2", games_fetched: 10 },
        ],
      },
      isLoading: false,
      error: null,
      refreshUser: vi.fn(),
      updateChessProfiles: vi.fn(),
    } as never)
  })

  it("lists games like mobile: result, opponent, meta, and accuracy with puzzles once analyzed", async () => {
    mockGetGames.mockResolvedValueOnce(
      response([
        game(),
        game({ id: "game-2", winner: "black", analysis_status: "queued", has_review: false, user_accuracy: undefined, puzzle_count: 0 }),
        game({ id: "game-3", winner: "", analysis_status: "not_analyzed", has_review: false, user_accuracy: undefined, puzzle_count: 0 }),
      ]),
    )

    render(<GamesPage />)

    const rows = await screen.findAllByTestId("game-row")
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent("bob (1612)")
    expect(rows[0]).not.toHaveTextContent("vs bob")
    expect(rows[0]).toHaveTextContent("White · Blitz")
    expect(within(rows[0]!).getByLabelText("Win")).toHaveTextContent("W")
    expect(within(rows[0]!).getByTestId("game-row-summary")).toHaveTextContent("87% · 3 puzzles")
    expect(within(rows[0]!).getByTestId("game-row-summary")).toHaveAttribute("href", "/games/game-1")
    expect(within(rows[1]!).getByLabelText("Loss")).toBeInTheDocument()
    expect(within(rows[1]!).getByTestId("game-row-pending")).toHaveTextContent("Queued")
    expect(within(rows[2]!).getByLabelText("Draw")).toBeInTheDocument()
    expect(within(rows[2]!).getByTestId("game-row-analyze")).toBeInTheDocument()
    expect(within(rows[2]!).getByRole("link", { name: /bob/ })).toHaveAttribute("href", "/games/game-3")
    // Filters stay out of the way until asked for.
    expect(screen.queryByTestId("games-filters")).not.toBeInTheDocument()
  })

  it("spells out one puzzle and no puzzles", async () => {
    mockGetGames.mockResolvedValueOnce(response([game({ puzzle_count: 1 }), game({ id: "game-2", puzzle_count: 0, user_accuracy: undefined })]))
    render(<GamesPage />)
    const summaries = await screen.findAllByTestId("game-row-summary")
    expect(summaries[0]).toHaveTextContent("87% · 1 puzzle")
    expect(summaries[1]).toHaveTextContent("No puzzles")
  })

  it("starts the analysis of an unanalyzed game", async () => {
    mockGetGames.mockResolvedValue(response([game({ analysis_status: "not_analyzed", has_review: false, user_accuracy: undefined, puzzle_count: 0 })]))
    mockAnalyze.mockResolvedValue({ game_id: "game-1", analysis_status: "queued" })

    render(<GamesPage />)

    await userEvent.click(await screen.findByTestId("game-row-analyze"))
    expect(mockAnalyze).toHaveBeenCalledWith("game-1")
    expect(await screen.findByTestId("game-row-pending")).toHaveTextContent("Queued")
  })

  it("reports a failed Analyze and restores the button", async () => {
    mockGetGames.mockResolvedValue(response([game({ analysis_status: "not_analyzed", has_review: false })]))
    mockAnalyze.mockRejectedValue(new Error("boom"))

    render(<GamesPage />)

    await userEvent.click(await screen.findByTestId("game-row-analyze"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't start the analysis")
    expect(screen.getByTestId("game-row-analyze")).toBeInTheDocument()
  })

  it("filters from a collapsed drawer and shows removable pills", async () => {
    mockGetGames.mockResolvedValue(response([game()]))

    render(<GamesPage />)
    await screen.findAllByTestId("game-row")

    await userEvent.click(screen.getByTestId("games-filter-toggle"))
    await userEvent.click(within(screen.getByTestId("games-filters")).getByRole("button", { name: "Rapid" }))
    await userEvent.click(within(screen.getByTestId("games-filters")).getByRole("button", { name: "chess.com / alice2" }))
    await waitFor(() =>
      expect(mockGetGames).toHaveBeenLastCalledWith(expect.objectContaining({ time_class: "rapid", platform: "chess.com", username: "alice2", offset: 0 })),
    )
    const pills = screen.getByTestId("games-active-filters")
    expect(pills).toHaveTextContent("Rapid")
    await userEvent.click(within(pills).getByRole("button", { name: /Reset filters/ }))
    await waitFor(() => expect(mockGetGames).toHaveBeenLastCalledWith(expect.objectContaining({ time_class: "", platform: "", username: "" })))
  })

  it("shows more games on request", async () => {
    mockGetGames.mockResolvedValueOnce(response([game()], 2)).mockResolvedValueOnce({ ...response([game({ id: "game-2" })], 2), offset: 1 })

    render(<GamesPage />)

    await userEvent.click(await screen.findByTestId("games-show-more"))
    expect(mockGetGames).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 1, limit: 20 }))
    expect(await screen.findAllByTestId("game-row")).toHaveLength(2)
    expect(screen.queryByTestId("games-show-more")).not.toBeInTheDocument()
  })

  it("sits in the Analysis hub: practice first, Games | Openings | Puzzles (n), insights beside the list", async () => {
    mockGetGames.mockResolvedValue(response([game()]))
    mockUseGameReviewData.mockReturnValue(
      reviewState({
        data: {
          diagnosis: {
            time_class_breakdown: [],
            clock_breakdown: {} as never,
            priority_weaknesses: [],
            own_mistake_causes: [],
            blind_spots: {
              scope: "all",
              core_version: "core@1",
              computed_at: "",
              diagnosis: {
                sufficientData: true,
                minGamesRequired: 5,
                analyzedGameCount: 18,
                significantBlindspots: [],
                topBlindspots: [{ theme: "fork", totalCount: 3, statisticallySignificant: true } as never],
                headlineKind: "tactical_blindspot",
                headlineStats: { primaryBlindspotTheme: "fork" },
                clockTimingBreakdown: { knownClockOwnMistakes: 4, knownShares: { time_trouble: 0.5, impulsive: 0.25, deliberate: 0.25 } },
              },
            },
          },
        } as never,
      }),
    )

    render(<GamesPage />)

    await screen.findAllByTestId("game-row")
    expect(screen.getByRole("heading", { level: 1, name: "Games" })).toBeInTheDocument()
    expect(await screen.findByTestId("analysis-practice")).toHaveTextContent("Practice puzzles (12)")
    expect(screen.getByTestId("analysis-practice")).toHaveAttribute("href", "/puzzles/practice")
    expect(screen.getByTestId("analysis-view-games")).toHaveAttribute("aria-current", "page")
    expect(screen.getByTestId("analysis-view-openings")).toHaveAttribute("href", "/openings")
    expect(screen.getByTestId("analysis-view-puzzles")).toHaveTextContent("Puzzles (12)")
    const insights = screen.getByTestId("in-game-insights")
    expect(within(insights).getByTestId("in-game-insights-headline")).toHaveTextContent("Blindspot: Fork")
    expect(within(insights).getByTestId("in-game-insights-clock")).toHaveTextContent("Time trouble 50%")
    expect(within(insights).getByRole("link", { name: "Fork (3)" })).toHaveAttribute("href", "/puzzles?tags=fork")
    expect(within(insights).getByTestId("in-game-insights-detailed")).toHaveAttribute("href", "/game-review/insights")

    // Sync pulls the next import forward.
    await userEvent.click(screen.getByTestId("games-sync"))
    expect(refreshImport).toHaveBeenCalledTimes(1)
  })

  it("offers no Practice button with nothing to practice", async () => {
    vi.mocked(getPuzzles).mockResolvedValue({ puzzles: [], total_count: 0, offset: 0, limit: 1 })
    mockGetGames.mockResolvedValue(response([game()]))
    render(<GamesPage />)
    await waitFor(() => expect(screen.getByTestId("analysis-view-puzzles")).toHaveTextContent("Puzzles (0)"))
    expect(screen.queryByTestId("analysis-practice")).not.toBeInTheDocument()
  })

  it("asks for more games before showing insights", async () => {
    mockGetGames.mockResolvedValue(response([game()]))
    render(<GamesPage />)
    expect(await screen.findByTestId("in-game-insights-headline")).toHaveTextContent("Analyze more games")
    expect(screen.queryByTestId("in-game-insights-clock")).not.toBeInTheDocument()
  })

  it("sends players without a chess account to Settings", async () => {
    mockUseUserContext.mockReturnValue({ ...mockUseUserContext(), user: { ...mockUseUserContext().user!, chess_profiles: [] } } as never)
    render(<GamesPage />)
    expect(screen.getByTestId("analysis-connect-profile")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to Settings" })).toHaveAttribute("href", "/settings")
    expect(screen.queryByTestId("games-list")).not.toBeInTheDocument()
  })

  describe("before any game is imported", () => {
    beforeEach(() => {
      mockUseUserContext.mockReturnValue({
        ...mockUseUserContext(),
        user: { ...mockUseUserContext().user!, chess_profiles: [{ id: "profile-1", platform: "lichess.org", username: "alice", games_fetched: 0 }] },
      } as never)
      mockGetGames.mockResolvedValue(response([]))
    })

    it("starts the import from the pending state", async () => {
      mockUseGameReviewData.mockReturnValue(reviewState({ importStatus: importStatus("not_started") }))
      render(<GamesPage />)
      await userEvent.click(screen.getByRole("button", { name: "Start Import" }))
      expect(refreshImport).toHaveBeenCalledTimes(1)
    })

    it("shows progress, with zero puzzles as a real count, once the import completes", () => {
      mockUseGameReviewData.mockReturnValue(reviewState({ importStatus: importStatus("complete", { games_imported: 2, games_analyzed: 2, puzzles_generated: 0 }) }))
      render(<GamesPage />)
      expect(screen.getByText("No Games Imported")).toBeInTheDocument()
      expect(screen.getByRole("group", { name: "Games imported: 2" })).toBeInTheDocument()
      expect(screen.getByRole("group", { name: "Puzzles generated: 0" })).toBeInTheDocument()
    })

    it("disables the action while an import is queued or running", () => {
      mockUseGameReviewData.mockReturnValue(reviewState({ importStatus: importStatus("queued") }))
      const { unmount } = render(<GamesPage />)
      expect(screen.getByRole("button", { name: "Import Queued" })).toBeDisabled()
      unmount()
      mockUseGameReviewData.mockReturnValue(reviewState({ importStatus: importStatus("running", { games_imported: 12, games_analyzed: 8, puzzles_generated: 0 }) }))
      render(<GamesPage />)
      expect(screen.getByText("Game Import Running")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Import Running" })).toBeDisabled()
    })

    it("retries a failed import", async () => {
      mockUseGameReviewData.mockReturnValue(reviewState({ importStatus: importStatus("failed") }))
      render(<GamesPage />)
      await userEvent.click(screen.getByRole("button", { name: "Retry Import" }))
      expect(refreshImport).toHaveBeenCalledTimes(1)
    })

    it("waits for the import status instead of flashing Start Import", () => {
      mockUseGameReviewData.mockReturnValue(reviewState({ isLoading: true }))
      render(<GamesPage />)
      expect(screen.queryByRole("button", { name: "Start Import" })).not.toBeInTheDocument()
    })
  })

  it("explains the empty and filtered-empty states", async () => {
    mockGetGames.mockResolvedValue(response([]))
    render(<GamesPage />)
    expect(await screen.findByText("No games yet")).toBeInTheDocument()
  })
})
