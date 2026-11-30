import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nProvider } from '@/components/i18n/i18n-provider'
import {
  WHATS_NEW_STORAGE_KEY,
  WhatsNewBanner,
  WhatsNewDialog,
} from '@/components/whats-new-notice'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

function renderWithLocale(ui: React.ReactNode, locale: 'en' | 'zh-Hans' = 'en') {
  return render(
    <I18nProvider initialLocale={locale} initialPreference={locale}>
      {ui}
    </I18nProvider>,
  )
}

describe('WhatsNewBanner & WhatsNewDialog', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: createMemoryStorage(),
    })
  })

  it('renders banner, opens details dialog, and persists dismissal on acknowledge', () => {
    renderWithLocale(<WhatsNewBanner />)

    expect(screen.getByText('Arrow Duel ratings have been recalibrated')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /learn more/i }))

    expect(screen.getByText("What's New: Arrow Duel Ratings")).toBeInTheDocument()
    expect(screen.getByText('What changed')).toBeInTheDocument()
    expect(screen.getByText('What this means for your Elo')).toBeInTheDocument()
    expect(screen.getByText('Adjust anytime')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /got it/i }))

    expect(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe('1')
    expect(screen.queryByText('Arrow Duel ratings have been recalibrated')).not.toBeInTheDocument()
  })

  it('dismisses banner directly via close button and stays hidden on remount', () => {
    const { unmount } = renderWithLocale(<WhatsNewBanner />)

    fireEvent.click(screen.getByRole('button', { name: /dismiss what's new/i }))
    expect(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe('1')
    expect(screen.queryByText('Arrow Duel ratings have been recalibrated')).not.toBeInTheDocument()

    unmount()
    renderWithLocale(<WhatsNewBanner />)
    expect(screen.queryByText('Arrow Duel ratings have been recalibrated')).not.toBeInTheDocument()
  })

  it('renders localized Chinese copy in WhatsNewDialog when opened from Settings', () => {
    renderWithLocale(
      <WhatsNewDialog open={true} onOpenChange={() => {}} />,
      'zh-Hans',
    )

    expect(screen.getByText('更新说明：箭头对决等级分重校准')).toBeInTheDocument()
    expect(screen.getByText('有哪些变化')).toBeInTheDocument()
    expect(screen.getByText('对你的 Elo 可能有什么影响')).toBeInTheDocument()
    expect(screen.getByText('随时手动调整')).toBeInTheDocument()
  })
})
