"use client"

import { HelpPopover } from "@/components/help/HelpPopover"
import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ChevronFirst, ChevronLeft, Gamepad2, Loader2, Puzzle } from "lucide-react"

import Navigation from "@/components/navigation"
import Footer from "@/components/footer"
import { MobileContainer, MobileLayout } from "@/components/ui/mobile-layout"
import { AnalysisHubHeader } from "@/components/analysis/AnalysisHubHeader"
import { Button } from "@/components/ui/button"
import { ChessBoard } from "@/components/puzzle-sprint/ChessBoard"
import { useI18n } from "@/components/i18n/i18n-provider"
import { getOpeningRepertoire, type V2OpeningRepertoireResponse } from "@/lib/api/library"
import type { TranslationKey } from "@/lib/i18n"
import {
  FINDING_SECTIONS,
  MIN_REPERTOIRE_GAMES,
  findingsForSection,
  formatMoveLine,
  formatUserEval,
  parseCanonicalLine,
  parseRepertoireSnapshot,
  sharePct,
  walkLine,
  type FindingSection,
  type RepertoireColor,
  type RepertoireFinding,
  type RepertoireSnapshot,
} from "@/lib/openings/repertoire"
import { PositionPuzzleActions } from "@/components/openings/PositionPuzzleActions"
import { useUserContext } from "@/hooks/useUserContext"
import { cn } from "@/lib/utils"

const CARD = "rounded-2xl border border-slate-200 dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] p-4 shadow-sm"
const OUTLINE_BUTTON =
  "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:bg-[#262628] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
const MAX_FINDINGS_SHOWN = 5

const SECTION_TITLE: Record<FindingSection, TranslationKey> = {
  activeLeaks: "openings.section.activeLeaks",
  tacticalBlindSpots: "openings.section.tacticalBlindSpots",
  positionalBlindSpots: "openings.section.positionalBlindSpots",
  workingTraps: "openings.section.watchlist",
  coreStrengths: "openings.section.strengths",
  resolvedHabits: "openings.section.fixedHabits",
}

const SECTION_GUIDE: Record<FindingSection, TranslationKey> = {
  activeLeaks: "openings.studyGuide.activeLeaks",
  tacticalBlindSpots: "openings.studyGuide.tacticalBlindSpots",
  positionalBlindSpots: "openings.studyGuide.positionalBlindSpots",
  workingTraps: "openings.studyGuide.watchlist",
  coreStrengths: "openings.studyGuide.strengths",
  resolvedHabits: "openings.studyGuide.fixedHabits",
}

// "How Openings works" (mobile parity): each section and what lands in it.
const OPENINGS_HELP: Array<{ label: TranslationKey; description: TranslationKey }> = [
  { label: "openings.section.activeLeaks", description: "openings.help.desc.activeLeaks" },
  { label: "openings.section.tacticalBlindSpots", description: "openings.help.desc.tacticalBlindSpots" },
  { label: "openings.section.positionalBlindSpots", description: "openings.help.desc.positionalBlindSpots" },
  { label: "openings.section.watchlist", description: "openings.help.desc.watchlist" },
  { label: "openings.section.strengths", description: "openings.help.desc.strengths" },
  { label: "openings.section.fixedHabits", description: "openings.help.desc.fixedHabits" },
]

const SECTION_ACCENT: Record<FindingSection, string> = {
  activeLeaks: "bg-red-500",
  tacticalBlindSpots: "bg-orange-500",
  positionalBlindSpots: "bg-amber-500",
  workingTraps: "bg-slate-400",
  coreStrengths: "bg-emerald-500",
  resolvedHabits: "bg-teal-500",
}

function readUrlState(): { color: RepertoireColor | null; line: string[] } {
  const params = new URLSearchParams(window.location.search)
  const color = params.get("color")
  const line = params.get("line")
  return {
    color: color === "white" || color === "black" ? color : null,
    line: line ? line.split(",").map((san) => san.trim()).filter(Boolean) : [],
  }
}

export default function OpeningsPage() {
  const { t } = useI18n()
  const { user, isLoading: isLoadingUser, error: userError } = useUserContext()
  const [response, setResponse] = useState<V2OpeningRepertoireResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    const load = async () => {
      try {
        setIsLoading(true)
        setError(null)
        const result = await getOpeningRepertoire()
        if (!cancelled) setResponse(result)
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : t("openings.loadError"))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [user?.id, t])

  const snapshot = useMemo(() => (response?.status === "ready" ? parseRepertoireSnapshot(response.repertoire) : null), [response])

  return (
    <MobileLayout fullHeight>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0D12]">
        <Navigation />
        <MobileContainer padding="lg" className="flex-1">
          <AnalysisHubHeader active="openings" />

          {userError && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{userError}</div>}

          {isLoadingUser || (isLoading && !response) ? (
            <LoadingState label={t("openings.loading")} />
          ) : !user?.id ? (
            <EmptyState title={t("openings.signInTitle")} message={t("openings.signInMessage")} />
          ) : error ? (
            <EmptyState title={t("openings.loadError")} message={error} />
          ) : response?.status === "not_enough_games" ? (
            <EmptyState
              testId="openings-not-enough"
              title={t("openings.empty.title")}
              message={t("openings.empty.total", { min: String(response.min_games), count: String(response.game_count) })}
            />
          ) : response?.status === "pending" ? (
            <EmptyState testId="openings-pending" title={t("openings.pending.title")} message={t("openings.pending.body")} />
          ) : snapshot ? (
            <RepertoireExplorer snapshot={snapshot} />
          ) : response ? (
            <EmptyState title={t("openings.loadError")} message={t("openings.unsupported")} />
          ) : null}
        </MobileContainer>
        <Footer />
      </div>
    </MobileLayout>
  )
}

const INTERACTIVE_TARGET = 'button, a, summary, input, select, textarea, [role="radio"], [role="tab"], [contenteditable="true"]'

function OpeningsHelp() {
  const { t } = useI18n()
  return (
    <HelpPopover title={t("openings.help.title")} testId="openings-help">
      <dl className="space-y-2">
        {OPENINGS_HELP.map(({ label, description }) => (
          <div key={label}>
            <dt className="font-medium text-slate-900 dark:text-[#F2F2F7]">{t(label)}</dt>
            <dd className="text-slate-600 dark:text-[#AEAEB2]">{t(description)}</dd>
          </div>
        ))}
      </dl>
    </HelpPopover>
  )
}

function RepertoireExplorer({ snapshot }: { snapshot: RepertoireSnapshot }) {
  const { t, formatDate } = useI18n()
  const boardRef = useRef<HTMLDivElement>(null)
  const explorerRef = useRef<HTMLUListElement>(null)
  const [color, setColor] = useState<RepertoireColor>(() => {
    const fromUrl = readUrlState().color
    if (fromUrl) return fromUrl
    return snapshot.trees.white.totalGames >= snapshot.trees.black.totalGames ? "white" : "black"
  })
  const [line, setLine] = useState<string[]>(() => readUrlState().line)

  const tree = snapshot.trees[color]
  const analysis = snapshot[color]
  const steps = useMemo(() => walkLine(tree, line), [tree, line])
  const current = steps[steps.length - 1]
  const validLine = useMemo(() => steps.slice(1).map((step) => step.edge!.san), [steps])

  // Keep ?color=&line= shareable; drop moves the tree doesn't have.
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set("color", color)
    if (validLine.length > 0) url.searchParams.set("line", validLine.join(","))
    else url.searchParams.delete("line")
    if (url.toString() !== window.location.href) window.history.replaceState(window.history.state, "", url.toString())
  }, [color, validLine])

  const continuations = current?.node.moves ?? []

  // Arrow keys move through the tree when focus is on the page or in the explorer list;
  // focused buttons, links and disclosures keep their own keyboard behavior.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      const inExplorer = Boolean(target && explorerRef.current?.contains(target))
      if (target && target !== document.body && !inExplorer && target.closest(INTERACTIVE_TARGET)) return
      const rows = Array.from(explorerRef.current?.querySelectorAll<HTMLButtonElement>("[data-explorer-row]") ?? [])
      const focusedRow = inExplorer ? rows.indexOf(target as HTMLButtonElement) : -1
      if (event.key === "ArrowLeft" || (event.key === "Backspace" && !inExplorer)) {
        if (validLine.length === 0) return
        setLine(validLine.slice(0, -1))
      } else if (event.key === "ArrowRight") {
        const move = continuations[Math.max(0, focusedRow)]
        if (!move) return
        setLine([...validLine, move.san])
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (rows.length === 0) return
        const next = focusedRow < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, focusedRow + (event.key === "ArrowDown" ? 1 : -1)))
        rows[next]?.focus()
      } else if (event.key === "Home" && !inExplorer) {
        if (validLine.length === 0) return
        setLine([])
      } else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [continuations, validLine])

  // Hand focus to the board so the arrow keys keep walking the tree after a click.
  const focusBoard = () => boardRef.current?.focus({ preventScroll: true })

  const openFinding = (finding: RepertoireFinding) => {
    setLine(parseCanonicalLine(finding.canonicalLine))
    focusBoard()
    // On narrow screens the board is far above the findings: bring it back into view.
    const board = boardRef.current
    if (board && typeof board.getBoundingClientRect === "function" && board.getBoundingClientRect().top < 0) {
      board.scrollIntoView?.({ behavior: "smooth", block: "start" })
    }
  }

  if (!current) {
    return <EmptyState title={t("openings.loadError")} message={t("openings.unsupported")} />
  }

  const node = current.node
  const evalText = formatUserEval(snapshot.evals[current.fenKey]?.score, color)
  const colorLabel = color === "white" ? t("openings.color.white") : t("openings.color.black")
  const tooFew = tree.totalGames < MIN_REPERTOIRE_GAMES
  const reachedBy = current.edge?.sampleGameIds ?? []
  // Findings at this exact position draw their best (green) and played (red) moves.
  const here = FINDING_SECTIONS.flatMap((section) => findingsForSection(analysis, section)).find((f) => f.fenKey === current.fenKey)
  const arrows = here
    ? [
        ...(here.bestUci ? [{ move: here.bestUci, tone: "best" as const }] : []),
        ...(here.playedUci ? [{ move: here.playedUci, tone: "played" as const }] : []),
      ]
    : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label={t("openings.color.a11y")} className="inline-grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100 p-1 dark:border-[#38383A] dark:bg-[#262628]">
          {(["white", "black"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={color === option}
              data-testid={`openings-color-${option}`}
              onClick={() => {
                setColor(option)
                setLine([])
              }}
              className={cn(
                "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                color === option ? "bg-white text-slate-900 shadow-xs dark:bg-[#3A3A3C] dark:text-white" : "text-slate-600 hover:text-slate-900 dark:text-[#AEAEB2] dark:hover:text-white",
              )}
            >
              {option === "white" ? t("openings.color.white") : t("openings.color.black")}
              <span className="ml-1.5 tabular-nums text-xs opacity-70">{snapshot.trees[option].totalGames}</span>
            </button>
          ))}
        </div>
        <OpeningsHelp />
        <span className="ml-auto text-xs text-slate-600 dark:text-[#AEAEB2]">{t("openings.updated", { date: formatDate(snapshot.computedAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) })}</span>
      </div>

      {tooFew ? (
        <EmptyState testId="openings-color-empty" title={t("openings.empty.title")} message={t("openings.empty.body", { color: colorLabel })} />
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(240px,300px)_minmax(340px,520px)_minmax(280px,340px)] lg:items-start lg:justify-center">
          {/* Explorer (left on desktop, under the board on mobile) */}
          <section className={cn(CARD, "order-2 mx-auto w-full max-w-[520px] lg:order-none lg:sticky lg:top-4 lg:max-w-none")} aria-labelledby="openings-continuations">
            <h2 id="openings-continuations" className="mb-2 text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
              {node.isUserTurn ? t("openings.continuations.yourMoves") : t("openings.continuations.opponentReplies")}
            </h2>
            {continuations.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-[#AEAEB2]" data-testid="openings-leaf">{t("openings.continuations.empty")}</p>
            ) : (
              <>
                <div className="grid grid-cols-[1fr_3.5rem_3.5rem] gap-2 px-2 text-[11px] font-medium uppercase tracking-wide text-slate-600 dark:text-[#AEAEB2]" aria-hidden="true">
                  <span>{t("openings.column.move")}</span>
                  <span className="text-right">{t("openings.column.score")}</span>
                  <span className="text-right">{t("openings.column.eval")}</span>
                </div>
                <ul ref={explorerRef} className="mt-1 space-y-1" data-testid="openings-continuations">
                  {continuations.map((move) => {
                    const share = sharePct(move.count, node.visits)
                    const childEval = formatUserEval(snapshot.evals[move.toFenKey]?.score, color)
                    return (
                      <li key={move.uci}>
                        <button
                          type="button"
                          data-explorer-row
                          onClick={() => setLine([...validLine, move.san])}
                          aria-label={`${move.san}: ${move.count} · ${share}% · ${Math.round(move.scorePct)}%${childEval ? ` · ${childEval}` : ""}`}
                          className="grid w-full grid-cols-[1fr_3.5rem_3.5rem] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 focus-visible:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-[#2C2C2E] dark:focus-visible:bg-[#0B2A4D]/60"
                        >
                          <span className="min-w-0">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900 dark:text-[#F2F2F7]">{move.san}</span>
                              <span className="text-xs tabular-nums text-slate-600 dark:text-[#AEAEB2]">{move.count} · {share}%</span>
                            </span>
                            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-[#2C2C2E]" aria-hidden="true">
                              <span className="block h-full rounded-full bg-blue-500" style={{ width: `${share}%` }} />
                            </span>
                          </span>
                          <span className={cn("text-right tabular-nums", scoreTone(move.scorePct, tree.baselineScorePct))}>{Math.round(move.scorePct)}%</span>
                          <span className="text-right font-mono text-xs tabular-nums text-slate-600 dark:text-[#AEAEB2]">{childEval ?? "—"}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </section>

          {/* Board (first on mobile, center on desktop) */}
          <div ref={boardRef} tabIndex={-1} className="order-1 mx-auto w-full max-w-[520px] scroll-mt-4 space-y-3 outline-none lg:order-none lg:sticky lg:top-4 lg:max-w-none">
            <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-[#38383A] dark:bg-[#1C1C1E]">
              <ChessBoard
                key={`${color}-${current.fenKey}`}
                fen={node.fullFen}
                mode="analysis"
                orientation={color}
                lastMoveHighlight={current.edge ? { move: current.edge.uci, tone: "neutral" } : null}
                extraArrows={arrows}
                disabled
              />
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" aria-label={t("openings.breadcrumb.start")} title={t("openings.breadcrumb.start")} disabled={validLine.length === 0} onClick={() => setLine([])} className={cn("h-9 w-9 p-0", OUTLINE_BUTTON)}>
                <ChevronFirst className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" aria-label={t("openings.action.stepBack")} title={t("openings.action.stepBack")} disabled={validLine.length === 0} onClick={() => setLine(validLine.slice(0, -1))} className={cn("h-9 w-9 p-0", OUTLINE_BUTTON)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <ol className="ml-2 flex min-w-0 flex-wrap items-center gap-x-1 font-mono text-sm text-slate-700 dark:text-[#D1D1D6]" aria-label={t("openings.line")} data-testid="openings-line">
                {validLine.length === 0 ? (
                  <li className="text-slate-600 dark:text-[#AEAEB2]">{t("openings.breadcrumb.start")}</li>
                ) : (
                  validLine.map((san, i) => (
                    <li key={i}>
                      <button type="button" onClick={() => { setLine(validLine.slice(0, i + 1)); focusBoard() }} className="rounded px-0.5 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-[#2C2C2E]" aria-current={i === validLine.length - 1 ? "step" : undefined}>
                        {i % 2 === 0 ? `${i / 2 + 1}. ` : ""}
                        {san}
                      </button>
                    </li>
                  ))
                )}
              </ol>
            </div>
          </div>

          {/* Node stats + findings (right rail) */}
          <div className="order-3 mx-auto w-full max-w-[520px] space-y-4 lg:order-none lg:max-w-none">
            <section className={CARD} data-testid="openings-node">
              <div className="text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">{node.topOpeningName ?? (validLine.length === 0 ? t("openings.summary.overall", { color: colorLabel }) : formatMoveLine(validLine))}</div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Stat label={t("openings.stat.games")} value={String(node.visits)} />
                <Stat label={t("openings.column.score")} value={`${Math.round(node.scorePct)}%`} tone={scoreTone(node.scorePct, tree.baselineScorePct)} />
                <Stat label={t("openings.column.eval")} value={evalText ?? "—"} />
              </dl>
              <WdlBar wins={node.wins} draws={node.draws} losses={node.losses} />
              {reachedBy.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {reachedBy.map((gameId, i) => (
                    <Link
                      key={gameId}
                      href={`/games/${encodeURIComponent(gameId)}?ply=${validLine.length}`}
                      title={t("openings.action.openGame")}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#38383A] dark:text-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                      data-testid="openings-game-link"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("openings.action.game", { n: String(i + 1) })}
                    </Link>
                  ))}
                </div>
              )}
              {here && <PositionPuzzleActions color={color} finding={here} />}
              <Link href="/puzzles?phase_tag=opening" data-testid="openings-puzzles" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline dark:text-[#4DA3FF]">
                <Puzzle className="h-4 w-4" aria-hidden="true" />
                {t("openings.puzzles.title")}
              </Link>
            </section>

            {FINDING_SECTIONS.map((section) => {
              const findings = findingsForSection(analysis, section)
              if (findings.length === 0) return null
              return (
                <section key={section} className={CARD} data-testid={`openings-section-${section}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
                      <span className={cn("h-2 w-2 rounded-full", SECTION_ACCENT[section])} aria-hidden="true" />
                      {t(SECTION_TITLE[section])}
                    </h2>
                    <span className="text-xs tabular-nums text-slate-600 dark:text-[#AEAEB2]">{findings.length}</span>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {findings.slice(0, MAX_FINDINGS_SHOWN).map((finding) => {
                      const active = finding.fenKey === current.fenKey
                      const vsAverage = t("openings.metric.vsAverage", { actual: String(Math.round(finding.actualScorePct)), average: String(Math.round(finding.baselineScorePct)) })
                      return (
                        <li key={finding.id}>
                          <button
                            type="button"
                            onClick={() => openFinding(finding)}
                            aria-current={active ? "location" : undefined}
                            className={cn(
                              "w-full rounded-lg border px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                              active ? "border-blue-300 bg-blue-50 dark:border-[#16467A] dark:bg-[#0B2A4D]/60" : "border-transparent hover:bg-slate-50 dark:hover:bg-[#2C2C2E]",
                            )}
                          >
                            <span className="block break-words font-mono text-sm text-slate-900 dark:text-[#F2F2F7]">{finding.canonicalLine}</span>
                            <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-600 dark:text-[#AEAEB2]">
                              {finding.playedSan && <span className="text-red-700 dark:text-[#FF6961]">{t("openings.metric.played", { move: finding.playedSan })}</span>}
                              {finding.bestSan && <span className="text-emerald-700 dark:text-[#4CD964]">{t("openings.metric.best", { move: finding.bestSan })}</span>}
                              <span className="tabular-nums" title={vsAverage} aria-label={vsAverage}>
                                <span className={scoreTone(finding.actualScorePct, finding.baselineScorePct)}>{Math.round(finding.actualScorePct)}%</span>
                                <span className="text-slate-500 dark:text-[#8E8E93]"> / {Math.round(finding.baselineScorePct)}%</span>
                              </span>
                              <span className="tabular-nums" title={t("openings.metric.gamesTitle", { count: String(finding.visits) })}>· {finding.visits}</span>
                            </span>
                            {finding.refutationPvSan && (
                              <span className="mt-1 block break-words text-xs text-slate-600 dark:text-[#AEAEB2]">{t("openings.metric.refutation", { line: finding.refutationPvSan })}</span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <details className="mt-2 text-xs text-slate-600 dark:text-[#AEAEB2]">
                    <summary className="cursor-pointer select-none font-medium text-slate-700 dark:text-[#D1D1D6]">{t("openings.studyGuide.label")}</summary>
                    <p className="mt-1">{t(SECTION_GUIDE[section])}</p>
                  </details>
                </section>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function scoreTone(scorePct: number, baselinePct: number): string {
  if (scorePct >= baselinePct + 8) return "text-emerald-700 dark:text-[#4CD964]"
  if (scorePct <= baselinePct - 8) return "text-red-700 dark:text-[#FF6961]"
  return "text-slate-800 dark:text-[#F2F2F7]"
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2 dark:bg-[#262628]">
      <dt className="text-[11px] text-slate-500 dark:text-[#AEAEB2]">{label}</dt>
      <dd className={cn("text-lg font-semibold tabular-nums text-slate-900 dark:text-[#F2F2F7]", tone)}>{value}</dd>
    </div>
  )
}

function WdlBar({ wins, draws, losses }: { wins: number; draws: number; losses: number }) {
  const { t } = useI18n()
  const total = wins + draws + losses
  if (total === 0) return null
  const label = t("openings.stat.wdl", { wins: String(wins), draws: String(draws), losses: String(losses) })
  return (
    <div className="mt-3">
      <div className="flex h-2 overflow-hidden rounded-full" role="img" aria-label={label}>
        <span className="bg-emerald-500" style={{ width: `${(wins / total) * 100}%` }} />
        <span className="bg-slate-300 dark:bg-[#636366]" style={{ width: `${(draws / total) * 100}%` }} />
        <span className="bg-red-500" style={{ width: `${(losses / total) * 100}%` }} />
      </div>
      <div className="mt-1 text-xs tabular-nums text-slate-500 dark:text-[#AEAEB2]">{label}</div>
    </div>
  )
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-gray-600 dark:text-[#AEAEB2]">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
      {label}
    </div>
  )
}

function EmptyState({ title, message, testId }: { title: string; message: string; testId?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#38383A] dark:bg-[#1C1C1E]" data-testid={testId}>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#F2F2F7]">{title}</h2>
      <p className="mt-2 text-sm text-gray-600 dark:text-[#AEAEB2]">{message}</p>
    </div>
  )
}
