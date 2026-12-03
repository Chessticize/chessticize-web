import { describe, expect, it, vi } from "vitest"

type Listener = ((line: string) => void) | null
const engine: { uci: (cmd: string) => void; listen: Listener; sent: string[]; script: (cmd: string) => string[] } = {
  sent: [],
  listen: null,
  script: () => [],
  uci(cmd: string) {
    this.sent.push(cmd)
    for (const out of this.script(cmd)) queueMicrotask(() => this.listen?.(out))
  },
}

vi.mock("@/hooks/useStockfish", () => ({ getGlobalStockfishEngine: async () => engine }))

import { computeRefutationLine } from "@/lib/chess/refutation-line"

// After 3...Nf6?? White mates with Qxf7#.
const AFTER_BLUNDER = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"

describe("computeRefutationLine", () => {
  it("returns the multipv-1 line once the engine reports bestmove, ignoring stale output", async () => {
    engine.sent = []
    const previous = vi.fn()
    engine.listen = previous
    engine.script = (cmd) => {
      if (cmd === "stop") return ["info depth 20 multipv 1 pv a2a3"] // stale search
      if (cmd === "isready") return ["readyok"]
      if (cmd.startsWith("go")) {
        return [
          "info depth 5 multipv 1 score mate 1 pv h5f7",
          "info depth 5 multipv 2 score cp 300 pv c4f7 e8f7 h5f5",
          "info depth 6 multipv 1 score mate 1 pv h5f7 e8e7 f7e7 a7a6 b2b3 a6a5 c2c3",
          "bestmove h5f7",
        ]
      }
      return []
    }

    const line = await computeRefutationLine(AFTER_BLUNDER, { maxPlies: 4 })

    expect(line).toEqual(["h5f7", "e8e7", "f7e7", "a7a6"])
    expect(engine.sent).toContain(`position fen ${AFTER_BLUNDER}`)
    expect(engine.sent).toContain("go depth 14")
    // The previous listener is restored.
    expect(engine.listen).toBe(previous)
  })

  it("gives up after the timeout and skips finished games", async () => {
    engine.script = (cmd) => (cmd === "isready" ? ["readyok"] : [])
    await expect(computeRefutationLine(AFTER_BLUNDER, { timeoutMs: 20 })).resolves.toEqual([])
    engine.sent = []
    // Fool's mate: White is already mated.
    await expect(computeRefutationLine("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")).resolves.toEqual([])
    expect(engine.sent).toEqual([])
  })
})
