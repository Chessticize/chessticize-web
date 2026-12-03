"use client"

import { useEffect, useRef, useState } from "react"
import { Puzzle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useI18n } from "@/components/i18n/i18n-provider"
import { patchUserPreferences } from "@/lib/api/preferences"
import { useUserContext } from "@/hooks/useUserContext"

/** Whether recommended game puzzles join Review automatically (server-side; unset means on). */
export function GamePuzzleSettings() {
  const { t } = useI18n()
  const { user } = useUserContext()
  const stored = user?.preferences?.auto_add_recommended_to_review
  const [enabled, setEnabled] = useState(stored !== "off")
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  useEffect(() => setEnabled(stored !== "off"), [stored])

  if (!user?.id) return null

  const change = async (next: boolean) => {
    const request = ++latest.current
    setEnabled(next)
    setFailed(false)
    try {
      await patchUserPreferences({ auto_add_recommended_to_review: next ? "on" : "off" })
    } catch {
      if (request !== latest.current) return
      setEnabled(!next)
      setFailed(true)
    }
  }

  return (
    <Card className="mb-6 bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-[#38383A] shadow-sm" data-testid="game-puzzle-settings">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">
          <Puzzle className="h-4 w-4 text-blue-600 dark:text-[#4DA3FF]" />
          <span>{t("settings.gamePuzzles.section")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="auto-add-recommended" className="min-w-0 cursor-pointer">
            <span className="block text-sm font-medium text-slate-900 dark:text-[#F2F2F7]">{t("settings.gamePuzzles.autoAddTitle")}</span>
            <span className="mt-0.5 block text-sm text-slate-500 dark:text-[#AEAEB2]">{t("settings.gamePuzzles.autoAddDetail")}</span>
          </label>
          <Switch id="auto-add-recommended" checked={enabled} onCheckedChange={(value) => void change(value)} data-testid="auto-add-switch" />
        </div>
        {failed && (
          <p className="mt-2 text-sm text-red-700 dark:text-[#FF6961]" role="alert">
            {t("settings.saveError")}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
