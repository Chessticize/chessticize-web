"use client"

import { useEffect, useState } from "react"
import { getReviewQueueStats } from "@/lib/api/library"
import { useUserContext } from "@/hooks/useUserContext"
import { syncAppBadge } from "@/lib/notifications/review-reminders"

const FRESH_MS = 60_000
let cached: { userId: string; count: number; at: number } | null = null
let inFlight: Promise<number> | null = null

/** Puzzles due in Review now, for the tab badge (as in the app). Shared across pages for a minute. */
export function useReviewDueCount(): number {
  const { user } = useUserContext()
  const userId = user?.id ?? ""
  const [count, setCount] = useState(() => (cached && cached.userId === userId ? cached.count : 0))

  useEffect(() => {
    if (!userId) {
      setCount(0)
      return
    }
    if (cached && cached.userId === userId && Date.now() - cached.at < FRESH_MS) {
      setCount(cached.count)
      return
    }
    let cancelled = false
    inFlight ??= getReviewQueueStats()
      .then((stats) => stats.due_now)
      .finally(() => {
        inFlight = null
      })
    inFlight
      .then((due) => {
        cached = { userId, count: due, at: Date.now() }
        syncAppBadge(due)
        if (!cancelled) setCount(due)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [userId])

  return count
}
