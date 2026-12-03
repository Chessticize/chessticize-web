"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getPuzzles } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { cn } from "@/lib/utils"

export type AnalysisView = "games" | "openings" | "puzzles"

const VIEWS: Array<{ view: AnalysisView; href: string }> = [
  { view: "games", href: "/games" },
  { view: "openings", href: "/openings" },
  { view: "puzzles", href: "/puzzles" },
]

/**
 * Mobile's Games hub, on the web: one Analysis title, the primary "practice my puzzles"
 * entry, and Games | Openings | Puzzles (n) as linkable views.
 */
export function AnalysisHubHeader({
  active,
  practice,
}: {
  active: AnalysisView
  /** The Puzzles view practices its filtered set instead of all puzzles. */
  practice?: { href: string; label: string; count: number | null }
}) {
  const { t, formatNumber } = useI18n()
  const { user } = useUserContext()
  // null while loading; undefined when the count could not be read.
  const [puzzleCount, setPuzzleCount] = useState<number | null | undefined>(null)

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    getPuzzles({ limit: 1 })
      .then((response) => {
        if (!cancelled) setPuzzleCount(response.total_count)
      })
      .catch(() => {
        if (!cancelled) setPuzzleCount(undefined)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const known = typeof puzzleCount === "number"
  const action = practice ?? {
    href: "/puzzles/practice",
    label: known ? t("puzzles.practiceAll", { count: formatNumber(puzzleCount) }) : t("openings.puzzles.practice"),
    count: puzzleCount ?? null,
  }

  return (
    <div className="mb-4 space-y-3" data-testid="analysis-hub-header">
      <div className="flex flex-col gap-3 sm:min-h-11 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">{t("tabs.games")}</h1>
        </div>
        {/* Nothing to practice yet (no puzzles, or none match): no dead primary button. */}
        {user?.id && active !== "openings" && action.count !== 0 && (
          <Button asChild size="lg" className="w-full bg-blue-600 text-white hover:bg-blue-700 sm:w-auto">
            <Link href={action.href} data-testid="analysis-practice">
              <Play className="mr-2 h-4 w-4" />
              {action.label}
            </Link>
          </Button>
        )}
      </div>

      <nav aria-label={t("hub.viewA11y")} className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-[#2C2C2E]" data-testid="analysis-views">
        {VIEWS.map(({ view, href }) => {
          const selected = view === active
          const label =
            view === "games" ? t("hub.games") : view === "openings" ? t("hub.openings") : known ? t("hub.puzzles", { count: formatNumber(puzzleCount) }) : t("hub.puzzlesPlain")
          return (
            <Link
              key={view}
              href={href}
              aria-current={selected ? "page" : undefined}
              data-testid={`analysis-view-${view}`}
              className={cn(
                "flex min-h-9 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                selected
                  ? "bg-white text-slate-900 shadow-sm dark:bg-[#636366] dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-[#AEAEB2] dark:hover:text-white",
              )}
            >
              <span className="truncate">{label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
