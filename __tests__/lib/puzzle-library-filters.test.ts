import { describe, expect, it } from "vitest"

import {
  EMPTY_PUZZLE_LIBRARY_FILTERS,
  countActiveFilters,
  nextDifficultySort,
  parsePuzzleLibraryFilters,
  puzzleLibraryFiltersToParams,
  puzzleLibraryFiltersToSearch,
  quickViewOf,
  withQuickView,
} from "@/lib/puzzle-library-filters"

describe("puzzle library filters", () => {
  it("round-trips through the URL query string", () => {
    const filters = {
      ...EMPTY_PUZZLE_LIBRARY_FILTERS,
      platform: "lichess.org",
      timeClass: "blitz",
      phaseTag: "opening" as const,
      minDifficulty: "1200",
      maxDifficulty: "1800",
      sort: "difficulty_desc" as const,
    }
    const search = puzzleLibraryFiltersToSearch(filters)
    expect(search).toBe("?platform=lichess.org&time_class=blitz&phase_tag=opening&min_difficulty=1200&max_difficulty=1800&sort=difficulty_desc")
    expect(parsePuzzleLibraryFilters(search)).toEqual(filters)
  })

  it("drops invalid URL values", () => {
    const parsed = parsePuzzleLibraryFilters("?time_class=hyper&phase_tag=late&min_difficulty=-5&max_difficulty=abc&sort=random&recommended=yes")
    expect(parsed).toEqual(EMPTY_PUZZLE_LIBRARY_FILTERS)
    expect(puzzleLibraryFiltersToSearch(EMPTY_PUZZLE_LIBRARY_FILTERS)).toBe("")
  })

  it("maps to API parameters, omitting unset core-field filters", () => {
    expect(puzzleLibraryFiltersToParams({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, recommended: true, minDifficulty: "1500" })).toMatchObject({
      recommended: true,
      min_difficulty: 1500,
    })
    const plain = puzzleLibraryFiltersToParams(EMPTY_PUZZLE_LIBRARY_FILTERS)
    expect(plain).not.toHaveProperty("phase_tag")
    expect(plain).not.toHaveProperty("recommended")
    expect(plain).not.toHaveProperty("sort")
  })

  it("switches quick views exclusively", () => {
    const opening = withQuickView({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, recommended: true }, "opening")
    expect(quickViewOf(opening)).toBe("opening")
    expect(opening.recommended).toBe(false)
    expect(quickViewOf(withQuickView(opening, "recommended"))).toBe("recommended")
    expect(quickViewOf(withQuickView(opening, "all"))).toBe("all")
  })

  it("cycles the difficulty sort and counts form filters", () => {
    expect(nextDifficultySort("")).toBe("difficulty_desc")
    expect(nextDifficultySort("difficulty_desc")).toBe("difficulty_asc")
    expect(nextDifficultySort("difficulty_asc")).toBe("")
    expect(countActiveFilters({ ...EMPTY_PUZZLE_LIBRARY_FILTERS, tag: "fork", maxDifficulty: "1600", phaseTag: "opening" })).toBe(2)
  })
})

describe("puzzle library URL edge cases", () => {
  it("keeps quick views exclusive when a URL carries both", async () => {
    const { parsePuzzleLibraryFilters, quickViewOf } = await import("@/lib/puzzle-library-filters")
    const parsed = parsePuzzleLibraryFilters("?phase_tag=opening&recommended=true")
    expect(parsed.recommended).toBe(false)
    expect(quickViewOf(parsed)).toBe("opening")
  })

  it("restores the page offset aligned to the page size", async () => {
    const { parsePuzzleLibraryOffset, withOffset } = await import("@/lib/puzzle-library-filters")
    expect(parsePuzzleLibraryOffset("?offset=45", 20)).toBe(40)
    expect(parsePuzzleLibraryOffset("?offset=-3", 20)).toBe(0)
    expect(withOffset("?sort=difficulty_desc", 40)).toBe("?sort=difficulty_desc&offset=40")
    expect(withOffset("", 20)).toBe("?offset=20")
    expect(withOffset("?a=1", 0)).toBe("?a=1")
  })
})
