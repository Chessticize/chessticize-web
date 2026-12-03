"use client"

import { useEffect, useState } from "react"
import { Bell } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useI18n } from "@/components/i18n/i18n-provider"
import { reminderPermission, remindersEnabled, setRemindersEnabled, type ReminderPermission } from "@/lib/notifications/review-reminders"

/** The app's "Review Reminders", as far as a browser allows (see lib/notifications/review-reminders). */
export function ReviewReminderSettings() {
  const { t } = useI18n()
  const [permission, setPermission] = useState<ReminderPermission>("default")
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    setPermission(reminderPermission())
    setEnabled(remindersEnabled())
  }, [])

  const change = async (next: boolean) => {
    setEnabled(next)
    const result = await setRemindersEnabled(next)
    setPermission(result)
    setEnabled(next && result === "granted")
  }

  const unavailable = permission === "unsupported"
  const blocked = permission === "denied"
  const detail = unavailable ? t("settings.reminders.detailUnavailable") : blocked ? t("settings.reminders.webBlocked") : t("settings.reminders.webDetail")

  return (
    <Card className="mb-6 bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-[#38383A] shadow-sm" data-testid="review-reminder-settings">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">
          <Bell className="h-4 w-4 text-blue-600 dark:text-[#4DA3FF]" />
          <span>{t("settings.reminders.section")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="review-reminders" className="min-w-0 cursor-pointer">
            <span className="block text-sm font-medium text-slate-900 dark:text-[#F2F2F7]">{t("settings.reminders.rowLabel")}</span>
            <span className="mt-0.5 block text-sm text-slate-500 dark:text-[#AEAEB2]" data-testid="review-reminder-detail">{detail}</span>
          </label>
          <Switch id="review-reminders" checked={enabled} disabled={unavailable || blocked} onCheckedChange={(value) => void change(value)} data-testid="review-reminder-switch" />
        </div>
      </CardContent>
    </Card>
  )
}
