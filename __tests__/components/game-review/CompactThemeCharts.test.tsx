import React from "react"
import { render, screen } from "@testing-library/react"
import { ThemeAnalysisChart } from "@/components/game-review/charts/ThemeAnalysisChart"
import { CaptureSuccessRateChart } from "@/components/game-review/charts/CaptureSuccessRateChart"

describe("theme charts with a single theme", () => {
  it("show one compact row instead of a 100% pie", () => {
    render(<ThemeAnalysisChart data={{ tag_counts: [{ tag: "fork", count: 3 }] } as never} type="mistakes" />)
    expect(screen.getByTestId("compact-theme-rows")).toHaveTextContent("Fork3")
    expect(screen.queryByText("Avg/Theme")).not.toBeInTheDocument()
  })

  it("show the success rate as a row instead of a lone bar", () => {
    render(<CaptureSuccessRateChart caughtData={{ tag_counts: [{ tag: "fork", count: 2 }] } as never} missedData={{ tag_counts: [{ tag: "fork", count: 2 }] } as never} />)
    expect(screen.getByTestId("compact-theme-rows")).toHaveTextContent("Fork2/450%")
  })
})
