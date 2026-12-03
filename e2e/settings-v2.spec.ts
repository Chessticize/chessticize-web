import { expect, test, type Page, type Route } from '@playwright/test'
import { signInWithTestToken } from './helpers/auth'

const bootstrapResponse = {
  user: {
    id: 'user-e2e',
    email: 'e2e@example.com',
    registered_at: '2026-06-20T00:00:00Z',
    updated_at: '2026-06-20T00:00:00Z',
    last_sign_in_at: '2026-06-20T00:00:00Z',
  },
  profiles: [
    {
      profile_id: 'profile-lichess',
      platform: 'lichess.org',
      username: 'e2e_lichess',
      games_fetched: 12,
      updated_at: '2026-06-20T00:00:00Z',
    },
  ],
  elos: [
    {
      elo_type: 'mixed 5/20',
      rating: 1200,
      rating_deviation: 80,
      is_provisional: false,
      updated_at: '2026-06-20T00:00:00Z',
    },
    {
      elo_type: 'mixed 5/10',
      rating: 900,
      rating_deviation: 90,
      is_provisional: false,
      updated_at: '2026-06-20T00:00:00Z',
    },
    {
      elo_type: 'arrowduel 5/30',
      rating: 1000,
      rating_deviation: 95,
      is_provisional: false,
      updated_at: '2026-06-20T00:00:00Z',
    },
  ],
}

test.describe('Settings v2 API migration', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }) => {
    await signInWithTestToken(page)
  })

  test('saves edited ELO ratings through the v2 Settings endpoint', async ({ page }, testInfo) => {
    const legacyEloRequests: string[] = []
    let eloUpdateBody: unknown
    await stubSettingsApi(page)

    page.on('request', (request) => {
      const url = request.url()
      if (url.includes('/api/v1/users/me/elos')) {
        legacyEloRequests.push(url)
      }
    })

    await page.route('**/api/v2/me/elos', async (route) => {
      eloUpdateBody = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          updated: [
            {
              elo_type: 'mixed 5/20',
              rating: 1250,
              rating_deviation: 50,
              is_provisional: false,
              updated_at: '2026-06-20T00:05:00Z',
            },
          ],
        }),
      })
    })

    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
    await expect(page.getByText('ELO Settings')).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Brown' })).toHaveAttribute('aria-checked', 'true')

    await testInfo.attach('settings-loaded', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })

    // Select a different board theme and confirm local persistence and cloud preference sync
    const preferencePatches: unknown[] = []
    await page.route('**/api/v2/me/preferences', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON()
        preferencePatches.push(body)
        await fulfillJSON(route, { preferences: body })
        return
      }
      await fulfillJSON(route, { preferences: {} })
    })

    await page.getByRole('radio', { name: 'Green' }).click()
    await expect(page.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true')

    // Switch to Dark mode, confirm .dark class applies and dark board theme defaults to Graphite,
    // then customize Dark board theme independently to Deep Blue
    await page.locator('button[data-theme-mode="dark"]').click()
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
    await expect(page.getByRole('radio', { name: 'Graphite' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: 'Deep Blue' }).click()
    await expect(page.getByRole('radio', { name: 'Deep Blue' })).toHaveAttribute('aria-checked', 'true')

    await page.reload()
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
    await expect(page.getByRole('radio', { name: 'Deep Blue' })).toHaveAttribute('aria-checked', 'true')

    // Switch back to Light mode and confirm Light board theme remained Green
    await page.locator('button[data-theme-mode="light"]').click()
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(false)
    await expect(page.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: 'Brown' }).click()
    await expect(page.getByRole('radio', { name: 'Brown' })).toHaveAttribute('aria-checked', 'true')
    expect(preferencePatches.length).toBeGreaterThanOrEqual(3)

    // Edit training ELO directly from Practice Home -> Edit -> Edit Run modal
    await page.route('**/api/v2/me/stats/sprints**', async (route) => {
      await fulfillJSON(route, {
        range: { from: '2025-06-20T00:00:00Z', to: '2026-06-20T00:00:00Z' },
        group_by: 'day',
        group_length: 1,
        summary: { started_count: 1, completed_count: 1, puzzles_solved: 5, sprint_total_duration_seconds: 120 },
        series: [],
      })
    })
    await page.goto('/puzzle-sprint')
    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByRole('button', { name: 'Edit Standard Sprint' }).click()

    const eloInput = page.getByLabel('Training ELO')
    await expect(eloInput).toHaveValue('1200')
    await eloInput.fill('1250')
    await page.getByRole('button', { name: 'Save Changes' }).click()

    await expect.poll(() => eloUpdateBody).toEqual({
      updates: [
        {
          elo_type: 'mixed 5/20',
          rating: 1250,
          rating_deviation: 50,
        },
      ],
    })
    expect(legacyEloRequests).toEqual([])

    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true)
  })

  test('picks a piece set with a live preview, syncs it, and restores it from preferences', async ({ page }, testInfo) => {
    const preferenceBodies: Array<Record<string, unknown>> = []
    await stubSettingsApi(page)
    await page.route('**/api/v2/me/preferences', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      preferenceBodies.push(body)
      await fulfillJSON(route, { preferences: body })
    })

    await page.goto('/settings')
    const picker = page.getByRole('radiogroup', { name: 'Pieces' })
    await picker.scrollIntoViewIfNeeded()
    const section = picker.locator('..')
    const preview = page.getByTestId('piece-set-preview')
    await expect(picker.locator('[data-piece-set-option="cburnett"]')).toHaveAttribute('aria-checked', 'true')

    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const id of ['cburnett', 'merida', 'chessnut', 'spatial', 'fantasy']) {
        await picker.locator(`[data-piece-set-option="${id}"]`).click()
        await expect(picker.locator(`[data-piece-set-option="${id}"]`)).toHaveAttribute('aria-checked', 'true')
        if (id === 'cburnett') {
          // Classic is the board's built-in set.
          await expect(preview.locator('img[data-piece-set]')).toHaveCount(0)
        } else {
          await expect(preview.locator(`img[data-piece-set="${id}"]`)).toHaveCount(32)
          await expect.poll(() => preview.locator('img[data-piece-set]').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
        }
        await testInfo.attach(`piece-set-${id}-${scheme}`, { body: await section.screenshot(), contentType: 'image/png' })
      }
    }
    // Tiles follow the board colors (dark mode is still active, so this edits the dark board).
    await page.locator('[data-board-theme="green"]').click()
    await testInfo.attach('piece-set-tiles-green-board-dark', { body: await section.screenshot(), contentType: 'image/png' })
    await testInfo.attach('settings-piece-set-desktop-dark', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await testInfo.attach('settings-piece-set-desktop', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    await page.setViewportSize({ width: 390, height: 844 })
    await picker.scrollIntoViewIfNeeded()
    await testInfo.attach('settings-piece-set-mobile', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    await page.setViewportSize({ width: 1280, height: 720 })
    expect(preferenceBodies).toContainEqual({ piece_set: 'merida' })
    expect(preferenceBodies).toContainEqual({ piece_set: 'fantasy' })

    // The choice persists across reloads on this device…
    await page.reload()
    await expect(page.getByRole('radiogroup', { name: 'Pieces' }).locator('[data-piece-set-option="fantasy"]')).toHaveAttribute('aria-checked', 'true')

    // …and a fresh device picks it up from synced preferences.
    await page.evaluate(() => {
      window.localStorage.removeItem('chessticize_piece_set')
      document.cookie = 'chessticize_piece_set=; Max-Age=0; Path=/'
    })
    await page.route('**/api/v2/me/bootstrap', async (route) => {
      await fulfillJSON(route, { ...bootstrapResponse, preferences: { piece_set: 'chessnut' } })
    })
    await page.reload()
    await expect(page.getByRole('radiogroup', { name: 'Pieces' }).locator('[data-piece-set-option="chessnut"]')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('piece-set-preview').locator('img[data-piece-set="chessnut"]').first()).toBeVisible()
  })

  test('sprint punishment line is off by default, toggles, syncs and restores', async ({ page }, testInfo) => {
    const preferenceBodies: Array<Record<string, unknown>> = []
    await stubSettingsApi(page)
    await page.route('**/api/v2/me/preferences', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      preferenceBodies.push(body)
      await fulfillJSON(route, { preferences: body })
    })

    await page.goto('/settings')
    const card = page.getByTestId('sprint-settings')
    const toggle = page.getByTestId('sprint-punishment-switch')
    await card.scrollIntoViewIfNeeded()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await testInfo.attach('settings-sprint-off', { body: await card.screenshot(), contentType: 'image/png' })

    // The whole label toggles it.
    await card.getByText('Show why a wrong Arrow Duel move loses').click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(preferenceBodies).toContainEqual({ sprint_punishment_line: 'on' })
    await testInfo.attach('settings-sprint-on', { body: await card.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('settings-sprint-on-dark', { body: await card.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 390, height: 844 })
    await card.scrollIntoViewIfNeeded()
    await testInfo.attach('settings-sprint-mobile', { body: await page.screenshot(), contentType: 'image/png' })
    await page.setViewportSize({ width: 1280, height: 720 })

    await page.reload()
    await expect(page.getByTestId('sprint-punishment-switch')).toHaveAttribute('aria-checked', 'true')

    // A fresh device picks it up from synced preferences.
    await page.evaluate(() => window.localStorage.removeItem('chessticize_sprint_punishment_line'))
    await page.route('**/api/v2/me/bootstrap', async (route) => {
      await fulfillJSON(route, { ...bootstrapResponse, preferences: { sprint_punishment_line: 'off' } })
    })
    await page.reload()
    await expect(page.getByTestId('sprint-punishment-switch')).toHaveAttribute('aria-checked', 'false')
  })

  test('auto-adding recommended game puzzles is on by default and saves when turned off', async ({ page }, testInfo) => {
    const preferenceBodies: Array<Record<string, unknown>> = []
    let fail = false
    await stubSettingsApi(page)
    await page.route('**/api/v2/me/preferences', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      preferenceBodies.push(body)
      if (fail) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        return
      }
      await fulfillJSON(route, { preferences: body })
    })

    await page.goto('/settings')
    const card = page.getByTestId('game-puzzle-settings')
    const toggle = page.getByTestId('auto-add-switch')
    await card.scrollIntoViewIfNeeded()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await testInfo.attach('settings-auto-add-on', { body: await card.screenshot(), contentType: 'image/png' })

    await card.getByText('Auto-add recommended puzzles').click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(preferenceBodies).toContainEqual({ auto_add_recommended_to_review: 'off' })

    fail = true
    await toggle.click()
    await expect(card.getByRole('alert')).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await testInfo.attach('settings-auto-add-error', { body: await card.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('settings-auto-add-error-dark', { body: await card.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 390, height: 844 })
    await card.scrollIntoViewIfNeeded()
    await testInfo.attach('settings-auto-add-mobile', { body: await page.screenshot(), contentType: 'image/png' })
  })

  test('creates and deletes chess profiles through the v2 Settings endpoint', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const createBodies: unknown[] = []
    const deletedProfileIDs: string[] = []
    const initialProfiles = [...bootstrapResponse.profiles]
    const chessComProfile = {
      profile_id: 'profile-chesscom',
      platform: 'chess.com',
      username: 'e2e_chesscom',
      games_fetched: 0,
      updated_at: '2026-06-20T00:10:00Z',
    }

    await stubSettingsApi(page, {
      profiles: initialProfiles,
      onCreate: (body) => {
        createBodies.push(body)
        return chessComProfile
      },
      onDelete: (profileID) => {
        deletedProfileIDs.push(profileID)
      },
    })
    await page.route('https://api.chess.com/pub/player/**', async (route) => {
      await fulfillJSON(route, { player_id: 123456, username: 'e2e_chesscom' })
    })

    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
    await expect(page.getByText('@e2e_lichess')).toBeVisible()

    await page.getByRole('button', { name: 'Add Profile' }).click()
    const chessComInput = page.getByLabel('Chess.com Username')
    await chessComInput.fill('e2e_chesscom')
    await page.getByRole('button', { name: 'Connect Profiles' }).click()

    await expect.poll(() => createBodies).toEqual([
      {
        platform: 'chess.com',
        username: 'e2e_chesscom',
      },
    ])
    await expect(page.getByText('@e2e_chesscom')).toBeVisible()

    await page.getByRole('button', { name: 'Delete chess.com profile e2e_chesscom' }).click()
    await page.getByRole('button', { name: 'Delete' }).click()

    await expect.poll(() => deletedProfileIDs).toEqual(['profile-chesscom'])
    await expect(page.locator('.rounded-lg.border.border-gray-200.bg-gray-50').filter({ hasText: '@e2e_chesscom' })).toHaveCount(0)
    expect(legacyRequests).toEqual([])

    await testInfo.attach('settings-profile-management', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })

    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true)
  })

})

test.describe('Settings route guard', () => {
  test('redirects unauthenticated visitors to auth', async ({ page }) => {
    await page.goto('/settings')

    await expect(page).toHaveURL(/\/auth$/)
    await expect(page.getByText('Welcome! Sign in or create your account')).toBeVisible()
  })
})

interface StubSettingsApiOptions {
  profiles?: typeof bootstrapResponse.profiles
  onCreate?: (body: unknown) => typeof bootstrapResponse.profiles[number]
  onDelete?: (profileID: string) => void
}

async function stubSettingsApi(page: Page, options: StubSettingsApiOptions = {}) {
  const profiles = options.profiles || bootstrapResponse.profiles
  await page.route('**/api/v2/me/bootstrap', async (route) => {
    await fulfillJSON(route, { ...bootstrapResponse, profiles })
  })
  await page.route('**/api/v2/me/chess-profiles**', async (route) => {
    const request = route.request()
    const requestURL = new URL(request.url())
    const method = request.method()

    if (method === 'GET' && requestURL.pathname === '/api/v2/me/chess-profiles') {
      await fulfillJSON(route, { profiles })
      return
    }

    if (method === 'POST' && requestURL.pathname === '/api/v2/me/chess-profiles') {
      const body = request.postDataJSON()
      const profile = options.onCreate?.(body) || {
        profile_id: 'created-profile',
        platform: 'chess.com',
        username: 'created_user',
        games_fetched: 0,
        updated_at: '2026-06-20T00:10:00Z',
      }
      await fulfillJSON(route, {
        profile,
        profile_id: profile.profile_id,
        created_import_job_id: 'job-e2e',
      })
      return
    }

    if (method === 'DELETE' && requestURL.pathname.startsWith('/api/v2/me/chess-profiles/')) {
      const profileID = decodeURIComponent(requestURL.pathname.replace('/api/v2/me/chess-profiles/', ''))
      options.onDelete?.(profileID)
      await route.fulfill({ status: 204, body: '' })
      return
    }

    await route.fulfill({ status: 405, body: 'method not allowed' })
  })
}

function collectLegacyRequests(page: Page): string[] {
  const legacyRequests: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (url.includes('/api/v1/') || url.includes('/graphql')) {
      legacyRequests.push(url)
    }
  })
  return legacyRequests
}

async function fulfillJSON(route: Route, data: unknown) {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(data),
  })
}
