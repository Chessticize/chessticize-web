"use client"

import { useEffect } from "react"
import { useI18n } from "@/components/i18n/i18n-provider"
import { useUserContext } from "@/hooks/useUserContext"
import { getReviewQueueStats } from "@/lib/api/library"
import { maybeRemind, remindersEnabled, syncAppBadge } from "@/lib/notifications/review-reminders"

const CHECK_MS = 15 * 60_000

/** While the tab is in the background, checks the due count now and then and reminds once a day. */
export function ReviewReminderWatcher() {
  const { t } = useI18n()
  const { user } = useUserContext()

  useEffect(() => {
    if (!user?.id) return
    let timer: number | undefined

    const check = async () => {
      try {
        const { due_now } = await getReviewQueueStats()
        syncAppBadge(due_now)
        await maybeRemind(due_now, t(due_now === 1 ? "notifications.reviewReminderOne" : "notifications.reviewReminderOther", { count: String(due_now) }))
      } catch {
        // Offline or signed out: try again on the next tick.
      }
    }
    const onVisibility = () => {
      window.clearInterval(timer)
      timer = undefined
      if (document.visibilityState === "hidden" && remindersEnabled()) {
        timer = window.setInterval(() => void check(), CHECK_MS)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    onVisibility()
    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
      window.clearInterval(timer)
    }
  }, [user?.id, t])

  return null
}
