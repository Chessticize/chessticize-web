import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  PIECE_SET_CHANGE_EVENT,
  hydratePieceSetFromPreferences,
  normalizePieceSetId,
  pieceImageUrl,
  readStoredPieceSet,
  savePieceSet,
} from "@/lib/chess/piece-sets"

describe("piece sets", () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.cookie = "chessticize_piece_set=; Max-Age=0; Path=/"
  })

  it("normalizes unknown and mobile-only ids to the built-in Classic set", () => {
    expect(normalizePieceSetId("Merida")).toBe("merida")
    expect(normalizePieceSetId("default")).toBe("cburnett")
    expect(normalizePieceSetId("comic-sans")).toBe("cburnett")
    expect(normalizePieceSetId(undefined)).toBe("cburnett")
  })

  it("persists to storage and cookie and announces the change", () => {
    const listener = vi.fn()
    window.addEventListener(PIECE_SET_CHANGE_EVENT, listener)
    expect(savePieceSet("fantasy")).toBe("fantasy")
    expect(readStoredPieceSet()).toBe("fantasy")
    expect(document.cookie).toContain("chessticize_piece_set=fantasy")
    expect(listener).toHaveBeenCalledTimes(1)
    window.removeEventListener(PIECE_SET_CHANGE_EVENT, listener)
  })

  it("hydrates from synced preferences", () => {
    hydratePieceSetFromPreferences({ piece_set: "spatial" })
    expect(readStoredPieceSet()).toBe("spatial")
    hydratePieceSetFromPreferences({})
    expect(readStoredPieceSet()).toBe("spatial")
  })

  it("serves SVGs from public/pieces", () => {
    expect(pieceImageUrl("chessnut", "bN")).toBe("/pieces/chessnut/bN.svg")
  })
})
