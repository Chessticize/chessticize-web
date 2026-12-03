"use client"

import { useEffect, useRef } from "react"

import { CLASSIFICATION_BADGE, classificationGlyph, type GamePosition, type ReviewPly } from "@/lib/game-review/review"

interface MoveListProps {
  positions: GamePosition[]
  reviewByPly: Map<number, ReviewPly>
  currentPly: number
  onSelect: (ply: number) => void
  label: string
  /** Spoken name of a classification, e.g. "Mistake". */
  classificationLabel?: (classification: string) => string
}

/** Two-column move list (White / Black) with classification glyphs. */
export function MoveList({ positions, reviewByPly, currentPly, onSelect, label, classificationLabel }: MoveListProps) {
  const containerRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    // Scroll only the list itself, never the page (the list sits below the board on mobile).
    const container = containerRef.current
    const active = container?.querySelector<HTMLElement>(`[data-ply="${currentPly}"]`)
    if (!container || !active) return
    const top = active.offsetTop // the list is position: relative, so this is list-relative
    if (top < container.scrollTop) container.scrollTop = top
    else if (top + active.offsetHeight > container.scrollTop + container.clientHeight) container.scrollTop = top + active.offsetHeight - container.clientHeight
  }, [currentPly])

  const rows: Array<{ number: number; white?: GamePosition; black?: GamePosition }> = []
  for (const position of positions.slice(1)) {
    const number = Math.ceil(position.ply / 2)
    const row = rows[rows.length - 1]?.number === number ? rows[rows.length - 1] : rows[rows.push({ number }) - 1]
    if (position.color === "w") row.white = position
    else row.black = position
  }

  const cell = (position: GamePosition | undefined) => {
    if (!position) return <span />
    const classification = reviewByPly.get(position.ply)?.classification ?? ""
    const glyph = classificationGlyph(classification)
    const active = position.ply === currentPly
    return (
      <button
        type="button"
        data-ply={position.ply}
        aria-label={glyph && classificationLabel ? `${position.san}, ${classificationLabel(classification)}` : undefined}
        aria-current={active ? "step" : undefined}
        onClick={() => onSelect(position.ply)}
        className={`flex items-center rounded px-1.5 py-0.5 text-left font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          active ? "bg-blue-600 text-white" : "text-slate-800 hover:bg-slate-100 dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
        }`}
      >
        {position.san}
        {glyph && <GlyphPill glyph={glyph} color={CLASSIFICATION_BADGE[classification]?.color} />}
      </button>
    )
  }

  return (
    <ol ref={containerRef} aria-label={label} className="relative max-h-72 overflow-y-auto pr-1 lg:max-h-[360px]">
      {rows.map((row) => (
        <li key={row.number} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 py-0.5">
          <span className="text-right text-xs tabular-nums text-slate-400">{row.number}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </li>
      ))}
    </ol>
  )
}

/** Mobile's classification pill: white glyph on the classification color. */
export function GlyphPill({ glyph, color, className = "" }: { glyph: string; color?: string; className?: string }) {
  return (
    <span
      className={`ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-sans text-[10px] font-bold leading-none text-white ring-1 ring-white/90 ${className}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {glyph}
    </span>
  )
}
