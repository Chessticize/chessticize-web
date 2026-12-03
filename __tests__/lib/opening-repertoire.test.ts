import { describe, expect, it } from "vitest"

import fixture from "../../e2e/fixtures/opening-repertoire.json"
import {
  findingsForSection,
  formatMoveLine,
  formatUserEval,
  parseCanonicalLine,
  parseRepertoireSnapshot,
  walkLine,
} from "@/lib/openings/repertoire"

const snapshot = parseRepertoireSnapshot(fixture)!

describe("opening repertoire helpers", () => {
  it("parses a core snapshot and rejects other schemas", () => {
    expect(snapshot.trees.white.totalGames).toBe(8)
    expect(parseRepertoireSnapshot({ schema: 2 })).toBeNull()
    expect(parseRepertoireSnapshot(null)).toBeNull()
  })

  it("round-trips canonical lines", () => {
    expect(parseCanonicalLine("1. d4 d5 2. Nc3")).toEqual(["d4", "d5", "Nc3"])
    expect(parseCanonicalLine("(start)")).toEqual([])
    expect(formatMoveLine(["d4", "d5", "Nc3"])).toBe("1. d4 d5 2. Nc3")
  })

  it("walks the tree by SAN and stops at moves it doesn't have", () => {
    const steps = walkLine(snapshot.trees.white, ["d4", "d5", "Nc3", "e4"])
    expect(steps.map((s) => s.edge?.san ?? null)).toEqual([null, "d4", "d5", "Nc3"])
    expect(steps[3]!.node.canonicalLine).toBe("1. d4 d5 2. Nc3")
  })

  it("formats evals from the user's side", () => {
    expect(formatUserEval({ kind: "cp", whiteCentipawns: 140, sideToMoveCentipawns: 140 }, "white")).toBe("+1.4")
    expect(formatUserEval({ kind: "cp", whiteCentipawns: 140, sideToMoveCentipawns: 140 }, "black")).toBe("−1.4")
    expect(formatUserEval({ kind: "mate", whiteMate: -2, sideToMoveMate: 2 }, "black")).toBe("#2")
    expect(formatUserEval({ kind: "cp", whiteCentipawns: 3, sideToMoveCentipawns: 3 }, "white")).toBe("0.0")
    expect(formatUserEval(undefined, "white")).toBeNull()
  })

  it("splits practical blind spots into tactical and positional", () => {
    expect(findingsForSection(snapshot.black, "tacticalBlindSpots").map((f) => f.id)).toEqual(["blind-t1"])
    expect(findingsForSection(snapshot.black, "positionalBlindSpots").map((f) => f.id)).toEqual(["blind-p1"])
    expect(findingsForSection(snapshot.white, "positionalBlindSpots")).toEqual([])
    expect(findingsForSection(snapshot.black, "activeLeaks")[0]!.playedSan).toBe("c5")
  })
})
