import React from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import { vi } from "vitest"
import Navigation from "@/components/navigation"
import { getReviewQueueStats } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"

vi.mock("next/navigation", () => ({ usePathname: () => "/games", useRouter: () => ({ prefetch: vi.fn(), push: vi.fn() }) }))
vi.mock("@/components/i18n/language-switcher", () => ({ LanguageSwitcher: () => null }))
vi.mock("@/hooks/useUserContext", () => ({ useUserContext: vi.fn() }))
vi.mock("@/lib/api/library", () => ({ getReviewQueueStats: vi.fn() }))

describe("Navigation", () => {
  it("mirrors the app's tabs and shows the due count on Review", async () => {
    vi.mocked(useUserContext).mockReturnValue({ user: { id: "nav-user" } } as never)
    vi.mocked(getReviewQueueStats).mockResolvedValue({ total_queued: 40, due_now: 128, due_regular: 100, due_arrow_duel: 28, excluded: 0 })

    const { container } = render(<Navigation />)

    const bottom = container.querySelector("div.fixed.bottom-0") as HTMLElement
    expect(within(bottom).getAllByRole("link").map((link) => link.textContent)).toEqual(["Practice", expect.stringContaining("Review"), "Games", "History", "Settings"])
    expect(within(bottom).getByRole("link", { name: /Games/ })).toHaveAttribute("aria-current", "page")
    await waitFor(() => expect(screen.getByTestId("review-due-badge-mobile")).toHaveTextContent("99+"))
    expect(screen.getByTestId("review-due-badge-mobile")).toHaveTextContent("128 due reviews")
  })
})
