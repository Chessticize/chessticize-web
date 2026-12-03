import { Chess } from "chess.js"
import { getGlobalStockfishEngine } from "@/hooks/useStockfish"

export interface RefutationOptions {
  depth?: number
  maxPlies?: number
  timeoutMs?: number
}

/**
 * Asks the shared browser Stockfish for the best line after a losing move. Resolves with the
 * engine's principal variation (UCI, at most `maxPlies`), or an empty array when the engine
 * can't answer in time or the position is over.
 */
export async function computeRefutationLine(fenAfterBlunder: string, options: RefutationOptions = {}): Promise<string[]> {
  const { depth = 14, maxPlies = 6, timeoutMs = 8000 } = options
  try {
    const game = new Chess(fenAfterBlunder)
    if (game.isGameOver()) return []
  } catch {
    return []
  }

  const engine = await getGlobalStockfishEngine()
  return new Promise<string[]>((resolve) => {
    const previous = engine.listen
    let ready = false
    let pv: string[] = []
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      engine.listen = previous ?? null
      resolve(pv.slice(0, maxPlies))
    }
    const timer = setTimeout(() => {
      engine.uci("stop")
      finish()
    }, timeoutMs)

    engine.listen = (line: string) => {
      if (!ready) {
        // Ignore output from any earlier search until the engine confirms it stopped.
        if (line.startsWith("readyok")) {
          ready = true
          engine.uci(`position fen ${fenAfterBlunder}`)
          engine.uci(`go depth ${depth}`)
        }
        return
      }
      if (line.startsWith("info") && !/\bmultipv (?!1\b)\d+/.test(line)) {
        const match = line.match(/\bpv (.+)$/)
        if (match) pv = match[1].trim().split(/\s+/)
      } else if (line.startsWith("bestmove")) {
        if (pv.length === 0) {
          const best = line.split(/\s+/)[1]
          if (best && best !== "(none)") pv = [best]
        }
        finish()
      }
    }
    engine.uci("stop")
    engine.uci("isready")
  })
}
