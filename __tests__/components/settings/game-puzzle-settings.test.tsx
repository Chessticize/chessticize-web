import React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { vi } from "vitest"
import { GamePuzzleSettings } from "@/components/settings/game-puzzle-settings"
import { patchUserPreferences } from "@/lib/api/preferences"
import { useUserContext } from "@/hooks/useUserContext"

vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/preferences", () => ({ patchUserPreferences: vi.fn() }))

function withPreference(value?: "on" | "off") {
  vi.mocked(useUserContext).mockReturnValue({ user: { id: "u1", preferences: value ? { auto_add_recommended_to_review: value } : {} } } as never)
}

describe("GamePuzzleSettings", () => {
  beforeEach(() => vi.clearAllMocks())

  it("is on unless turned off, and saves the change", async () => {
    withPreference()
    vi.mocked(patchUserPreferences).mockResolvedValue({})
    render(<GamePuzzleSettings />)
    const toggle = screen.getByTestId("auto-add-switch")
    expect(toggle).toHaveAttribute("aria-checked", "true")
    expect(screen.getByText("Recommended game puzzles join Review automatically once rated.")).toBeInTheDocument()
    await userEvent.click(toggle)
    expect(patchUserPreferences).toHaveBeenCalledWith({ auto_add_recommended_to_review: "off" })
    expect(toggle).toHaveAttribute("aria-checked", "false")
  })

  it("reverts and says so when saving fails", async () => {
    withPreference("off")
    vi.mocked(patchUserPreferences).mockRejectedValue(new Error("offline"))
    render(<GamePuzzleSettings />)
    const toggle = screen.getByTestId("auto-add-switch")
    expect(toggle).toHaveAttribute("aria-checked", "false")
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"))
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't save")
  })
})
