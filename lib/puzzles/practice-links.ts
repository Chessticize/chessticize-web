import type { ReviewMode, V2PuzzleListItem } from "@/lib/api/library"
import { puzzleLibraryFiltersToSearch, type PuzzleLibraryFilters } from "@/lib/puzzle-library-filters"

/** The review mode a list puzzle would be added in (Arrow Duel puzzles carry their pair). */
export function listReviewMode(puzzle: Pick<V2PuzzleListItem, "puzzle_kind">): ReviewMode {
  return puzzle.puzzle_kind === "arrow_duel" ? "arrow_duel" : "regular"
}

/** Practice session URL for the given filters, starting at a list index. */
export function practiceHref(filters: PuzzleLibraryFilters, start = 0): string {
  const search = new URLSearchParams(puzzleLibraryFiltersToSearch(filters).replace(/^\?/, ""))
  search.delete("offset")
  if (start > 0) search.set("start", String(start))
  const query = search.toString()
  return `/puzzles/practice${query ? `?${query}` : ""}`
}
