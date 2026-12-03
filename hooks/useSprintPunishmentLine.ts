"use client"

import { useCallback, useEffect, useState } from 'react'

import { syncUserPreferencesInBackground } from '@/lib/api/preferences'
import {
  SPRINT_PUNISHMENT_CHANGE_EVENT,
  SPRINT_PUNISHMENT_STORAGE_KEY,
  readSprintPunishmentLine,
  saveSprintPunishmentLine,
} from '@/lib/settings/sprint-punishment'

export function useSprintPunishmentLine(): { enabled: boolean; setEnabled: (enabled: boolean) => void } {
  const [enabled, setState] = useState(false)

  useEffect(() => {
    setState(readSprintPunishmentLine())
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail
      setState(typeof detail === 'boolean' ? detail : readSprintPunishmentLine())
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === SPRINT_PUNISHMENT_STORAGE_KEY) setState(readSprintPunishmentLine())
    }
    window.addEventListener(SPRINT_PUNISHMENT_CHANGE_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(SPRINT_PUNISHMENT_CHANGE_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setEnabled = useCallback((next: boolean) => {
    setState(saveSprintPunishmentLine(next))
    syncUserPreferencesInBackground({ sprint_punishment_line: next ? 'on' : 'off' })
  }, [])

  return { enabled, setEnabled }
}
