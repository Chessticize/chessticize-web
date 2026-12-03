import { vi } from "vitest"
import { maybeRemind, remindersEnabled, setRemindersEnabled, syncAppBadge } from "@/lib/notifications/review-reminders"

describe("review reminders", () => {
  const shown: Array<{ title: string; options: NotificationOptions }> = []
  let permission: NotificationPermission = "default"

  beforeEach(() => {
    shown.length = 0
    permission = "default"
    window.localStorage.clear()
    class FakeNotification {
      static get permission() {
        return permission
      }
      static requestPermission = vi.fn(async () => {
        permission = "granted"
        return permission
      })
      onclick: (() => void) | null = null
      constructor(title: string, options: NotificationOptions) {
        shown.push({ title, options })
      }
    }
    vi.stubGlobal("Notification", FakeNotification)
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" })
  })

  afterEach(() => vi.unstubAllGlobals())

  it("asks for permission when turned on and stays off when it is refused", async () => {
    expect(remindersEnabled()).toBe(false)
    await setRemindersEnabled(true)
    expect(remindersEnabled()).toBe(true)
    permission = "denied"
    expect(remindersEnabled()).toBe(false)
  })

  it("reminds once a day, only in the background and only with reviews due", async () => {
    await setRemindersEnabled(true)
    const now = new Date("2026-12-03T19:00:00")
    expect(await maybeRemind(0, "none", now)).toBe(false)
    expect(await maybeRemind(3, "3 reviews are ready", now)).toBe(true)
    expect(shown[0]).toMatchObject({ title: "Chessticize", options: { body: "3 reviews are ready", tag: "review-reminder" } })
    expect(await maybeRemind(5, "5 reviews are ready", now)).toBe(false)
    expect(await maybeRemind(5, "5 reviews are ready", new Date("2026-12-04T19:00:00"))).toBe(true)
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" })
    expect(await maybeRemind(5, "x", new Date("2026-12-05T19:00:00"))).toBe(false)
  })

  it("keeps the installed app's badge in step with the due count", () => {
    const setAppBadge = vi.fn(async () => {})
    const clearAppBadge = vi.fn(async () => {})
    Object.assign(navigator, { setAppBadge, clearAppBadge })
    syncAppBadge(4)
    syncAppBadge(0)
    expect(setAppBadge).toHaveBeenCalledWith(4)
    expect(clearAppBadge).toHaveBeenCalled()
  })
})
