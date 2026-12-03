"use client"

import { Target } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useI18n } from "@/components/i18n/i18n-provider"
import { useSprintPunishmentLine } from "@/hooks/useSprintPunishmentLine"

export function SprintSettings() {
  const { t } = useI18n()
  const { enabled, setEnabled } = useSprintPunishmentLine()

  return (
    <Card className="mb-6 bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-[#38383A] shadow-sm" data-testid="sprint-settings">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">
          <Target className="h-4 w-4 text-blue-600 dark:text-[#4DA3FF]" />
          <span>{t("nav.puzzleSprint")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="sprint-punishment-line" className="min-w-0 cursor-pointer">
            <span className="block text-sm font-medium text-slate-900 dark:text-[#F2F2F7]">{t("settings.sprintPunishment.label")}</span>
            <span className="mt-0.5 block text-sm text-slate-500 dark:text-[#AEAEB2]">{t("settings.sprintPunishment.detail")}</span>
          </label>
          <Switch id="sprint-punishment-line" checked={enabled} onCheckedChange={setEnabled} data-testid="sprint-punishment-switch" />
        </div>
      </CardContent>
    </Card>
  )
}
