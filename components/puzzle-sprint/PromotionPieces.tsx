"use client"

import React, { useEffect } from "react"
import { X } from "lucide-react"
import { useI18n } from "@/components/i18n/i18n-provider"
import type { TranslationKey } from "@/lib/i18n"
import { usePieceSet } from "@/hooks/usePieceSet"
import { useBoardTheme } from "@/hooks/useBoardTheme"
import { pieceImageUrl, type PieceCode } from "@/lib/chess/piece-sets"

export type PromotionPieceSymbol = "q" | "r" | "b" | "n"

const PIECE_LABEL_KEYS: Record<PromotionPieceSymbol, TranslationKey> = {
  q: "promotion.queen",
  r: "promotion.rook",
  b: "promotion.bishop",
  n: "promotion.knight",
}

/**
 * The active piece set's own piece on a light board square, so the picker matches the board
 * and dark pieces stay readable on dark surfaces.
 */
export function PromotionPieceSvg({
  color,
  piece,
  className = "w-10 h-10 sm:w-12 sm:h-12",
}: {
  color: "w" | "b"
  piece: PromotionPieceSymbol
  className?: string
}) {
  const { pieceSet } = usePieceSet()
  const { boardTheme } = useBoardTheme()
  const code = `${color}${piece.toUpperCase()}` as PieceCode
  return (
    <span className="inline-flex rounded-md p-0.5" style={{ backgroundColor: boardTheme.lightSquare }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pieceImageUrl(pieceSet, code)} alt="" className={className} draggable={false} data-piece-set={pieceSet} />
    </span>
  )
}

export function PromotionPickerOverlay({
  color,
  pieces = ["q", "r", "b", "n"],
  title,
  onSelect,
  onCancel,
}: {
  color: "w" | "b"
  pieces?: PromotionPieceSymbol[]
  title?: string
  onSelect: (piece: PromotionPieceSymbol) => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  const resolvedTitle = title ?? t("promotion.promoteTo")
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onCancel])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose promotion piece"
      data-testid="promotion-picker"
      onClick={onCancel}
      className="absolute inset-0 z-30 flex items-center justify-center rounded-lg bg-slate-950/45 backdrop-blur-[1.5px] p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[300px] rounded-2xl border border-slate-200 dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] p-3.5 shadow-xl"
      >
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
            {resolvedTitle}
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t("common.cancel")}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-[#8E8E93] dark:hover:bg-[#2C2C2E] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`grid gap-2 ${
            pieces.length === 2 ? "grid-cols-2" : "grid-cols-4"
          }`}
        >
          {pieces.map((piece) => {
            const label = t(PIECE_LABEL_KEYS[piece])
            return (
              <button
                key={piece}
                type="button"
                data-testid={`promotion-option-${piece}`}
                aria-label={`${t("promotion.promoteTo")} ${label}`}
                onClick={() => onSelect(piece)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-[#38383A] bg-slate-50 dark:bg-[#262628] py-2.5 px-1.5 hover:border-blue-400 dark:hover:border-[#4DA3FF] hover:bg-blue-50 dark:hover:bg-[#0B2A4D]/60 active:scale-95 transition-all touch-manipulation"
              >
                <PromotionPieceSvg color={color} piece={piece} className="w-9 h-9 sm:w-11 sm:h-11" />
                <span className="text-[11px] font-medium text-slate-700 dark:text-[#D1D1D6]">
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
