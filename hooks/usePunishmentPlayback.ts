"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import type { ChessBoardRef } from "@/components/puzzle-sprint/ChessBoard"
import { playbackFenAt, type PunishmentPlayback, type PunishmentPlaybackStep } from "@/lib/chess/punishment-line"

export const PUNISHMENT_STEP_MS = 900
const FIRST_STEP_DELAY_MS = 500

export interface PunishmentPlaybackController {
  playback: PunishmentPlayback
  index: number
  playing: boolean
  atEnd: boolean
  /** The move that led to the shown position, for a persistent board highlight. */
  lastStep: PunishmentPlaybackStep | null
  goTo: (index: number) => void
  togglePlay: () => void
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Steps a board through the losing candidate and its punishment line.
 * Auto-plays when it becomes active (unless reduced motion is preferred); ←/→ step while active.
 */
export function usePunishmentPlayback(
  boardRef: RefObject<ChessBoardRef | null>,
  playback: PunishmentPlayback | null,
  active: boolean,
): PunishmentPlaybackController | null {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const indexRef = useRef(0)
  const total = playback?.steps.length ?? 0

  // Restart whenever a new line becomes active.
  useEffect(() => {
    indexRef.current = 0
    setIndex(0)
    setPlaying(!prefersReducedMotion())
  }, [playback, active])

  const goTo = useCallback(
    (next: number) => {
      if (!playback) return
      const target = Math.max(0, Math.min(total, next))
      if (target === indexRef.current) return
      // The board animates between positions itself.
      boardRef.current?.setPosition(playbackFenAt(playback, target))
      indexRef.current = target
      setIndex(target)
    },
    [boardRef, playback, total],
  )

  useEffect(() => {
    if (!active || !playback || !playing) return
    if (index >= total) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => goTo(index + 1), index === 0 ? FIRST_STEP_DELAY_MS : PUNISHMENT_STEP_MS)
    return () => clearTimeout(timer)
  }, [active, playback, playing, index, total, goTo])

  const togglePlay = useCallback(() => {
    if (!playback) return
    if (playing) {
      setPlaying(false)
      return
    }
    if (indexRef.current >= total) goTo(0)
    setPlaying(true)
  }, [goTo, playback, playing, total])

  useEffect(() => {
    if (!active || !playback) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      if (event.key === "ArrowRight") {
        setPlaying(false)
        goTo(indexRef.current + 1)
      } else if (event.key === "ArrowLeft") {
        setPlaying(false)
        goTo(indexRef.current - 1)
      } else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, playback, goTo])

  if (!playback || !active) return null
  return {
    playback,
    index,
    playing,
    atEnd: index >= total,
    lastStep: index > 0 ? playback.steps[index - 1] : null,
    goTo,
    togglePlay,
  }
}

/** Board highlight for the current playback step: red for the losing move, neutral for the line. */
export function playbackHighlight(controller: PunishmentPlaybackController | null) {
  const step = controller?.lastStep
  return step ? { move: step.uci, tone: step.kind === "blunder" ? ("loss" as const) : ("neutral" as const) } : null
}
