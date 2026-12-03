import React from "react"
import { render, screen, within } from "@testing-library/react"
import { TrainingFocusCard } from "@/components/game-review/diagnosis/TrainingFocusCard"
import type { V2BlindSpots, V2CoreBlindSpot, V2CoreBlindSpotDiagnosis } from "@/hooks/useGameReviewData"

const spot = (theme: string, priorityScore: number): V2CoreBlindSpot => ({
  theme,
  totalCount: 9,
  gameCount: 7,
  ownMistakeCount: 6,
  missedOpportunityCount: 3,
  expectedExcessPer100: 4.2,
  posteriorExcessConfidence: 0.97,
  statisticallySignificant: true,
  priorityScore,
  confidence: "established",
})

function blindSpots(diagnosis: Partial<V2CoreBlindSpotDiagnosis>): V2BlindSpots {
  return {
    scope: "all",
    core_version: "core@1.0.0",
    computed_at: "2026-12-02T08:00:00Z",
    diagnosis: {
      sufficientData: true,
      minGamesRequired: 3,
      analyzedGameCount: 40,
      significantBlindspots: [spot("fork", 80), spot("skewer", 60), spot("pin", 40)],
      examples: { fork: [{ gameId: "g1", ply: 21, puzzleId: "p1" }] },
      headlineKind: "tactical_blindspot",
      headlineStats: { primaryBlindspotTheme: "fork" },
      ...diagnosis,
    },
  }
}

describe("TrainingFocusCard", () => {
  it("shows the fused Training Focus: practice, games and both, with matching drills", () => {
    render(
      <TrainingFocusCard
        timeClassSuffix=""
        blindSpots={blindSpots({
          trainingFocus: {
            phase: "ready",
            focuses: [
              { theme: "fork", taskFamily: "line", reason: "solve_rate", provenance: "pack_and_games", status: "recommended" },
              { theme: "discoveredAttack", taskFamily: "arrow_duel", reason: "completed_speed", provenance: "pack", status: "recommended" },
              { theme: "skewer", taskFamily: "arrow_duel", reason: "solve_rate", provenance: "games", status: "recommended" },
            ],
          },
        })}
      />,
    )
    const items = screen.getAllByTestId("blind-spot")
    expect(items).toHaveLength(3)

    const [fork, discovered, skewer] = items as [HTMLElement, HTMLElement, HTMLElement]
    expect(within(fork).getByTestId("focus-provenance")).toHaveTextContent("Practice + games")
    expect(fork).toHaveTextContent("You complete these less reliably than comparable puzzles.")
    expect(fork).toHaveTextContent("7 games")
    expect(within(fork).getByRole("link", { name: /Practice blindspot/ })).toHaveAttribute("href", "/puzzle-sprint/custom?theme=fork&duration=5&perPuzzle=30")
    expect(within(fork).getByTestId("blind-spot-example")).toHaveAttribute("href", "/games/g1?ply=21")

    expect(within(discovered).getByTestId("focus-provenance")).toHaveTextContent("From practice")
    expect(discovered).toHaveTextContent("more slowly than comparable puzzles")
    expect(within(discovered).getByRole("link", { name: /Arrow Duel/ })).toHaveAttribute("href", "/puzzle-sprint/arrow-duel")


    expect(within(skewer).getByTestId("focus-provenance")).toHaveTextContent("From your games")
    expect(within(skewer).getByRole("link", { name: /Arrow Duel/ })).toHaveAttribute("href", "/review-queue?mode=arrow_duel&puzzle_source=user_game")

    // The remaining significant blind spot is still listed.
    expect(screen.getByTestId("also-in-games")).toHaveTextContent("Also seen in your games:")
    expect(screen.getByTestId("also-in-games")).not.toHaveTextContent("Fork")
  })

  it("shows practice focuses even before there are enough analyzed games", () => {
    render(
      <TrainingFocusCard
        timeClassSuffix=""
        blindSpots={blindSpots({
          sufficientData: false,
          significantBlindspots: [],
          headlineKind: "insufficient_data",
          headlineStats: { gamesRemaining: 2 },
          trainingFocus: { phase: "ready", focuses: [{ theme: "pin", taskFamily: "line", reason: "both", provenance: "pack" }] },
        })}
      />,
    )
    expect(screen.getAllByTestId("blind-spot")).toHaveLength(1)
    expect(screen.queryByTestId("also-in-games")).not.toBeInTheDocument()
  })

  it("keeps the blind-spot list for diagnoses without a fused Training Focus", () => {
    render(<TrainingFocusCard timeClassSuffix="" blindSpots={blindSpots({ trainingFocus: { phase: "balanced", focuses: [] } })} />)
    const items = screen.getAllByTestId("blind-spot")
    expect(items).toHaveLength(3)
    expect(screen.queryByTestId("focus-provenance")).not.toBeInTheDocument()
    expect(within(items[0]!).getByRole("link", { name: /Arrow Duel/ })).toHaveAttribute("href", "/review-queue?mode=arrow_duel&puzzle_source=user_game")
    expect(screen.queryByTestId("also-in-games")).not.toBeInTheDocument()
  })

  it("lets a clock headline stand alone instead of adding 'no blind spot'", () => {
    const { unmount } = render(
      <TrainingFocusCard timeClassSuffix="" blindSpots={blindSpots({ significantBlindspots: [], headlineKind: "time_trouble", headlineStats: { dominantClockShare: 0.6 } })} />,
    )
    expect(screen.getByTestId("training-focus-headline")).toHaveTextContent("60%")
    expect(screen.queryByTestId("training-focus-none")).not.toBeInTheDocument()
    unmount()
    render(<TrainingFocusCard timeClassSuffix="" blindSpots={blindSpots({ significantBlindspots: [], headlineKind: "balanced", headlineStats: { overallAccuracy: 82 } })} />)
    expect(screen.getByTestId("training-focus-none")).toBeInTheDocument()
  })

  it("labels a practice-only line drill plainly", () => {
    render(
      <TrainingFocusCard
        timeClassSuffix=""
        blindSpots={blindSpots({ trainingFocus: { phase: "ready", focuses: [{ theme: "pin", taskFamily: "line", reason: "both", provenance: "pack" }] } })}
      />,
    )
    expect(screen.getByRole("link", { name: /^Practice/ })).toHaveAttribute("href", "/puzzle-sprint/custom?theme=pin&duration=5&perPuzzle=30")
    expect(screen.getByText("You complete these less reliably and solve completed puzzles more slowly than comparable puzzles.")).toBeInTheDocument()
  })
})
