import type { UserPreferences } from '@/lib/api/preferences'

/**
 * Piece sets shared with Chessticize Mobile (lichess-org/lila @ 47948db, see THIRD_PARTY_NOTICES.md).
 * `cburnett` is also the web's built-in react-chessboard set, so it renders without custom pieces.
 */
export const PIECE_SET_IDS = ['cburnett', 'merida', 'chessnut', 'spatial', 'fantasy'] as const
export type PieceSetId = (typeof PIECE_SET_IDS)[number]

export const DEFAULT_PIECE_SET_ID: PieceSetId = 'cburnett'
export const PIECE_SET_STORAGE_KEY = 'chessticize_piece_set'
export const PIECE_SET_COOKIE = 'chessticize_piece_set'
export const PIECE_SET_CHANGE_EVENT = 'chessticize-piece-set-change'

/** Proper names; only Classic is translated. */
export const PIECE_SET_NAMES: Record<Exclude<PieceSetId, 'cburnett'>, string> = {
  merida: 'Merida',
  chessnut: 'Chessnut',
  spatial: 'Spatial',
  fantasy: 'Fantasy',
}

export const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'] as const
export type PieceCode = (typeof PIECE_CODES)[number]

export function pieceImageUrl(set: PieceSetId, piece: PieceCode): string {
  return `/pieces/${set}/${piece}.svg`
}

/** Mobile's own "default" sprite has no web equivalent; it maps to the built-in Classic set. */
export function normalizePieceSetId(input?: string | null): PieceSetId {
  const value = input?.trim().toLowerCase()
  return (PIECE_SET_IDS as readonly string[]).includes(value ?? '') ? (value as PieceSetId) : DEFAULT_PIECE_SET_ID
}

function readCookie(name: string): string | null {
  try {
    const match = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`))
    return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null
  } catch {
    return null
  }
}

const preloaded = new Set<PieceSetId>()

/** Warm the browser cache so switching sets (or the first board paint) doesn't show empty squares. */
export function preloadPieceSet(set: PieceSetId): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined' || preloaded.has(set)) return
  preloaded.add(set)
  for (const code of PIECE_CODES) {
    const image = new Image()
    image.src = pieceImageUrl(set, code)
  }
}

export function readStoredPieceSet(): PieceSetId {
  if (typeof window === 'undefined') return DEFAULT_PIECE_SET_ID
  try {
    const stored = window.localStorage.getItem(PIECE_SET_STORAGE_KEY)
    if (stored) return normalizePieceSetId(stored)
  } catch {
    // Restricted storage: fall back to the cookie.
  }
  return normalizePieceSetId(readCookie(PIECE_SET_COOKIE))
}

export function savePieceSet(id: PieceSetId): PieceSetId {
  const normalized = normalizePieceSetId(id)
  if (typeof window === 'undefined') return normalized
  try {
    window.localStorage.setItem(PIECE_SET_STORAGE_KEY, normalized)
  } catch {
    // Ignore storage write errors.
  }
  try {
    document.cookie = `${PIECE_SET_COOKIE}=${encodeURIComponent(normalized)}; Path=/; Max-Age=31536000; SameSite=Lax`
  } catch {
    // Ignore cookie write errors.
  }
  window.dispatchEvent(new CustomEvent<PieceSetId>(PIECE_SET_CHANGE_EVENT, { detail: normalized }))
  return normalized
}

export function hydratePieceSetFromPreferences(prefs?: UserPreferences | null): void {
  if (!prefs?.piece_set) return
  savePieceSet(normalizePieceSetId(prefs.piece_set))
}
