"use client"

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react"

import { useI18n } from "@/components/i18n/i18n-provider"
import type { PunishmentPlaybackController } from "@/hooks/usePunishmentPlayback"
import { cn } from "@/lib/utils"

const ICON_BUTTON =
  "inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"

/** Step-through controls for an Arrow Duel punishment line; the host owns the board. */
export function PunishmentLineControls({ controller, className, onClose }: { controller: PunishmentPlaybackController; className?: string; onClose?: () => void }) {
  const { t } = useI18n()
  const { playback, index, playing, atEnd, goTo, togglePlay } = controller
  const blunder = playback.steps[0]
  const PlayIcon = playing ? Pause : atEnd ? RotateCcw : Play
  const playLabel = playing ? t("arrowDuel.punishment.pause") : atEnd ? t("arrowDuel.punishment.replay") : t("arrowDuel.punishment.play")

  return (
    <section
      data-testid="punishment-line"
      aria-label={t("arrowDuel.punishment.title", { move: blunder.san })}
      className={cn("rounded-xl border border-slate-200 bg-white p-3 text-slate-900 dark:border-[#38383A] dark:bg-[#1C1C1E] dark:text-[#F2F2F7]", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 text-sm font-semibold">{t("arrowDuel.punishment.title", { move: blunder.san })}</h3>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-1">
          <button type="button" className={ICON_BUTTON} aria-label={t("arrowDuel.punishment.previous")} title={t("arrowDuel.punishment.previous")} disabled={index === 0} onClick={() => { if (playing) togglePlay(); goTo(index - 1) }}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className={ICON_BUTTON} aria-label={playLabel} title={playLabel} data-testid="punishment-play" onClick={togglePlay}>
            <PlayIcon className="h-4 w-4" />
          </button>
          <button type="button" className={ICON_BUTTON} aria-label={t("arrowDuel.punishment.next")} title={t("arrowDuel.punishment.next")} disabled={atEnd} onClick={() => { if (playing) togglePlay(); goTo(index + 1) }}>
            <ChevronRight className="h-4 w-4" />
          </button>
          {onClose && (
            <button type="button" className={ICON_BUTTON} aria-label={t("common.close")} title={t("common.close")} data-testid="close-why" onClick={onClose}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {index > 0 ? `${index}/${playback.steps.length} ${playback.steps[index - 1].san}` : ""}
      </p>
      <ol className="mt-2 flex flex-wrap items-center gap-2 sm:gap-1">
        {playback.steps.map((step, i) => {
          const current = i + 1 === index
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => { if (playing) togglePlay(); goTo(i + 1) }}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "min-h-9 rounded-md px-2.5 py-1.5 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:min-h-0 sm:px-1.5 sm:py-0.5",
                  current
                    ? step.kind === "blunder"
                      ? "bg-red-600 text-white"
                      : "bg-blue-600 text-white"
                    : step.kind === "blunder"
                      ? "text-red-700 hover:bg-red-50 dark:text-[#FF6961] dark:hover:bg-red-950/40"
                      : i + 1 < index || index === 0
                        ? "text-slate-800 hover:bg-slate-100 dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                        : "text-slate-500 hover:bg-slate-100 dark:text-[#AEAEB2] dark:hover:bg-[#2C2C2E]",
                )}
              >
                {step.san}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
