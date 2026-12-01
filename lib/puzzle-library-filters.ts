import type { PuzzleListParams } from "@/lib/api/library"

export type PuzzleSort = "" | "difficulty_asc" | "difficulty_desc"
export type PuzzleQuickView = "all" | "opening" | "recommended"

/** Puzzle library filters; the URL query string mirrors them so views can be shared and restored. */
export interface PuzzleLibraryFilters {
  platform: string
  username: string
  timeClass: string
  themeGroup: string
  gamePhase: string
  tag: string
  /** Core phase tag; "opening" is the app's "Opening Puzzles" view. */
  phaseTag: "" | "opening"
  recommended: boolean
  minDifficulty: string
  maxDifficulty: string
  sort: PuzzleSort
}

export const EMPTY_PUZZLE_LIBRARY_FILTERS: PuzzleLibraryFilters = {
  platform: "",
  username: "",
  timeClass: "",
  themeGroup: "",
  gamePhase: "",
  tag: "",
  phaseTag: "",
  recommended: false,
  minDifficulty: "",
  maxDifficulty: "",
  sort: "",
}

const TIME_CLASSES = ["rapid", "blitz", "bullet", "classical", "daily"]

function difficultyValue(raw: string | null): string {
  if (!raw) return ""
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) && value >= 0 && value <= 4000 ? String(value) : ""
}

export function parsePuzzleLibraryFilters(search: string): PuzzleLibraryFilters {
  const params = new URLSearchParams(search)
  const timeClass = params.get("time_class") || ""
  const sort = params.get("sort") || ""
  return {
    platform: params.get("platform") || "",
    username: params.get("username") || "",
    timeClass: TIME_CLASSES.includes(timeClass) ? timeClass : "",
    themeGroup: params.get("theme_groups") || "",
    gamePhase: params.get("game_phase") || "",
    tag: (params.get("tags") || "").trim(),
    phaseTag: params.get("phase_tag") === "opening" ? "opening" : "",
    // Quick views are exclusive; the Opening view wins if a URL carries both.
    recommended: params.get("phase_tag") !== "opening" && params.get("recommended") === "true",
    minDifficulty: difficultyValue(params.get("min_difficulty")),
    maxDifficulty: difficultyValue(params.get("max_difficulty")),
    sort: sort === "difficulty_asc" || sort === "difficulty_desc" ? sort : "",
  }
}

/** Query string for the page URL (empty values omitted, stable key order). */
export function puzzleLibraryFiltersToSearch(filters: PuzzleLibraryFilters): string {
  const params = new URLSearchParams()
  const set = (key: string, value: string) => {
    if (value) params.set(key, value)
  }
  set("platform", filters.platform)
  set("username", filters.username)
  set("time_class", filters.timeClass)
  set("theme_groups", filters.themeGroup)
  set("game_phase", filters.gamePhase)
  set("tags", filters.tag)
  set("phase_tag", filters.phaseTag)
  if (filters.recommended) params.set("recommended", "true")
  set("min_difficulty", filters.minDifficulty)
  set("max_difficulty", filters.maxDifficulty)
  set("sort", filters.sort)
  const search = params.toString()
  return search ? `?${search}` : ""
}

export function puzzleLibraryFiltersToParams(filters: PuzzleLibraryFilters): PuzzleListParams {
  const min = filters.minDifficulty ? Number(filters.minDifficulty) : undefined
  const max = filters.maxDifficulty ? Number(filters.maxDifficulty) : undefined
  return {
    platform: filters.platform,
    username: filters.username,
    ...(filters.timeClass ? { time_class: filters.timeClass } : {}),
    theme_groups: filters.themeGroup,
    game_phase: filters.gamePhase,
    tags: filters.tag,
    ...(filters.phaseTag ? { phase_tag: filters.phaseTag } : {}),
    ...(filters.recommended ? { recommended: true } : {}),
    ...(min !== undefined ? { min_difficulty: min } : {}),
    ...(max !== undefined ? { max_difficulty: max } : {}),
    ...(filters.sort ? { sort: filters.sort } : {}),
  }
}

export function quickViewOf(filters: PuzzleLibraryFilters): PuzzleQuickView {
  if (filters.phaseTag === "opening") return "opening"
  if (filters.recommended) return "recommended"
  return "all"
}

export function withQuickView(filters: PuzzleLibraryFilters, view: PuzzleQuickView): PuzzleLibraryFilters {
  return { ...filters, phaseTag: view === "opening" ? "opening" : "", recommended: view === "recommended" }
}

/** Page offset from the URL (`?offset=`), so Back from a puzzle returns to the same page. */
export function parsePuzzleLibraryOffset(search: string, pageSize: number): number {
  const value = Number.parseInt(new URLSearchParams(search).get("offset") || "", 10)
  return Number.isFinite(value) && value > 0 ? Math.floor(value / pageSize) * pageSize : 0
}

export function withOffset(search: string, offset: number): string {
  if (offset <= 0) return search
  return `${search}${search ? "&" : "?"}offset=${offset}`
}

/** Difficulty column header click: newest → hardest first → easiest first → newest. */
export function nextDifficultySort(sort: PuzzleSort): PuzzleSort {
  if (sort === "") return "difficulty_desc"
  if (sort === "difficulty_desc") return "difficulty_asc"
  return ""
}

export function countActiveFilters(filters: PuzzleLibraryFilters): number {
  return [
    filters.platform,
    filters.username,
    filters.timeClass,
    filters.themeGroup,
    filters.gamePhase,
    filters.tag,
    filters.minDifficulty,
    filters.maxDifficulty,
  ].filter(Boolean).length
}
