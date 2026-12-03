"use client"

import { useMemo, useState } from "react"

import { formatEval, type ReviewPly } from "@/lib/game-review/review"

interface EvalGraphProps {
  plies: ReviewPly[]
  currentPly: number
  keyMomentPlies: number[]
  onSelect: (ply: number) => void
  label: string
}

const WIDTH = 600
const HEIGHT = 120

/** White win-probability curve; click or use the keyboard to jump to a ply. */
export function EvalGraph({ plies, currentPly, keyMomentPlies, onSelect, label }: EvalGraphProps) {
  const [hover, setHover] = useState<number | null>(null)
  const count = plies.length
  const x = (ply: number) => (count <= 1 ? 0 : ((ply - 1) / (count - 1)) * WIDTH)
  const y = (whiteWin: number) => HEIGHT - (whiteWin / 100) * HEIGHT

  const area = useMemo(() => {
    if (count === 0) return ""
    const points = plies.map((p) => `${x(p.ply).toFixed(1)},${y(p.white_win).toFixed(1)}`)
    return `M0,${HEIGHT} L${points.join(" L")} L${WIDTH},${HEIGHT} Z`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plies, count])

  if (count === 0) return null
  const hovered = hover !== null ? plies[hover - 1] : undefined
  const currentPoint = currentPly > 0 ? plies[currentPly - 1] : undefined
  const describe = (p: ReviewPly) => `${p.move_number}${p.color === "w" ? "." : "…"} ${p.san} · ${formatEval(p.eval)}`
  const pickFromPointer = (clientX: number, rect: DOMRect) => {
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return Math.round(ratio * (count - 1)) + 1
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={currentPly}
        aria-valuetext={currentPoint ? describe(currentPoint) : undefined}
        data-testid="eval-graph"
        className="block h-24 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#38383A]"
        onMouseMove={(event) => setHover(pickFromPointer(event.clientX, event.currentTarget.getBoundingClientRect()))}
        onMouseLeave={() => setHover(null)}
        onClick={(event) => onSelect(pickFromPointer(event.clientX, event.currentTarget.getBoundingClientRect()))}
      >
        <path d={area} fill="#f1f5f9" />
        <line x1={0} x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} stroke="#94a3b8" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        {keyMomentPlies.map((ply) => {
          const point = plies[ply - 1]
          if (!point) return null
          return <line key={ply} x1={x(ply)} x2={x(ply)} y1={HEIGHT} y2={HEIGHT - 14} stroke="#f59e0b" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        })}
        {currentPly > 0 && (
          <line x1={x(currentPly)} x2={x(currentPly)} y1={0} y2={HEIGHT} stroke="#2563eb" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {hovered && (
        <div
          className="pointer-events-none absolute top-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 text-xs text-white shadow tabular-nums"
          style={{ left: `clamp(4.5rem, ${(x(hovered.ply) / WIDTH) * 100}%, calc(100% - 4.5rem))` }}
        >
          {describe(hovered)}
        </div>
      )}
    </div>
  )
}
