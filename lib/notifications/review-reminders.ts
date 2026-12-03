/**
 * Browser review reminders. A web page cannot schedule a notification for later (the app does
 * that with the OS), so the web reminds while Chessticize is open in a background tab, at most
 * once a day, and keeps the installed app's icon badge in step with the due count.
 */
const ENABLED_KEY = "chessticize_review_reminders"
const LAST_SHOWN_KEY = "chessticize_review_reminder_last"

export type ReminderPermission = "unsupported" | "default" | "granted" | "denied"

export function reminderPermission(): ReminderPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported"
  return Notification.permission as ReminderPermission
}

export function remindersEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) === "on" && reminderPermission() === "granted"
  } catch {
    return false
  }
}

export async function setRemindersEnabled(next: boolean): Promise<ReminderPermission> {
  let permission = reminderPermission()
  if (next && permission === "default") {
    permission = (await Notification.requestPermission()) as ReminderPermission
  }
  try {
    window.localStorage.setItem(ENABLED_KEY, next && permission === "granted" ? "on" : "off")
  } catch {
    // Private mode: the switch simply does not stick.
  }
  return permission
}

function today(now: Date): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}

/** Shows the reminder if it is on, the tab is in the background, reviews are due, and none was shown today. */
export async function maybeRemind(dueCount: number, body: string, now = new Date()): Promise<boolean> {
  if (dueCount <= 0 || !remindersEnabled() || document.visibilityState !== "hidden") return false
  try {
    if (window.localStorage.getItem(LAST_SHOWN_KEY) === today(now)) return false
    window.localStorage.setItem(LAST_SHOWN_KEY, today(now))
  } catch {
    return false
  }
  const options: NotificationOptions = { body, tag: "review-reminder", icon: "/icons/icon-192x192.png", badge: "/icons/icon-192x192.png", data: { url: "/review-queue" } }
  const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (registration) {
    await registration.showNotification("Chessticize", options)
  } else {
    const notification = new Notification("Chessticize", options)
    notification.onclick = () => {
      window.focus()
      window.location.assign("/review-queue")
    }
  }
  return true
}

/** The installed app's icon shows the due count, like the app's Review tab. */
export function syncAppBadge(dueCount: number): void {
  const nav = navigator as Navigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  if (dueCount > 0) void nav.setAppBadge?.(dueCount).catch(() => {})
  else void nav.clearAppBadge?.().catch(() => {})
}
