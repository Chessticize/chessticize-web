import type { UserPreferences } from '@/lib/api/preferences'

export const SPRINT_PUNISHMENT_STORAGE_KEY = 'chessticize_sprint_punishment_line'
export const SPRINT_PUNISHMENT_CHANGE_EVENT = 'chessticize-sprint-punishment-line-change'

/** Off unless the user turned it on (mobile defaults to on; the web deliberately does not). */
export function readSprintPunishmentLine(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SPRINT_PUNISHMENT_STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

export function saveSprintPunishmentLine(enabled: boolean): boolean {
  if (typeof window === 'undefined') return enabled
  try {
    window.localStorage.setItem(SPRINT_PUNISHMENT_STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {
    // Ignore storage write errors.
  }
  window.dispatchEvent(new CustomEvent<boolean>(SPRINT_PUNISHMENT_CHANGE_EVENT, { detail: enabled }))
  return enabled
}

export function hydrateSprintPunishmentLineFromPreferences(prefs?: UserPreferences | null): void {
  const value = prefs?.sprint_punishment_line
  if (value === 'on' || value === 'off') saveSprintPunishmentLine(value === 'on')
}
