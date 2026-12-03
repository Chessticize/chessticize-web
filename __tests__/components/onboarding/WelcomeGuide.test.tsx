import React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { WelcomeGuide, WELCOME_GUIDE_STORAGE_KEY, isNewAccount } from "@/components/onboarding/WelcomeGuide"
import { HelpPopover } from "@/components/help/HelpPopover"

describe("WelcomeGuide", () => {
  beforeEach(() => window.localStorage.removeItem(WELCOME_GUIDE_STORAGE_KEY))

  it("shows once for a signed-in first visit and remembers the dismissal", async () => {
    const { unmount } = render(<WelcomeGuide enabled hasLinkedProfile />)
    expect(await screen.findByRole("dialog", { name: "Welcome to Chessticize" })).toBeInTheDocument()
    expect(screen.getByText("Games, Review & Openings")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to Games" })).toHaveAttribute("href", "/games")
    await userEvent.click(screen.getByTestId("welcome-start"))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(window.localStorage.getItem(WELCOME_GUIDE_STORAGE_KEY)).toBe("seen")
    unmount()

    render(<WelcomeGuide enabled hasLinkedProfile />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("points to Settings when no chess account is linked yet", async () => {
    render(<WelcomeGuide enabled hasLinkedProfile={false} />)
    expect(await screen.findByRole("link", { name: "Link accounts" })).toHaveAttribute("href", "/settings")
  })

  it("treats only recently registered accounts as new", () => {
    const now = Date.parse("2026-12-02T00:00:00Z")
    expect(isNewAccount("2026-11-30T00:00:00Z", now)).toBe(true)
    expect(isNewAccount("2026-10-01T00:00:00Z", now)).toBe(false)
    expect(isNewAccount(undefined, now)).toBe(false)
    expect(isNewAccount("garbage", now)).toBe(false)
  })

  it("stays hidden until enabled (signed out), and Escape also dismisses it", async () => {
    const { rerender } = render(<WelcomeGuide enabled={false} hasLinkedProfile />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    rerender(<WelcomeGuide enabled hasLinkedProfile />)
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(window.localStorage.getItem(WELCOME_GUIDE_STORAGE_KEY)).toBe("seen")
  })
})

describe("HelpPopover", () => {
  it("opens its explanation from a labelled ? button", async () => {
    render(
      <HelpPopover title="How Openings works" testId="help">
        <p>Explanation</p>
      </HelpPopover>,
    )
    expect(screen.queryByText("Explanation")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "How Openings works" }))
    expect(screen.getByTestId("help-content")).toHaveTextContent("How Openings works")
    expect(screen.getByText("Explanation")).toBeInTheDocument()
  })
})
