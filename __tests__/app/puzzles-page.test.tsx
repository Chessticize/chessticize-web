import React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import PuzzlesPage from "@/app/puzzles/page"
import { bulkEnrollReviewQueue, enrollReviewQueueItem, getPuzzles, type V2PuzzleListItem, type V2PuzzleListResponse } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { practiceHref } from "@/lib/puzzles/practice-links"
import { EMPTY_PUZZLE_LIBRARY_FILTERS } from "@/lib/puzzle-library-filters"
import { vi } from "vitest"

vi.mock("@/components/navigation", () => ({ default: () => <nav data-testid="navigation" /> }))
vi.mock("@/components/footer", () => ({ default: () => <footer data-testid="footer" /> }))
vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/library", () => ({ getPuzzles: vi.fn(), bulkEnrollReviewQueue: vi.fn(), enrollReviewQueueItem: vi.fn() }))

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/puzzles", useSearchParams: () => new URLSearchParams() }))

const mockGetPuzzles = vi.mocked(getPuzzles)
const mockBulk = vi.mocked(bulkEnrollReviewQueue)
const mockEnroll = vi.mocked(enrollReviewQueueItem)
const mockUseUserContext = vi.mocked(useUserContext)

function puzzle(overrides: Partial<V2PuzzleListItem> = {}): V2PuzzleListItem {
  return {
    id: "puzzle-1",
    puzzle_source: "user_game",
    game_id: "game-1",
    game_move: 14,
    fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
    theme: "opponent_blunder_missed",
    theme_group: "missed_attack",
    user_color: "white",
    puzzle_color: "white",
    zugzwang: false,
    tags: ["fork", "middlegame", "short"],
    puzzle_kind: "arrow_duel",
    difficulty_rating: 1540,
    recommended_for_review: true,
    game: { id: "game-1", platform: "chess.com", username: "bob", game_time: "2026-11-30T12:00:00Z", time_control: "180+0", time_class: "blitz", rated: true, result: "mate", opponent: { username: "carol", rating: 1500 } },
    created_at: "2026-11-30T12:00:00Z",
    updated_at: "2026-11-30T12:00:00Z",
    ...overrides,
  }
}

const list = (puzzles: V2PuzzleListItem[], total = puzzles.length): V2PuzzleListResponse => ({ puzzles, total_count: total, offset: 0, limit: 20 })

describe("PuzzlesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState({}, "", "/puzzles")
    mockUseUserContext.mockReturnValue({
      user: {
        id: "user-1",
        email: "user@example.com",
        registered_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
        last_sign_in_at: "2026-01-01T00:00:00Z",
        elos: [],
        chess_profiles: [{ platform: "chess.com", username: "bob", games_fetched: 12 }],
      },
      isLoading: false,
      error: null,
      refreshUser: vi.fn(),
      updateChessProfiles: vi.fn(),
    } as never)
    // The list, then the recommended count.
    mockGetPuzzles.mockImplementation(async (params) =>
      params?.recommended ? list([], 7) : list([puzzle(), puzzle({ id: "puzzle-2", puzzle_kind: "line", recommended_for_review: false, review_modes: ["regular"], game: { ...puzzle().game, opponent: undefined } })], 25),
    )
  })

  it("lists puzzles like mobile and leads with one practice entry", async () => {
    render(<PuzzlesPage />)

    const rows = await screen.findAllByTestId("puzzle-row")
    expect(rows[0]).toHaveTextContent("vs carol · Move 14")
    expect(rows[0]).toHaveTextContent("Blitz")
    expect(rows[0]).toHaveTextContent("Arrow Duel")
    expect(rows[0]).toHaveTextContent("Recommended")
    expect(rows[0]).toHaveTextContent("~1,540")
    expect(rows[0]).not.toHaveTextContent("Middlegame")
    expect(rows[1]).toHaveTextContent("Move 14")
    expect(rows[1]).not.toHaveTextContent("Standard")
    expect(rows[0]).toHaveTextContent("Fork")
    expect(rows[0]).not.toHaveTextContent("short")
    expect(within(rows[1]!).getByTestId("add-to-review")).toHaveTextContent("In Review")
    expect(within(rows[0]!).getByTestId("puzzle-row-game")).toHaveAttribute("href", "/games/game-1")
    expect(screen.getByTestId("analysis-practice")).toHaveTextContent("Practice puzzles (25)")
    expect(screen.getByTestId("analysis-practice")).toHaveAttribute("href", "/puzzles/practice")
    expect(screen.getByTestId("puzzles-add-recommended")).toHaveTextContent("Add recommended (7)")
    expect(screen.queryByTestId("puzzles-filters")).not.toBeInTheDocument()

    // A row practices the list from there.
    expect(within(rows[1]!).getByRole("link", { name: /Move 14/ })).toHaveAttribute("href", "/puzzles/practice?start=1")
    expect(within(rows[1]!).getByTestId("puzzle-row-solve")).toHaveAttribute("href", "/puzzles/practice?start=1")
    expect(within(rows[1]!).getByTestId("puzzle-row-solve")).toHaveTextContent("Solve")
  })

  it("adds one puzzle, the recommended ones, or all of them to Review", async () => {
    mockEnroll.mockResolvedValue({ review_item_id: "r1", mode: "arrow_duel", status: "added", next_due_at: "" })
    mockBulk.mockResolvedValue({ matched: 7, added: 6, restored: 1, already_enrolled: 0, truncated: false })

    render(<PuzzlesPage />)
    const rows = await screen.findAllByTestId("puzzle-row")

    await userEvent.click(within(rows[0]!).getByTestId("add-to-review"))
    expect(mockEnroll).toHaveBeenCalledWith("puzzle-1", "arrow_duel")

    await userEvent.click(screen.getByTestId("puzzles-add-recommended"))
    expect(mockBulk).toHaveBeenCalledWith(expect.any(Object), { recommendedOnly: true })
    expect(await screen.findByText("Added to Review: 7")).toBeInTheDocument()
    expect(screen.getByTestId("puzzles-add-recommended")).toHaveTextContent("Recommended in Review")

    await userEvent.click(screen.getByTestId("puzzles-add-all"))
    expect(mockBulk).toHaveBeenLastCalledWith(expect.any(Object), { recommendedOnly: false })
    expect(await screen.findByText("All in Review")).toBeInTheDocument()
  })

  it("reports a failed bulk add", async () => {
    mockBulk.mockRejectedValue(new Error("boom"))
    render(<PuzzlesPage />)
    await userEvent.click(await screen.findByTestId("puzzles-add-all"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't add to Review")
  })

  it("filters from the drawer and practices the filtered set", async () => {
    render(<PuzzlesPage />)
    await screen.findAllByTestId("puzzle-row")

    await userEvent.click(screen.getByTestId("puzzles-filter-toggle"))
    const drawer = screen.getByTestId("puzzles-filters")
    await userEvent.selectOptions(within(drawer).getByLabelText("Time Control"), "rapid")
    await userEvent.click(within(drawer).getByRole("button", { name: /Apply/ }))
    await waitFor(() => expect(mockGetPuzzles).toHaveBeenCalledWith(expect.objectContaining({ time_class: "rapid", offset: 0 })))
    expect(screen.getByTestId("analysis-practice")).toHaveTextContent("Practice Filtered Puzzles (25)")
    expect(screen.getByTestId("analysis-practice")).toHaveAttribute("href", "/puzzles/practice?time_class=rapid")

    await userEvent.click(screen.getByTestId("puzzle-view-opening"))
    expect(screen.getByTestId("analysis-practice")).toHaveTextContent("Practice Opening Puzzles (25)")
  })

  it("shows more puzzles on request", async () => {
    render(<PuzzlesPage />)
    await userEvent.click(await screen.findByTestId("puzzles-show-more"))
    expect(mockGetPuzzles).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 2, limit: 20 }))
  })

  it("restores filters from the URL", async () => {
    window.history.replaceState({}, "", "/puzzles?tags=fork&time_class=blitz")
    render(<PuzzlesPage />)
    await waitFor(() => expect(mockGetPuzzles).toHaveBeenCalledWith(expect.objectContaining({ tags: "fork", time_class: "blitz" })))
    expect(mockGetPuzzles).not.toHaveBeenCalledWith(expect.objectContaining({ tags: undefined, time_class: undefined, offset: 0, limit: 20 }))
  })
})

describe("practiceHref", () => {
  it("keeps the filters and the start index", () => {
    expect(practiceHref(EMPTY_PUZZLE_LIBRARY_FILTERS)).toBe("/puzzles/practice")
    expect(practiceHref({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, timeClass: "blitz" }, 3)).toBe("/puzzles/practice?time_class=blitz&start=3")
  })
})
