import { describe, expect, it } from "vitest"

import { buildPunishmentPlayback, playbackFenAt } from "@/lib/chess/punishment-line"

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 — Black to move; g6 holds, Nf6?? allows Qxf7#.
const FEN = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3"

describe("buildPunishmentPlayback", () => {
  it("replays the losing candidate and the punishment line with SAN", () => {
    const playback = buildPunishmentPlayback(FEN, "g8f6", ["h5f7"])
    expect(playback?.steps.map((s) => [s.san, s.kind])).toEqual([
      ["Nf6", "blunder"],
      ["Qxf7#", "reply"],
    ])
    expect(playbackFenAt(playback!, 0)).toBe(FEN)
    expect(playbackFenAt(playback!, 2)).toContain("r1bqkb1r/pppp1Qpp/2n2n2")
  })

  it("stops at the first illegal move and needs at least one reply", () => {
    expect(buildPunishmentPlayback(FEN, "g8f6", ["h5f7", "e8e7"])?.steps).toHaveLength(2)
    expect(buildPunishmentPlayback(FEN, "g8f6", ["a1a8"])).toBeNull()
    expect(buildPunishmentPlayback(FEN, "g8f6", [])).toBeNull()
    expect(buildPunishmentPlayback(FEN, undefined, ["h5f7"])).toBeNull()
    expect(buildPunishmentPlayback("not a fen", "g8f6", ["h5f7"])).toBeNull()
  })
})
