"use client"

import { useCallback, useEffect, useState } from 'react'

import { syncUserPreferencesInBackground } from '@/lib/api/preferences'
import {
  DEFAULT_PIECE_SET_ID,
  PIECE_SET_CHANGE_EVENT,
  PIECE_SET_STORAGE_KEY,
  preloadPieceSet,
  readStoredPieceSet,
  savePieceSet,
  type PieceSetId,
} from '@/lib/chess/piece-sets'

export function usePieceSet(): { pieceSet: PieceSetId; setPieceSet: (id: PieceSetId) => void } {
  const [pieceSet, setState] = useState<PieceSetId>(DEFAULT_PIECE_SET_ID)

  useEffect(() => {
    preloadPieceSet(pieceSet)
  }, [pieceSet])

  useEffect(() => {
    setState(readStoredPieceSet())
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<PieceSetId>).detail
      setState(detail ?? readStoredPieceSet())
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === PIECE_SET_STORAGE_KEY) setState(readStoredPieceSet())
    }
    window.addEventListener(PIECE_SET_CHANGE_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(PIECE_SET_CHANGE_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setPieceSet = useCallback((id: PieceSetId) => {
    const saved = savePieceSet(id)
    setState(saved)
    syncUserPreferencesInBackground({ piece_set: saved })
  }, [])

  return { pieceSet, setPieceSet }
}
