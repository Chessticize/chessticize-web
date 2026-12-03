import { describe, expect, it } from "vitest"

import { clampPly, classificationGlyph, criticalPlies, formatEval, nextKeyMoment, parseReviewDocument, positionsFromPgn } from "@/lib/game-review/review"

const PGN = `[Event "Test"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 1-0`

describe("single-game review helpers", () => {
  it("replays a PGN into positions with SAN and UCI", () => {
    const positions = positionsFromPgn(PGN)!
    expect(positions).toHaveLength(9)
    expect(positions[0].fen.startsWith("rnbqkbnr/pppppppp")).toBe(true)
    expect(positions[1]).toMatchObject({ ply: 1, san: "e4", uci: "e2e4", color: "w" })
    expect(positions[8]).toMatchObject({ ply: 8, san: "dxc6", uci: "d7c6", color: "b" })
    expect(positionsFromPgn("1. e4 e5 2. Qxf7??")).toBeNull()
  })

  it("parses only schema 1 review documents", () => {
    expect(parseReviewDocument({ schema: 2, plies: [] })).toBeNull()
    expect(parseReviewDocument(null)).toBeNull()
    const doc = parseReviewDocument({ schema: 1, plies: [], white_accuracy: 80 })!
    expect(doc.white_accuracy).toBe(80)
    expect(doc.key_moment_plies).toEqual([])
  })

  it("formats evaluations from White's point of view", () => {
    expect(formatEval({ cp: 140 })).toBe("+1.4")
    expect(formatEval({ cp: -35 })).toBe("−0.3")
    expect(formatEval({ cp: 2 })).toBe("0.0")
    expect(formatEval({ mate: 3 })).toBe("#3")
    expect(formatEval({ mate: -2 })).toBe("#−2")
  })

  it("maps classifications to glyphs and navigates key moments", () => {
    expect(classificationGlyph("blunder")).toBe("??")
    expect(classificationGlyph("mistake")).toBe("?")
    expect(classificationGlyph("inaccuracy")).toBe("?!")
    expect(classificationGlyph("best")).toBe("★")
    expect(classificationGlyph("missed_win")).toBe("✕")
    expect(classificationGlyph("great")).toBe("!")
    expect(classificationGlyph("good")).toBe("")
    expect(classificationGlyph("book")).toBe("")
    expect(nextKeyMoment([12, 5, 30], 5, 1)).toBe(12)
    expect(nextKeyMoment([12, 5, 30], 12, -1)).toBe(5)
    expect(nextKeyMoment([12, 5, 30], 30, 1)).toBeNull()
    expect(clampPly(99, 40)).toBe(40)
    expect(clampPly(-3, 40)).toBe(0)
    expect(clampPly(Number.NaN, 40)).toBe(0)
  })
})

describe("criticalPlies", () => {
  it("adds errors and great moves to the key moments", () => {
    const ply = (n: number, classification: string) => ({ ply: n, classification }) as never
    expect(criticalPlies([10], [ply(3, "good"), ply(5, "mistake"), ply(7, "great"), ply(9, "inaccuracy"), ply(10, "blunder")])).toEqual([5, 7, 10])
  })
})
