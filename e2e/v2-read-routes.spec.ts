import { expect, test, type Locator, type Page, type Route, type TestInfo } from '@playwright/test'
import repertoireFixture from './fixtures/opening-repertoire.json'
import { signInWithTestToken } from './helpers/auth'

const now = '2026-06-20T00:00:00Z'

const bootstrapResponse = {
  user: {
    id: 'user-e2e',
    email: 'e2e@example.com',
    registered_at: now,
    updated_at: now,
    last_sign_in_at: now,
  },
  profiles: [
    {
      profile_id: 'profile-lichess',
      platform: 'lichess.org',
      username: 'e2e_lichess',
      games_fetched: 18,
      last_game_fetched_at: now,
      last_game_played_at: now,
      updated_at: now,
    },
  ],
  elos: [],
}

test.describe('Migrated v2 signed-in read routes', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await signInWithTestToken(page)
    await stubBootstrap(
      page,
      testInfo.title.includes('starts Game Review import refresh')
        ? pendingImportBootstrapResponse()
        : buildBootstrapResponse(),
    )
  })

  test('renders dashboard from v2 bootstrap without legacy reads', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const bootstrapRequests: string[] = []
    const attemptStatsRequests: string[] = []

    await page.route('**/api/v2/me/bootstrap', async (route) => {
      bootstrapRequests.push(route.request().url())
      await fulfillJSON(route, buildBootstrapResponse())
    })
    await page.route('**/api/v2/me/stats/attempts**', async (route) => {
      attemptStatsRequests.push(route.request().url())
      await fulfillJSON(route, dashboardAttemptStatsResponse())
    })

    await page.route('**/api/v2/me/stats/sprints**', async (route) => {
      await fulfillJSON(route, {
        range: { from: '2025-06-20T00:00:00Z', to: now },
        group_by: 'day',
        group_length: 1,
        summary: { started_count: 1, completed_count: 1, puzzles_solved: 5, sprint_total_duration_seconds: 120 },
        series: [],
      })
    })
    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { name: 'Puzzle Sprint' })).toBeVisible()
    await expect(page.getByText('Daily Streak: 4')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add Run' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'How Sprint Works' })).toBeVisible()
    await attachScreenshot(page, testInfo, 'dashboard-v2-loaded')
    expect(bootstrapRequests.length).toBeGreaterThan(0)
    expect(attemptStatsRequests).toHaveLength(1)
    const attemptStatsURL = new URL(attemptStatsRequests[0])
    expect(attemptStatsURL.pathname).toBe('/api/v2/me/stats/attempts')
    expect(attemptStatsURL.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(attemptStatsURL.searchParams.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(attemptStatsURL.searchParams.get('group_by')).toBe('day')
    expect(attemptStatsURL.searchParams.get('group_length')).toBe('1')
    expect(attemptStatsURL.searchParams.has('days')).toBe(false)
    expect(legacyRequests).toEqual([])
    await expectNoHorizontalOverflow(page)
  })

  test('renders games and puzzles from v2 list endpoints', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const gamesRequests: string[] = []
    const puzzlesRequests: string[] = []

    await page.route('**/api/v2/me/games**', async (route) => {
      gamesRequests.push(route.request().url())
      const bullet = new URL(route.request().url()).searchParams.get('time_class') === 'bullet'
      await fulfillJSON(route, bullet ? { games: [], total_count: 0, offset: 0, limit: 20 } : gamesResponse())
    })
    await page.route('**/api/v2/me/puzzles**', async (route) => {
      puzzlesRequests.push(route.request().url())
      await fulfillJSON(route, puzzlesResponse())
    })

    await page.goto('/games')
    await expect(page.getByTestId('analysis-view-games')).toHaveAttribute('aria-current', 'page')
    const rows = page.getByTestId('game-row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('e2e_opponent (1540)')
    await expect(rows.nth(0).getByTestId('game-row-summary')).toContainText('81%')
    await expect(rows.nth(1).getByTestId('game-row-pending')).toContainText('Analyzing')
    await expect(rows.nth(2).getByTestId('game-row-analyze')).toBeVisible()
    await expect(page.getByTestId('games-filters')).toHaveCount(0)
    await attachScreenshot(page, testInfo, 'games-v2-loaded')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'games-v2-loaded-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.getByTestId('games-filter-toggle').click()
    await page.getByTestId('games-filters').getByRole('button', { name: 'Blitz' }).click()
    await expect(page.getByTestId('games-active-filters')).toContainText('Blitz')
    await attachScreenshot(page, testInfo, 'games-v2-filters')
    await page.setViewportSize({ width: 390, height: 844 })
    await attachScreenshot(page, testInfo, 'games-v2-mobile')
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.getByTestId('games-filters').getByRole('button', { name: 'Bullet' }).click()
    await expect(page.getByTestId('game-row')).toHaveCount(0)
    await attachScreenshot(page, testInfo, 'games-v2-filtered-empty')
    await page.getByTestId('games-active-filters').getByRole('button', { name: /Reset filters/ }).click()
    await expect(rows).toHaveCount(3)
    await rows.nth(0).getByTestId('game-row-summary').click()
    await expect(page).toHaveURL(/\/games\/game-1$/)

    await page.goto('/puzzles')
    await expect(page.getByTestId('analysis-view-puzzles')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('puzzle-row')).toHaveCount(1)
    await expect(page.getByTestId('puzzle-row-game')).toHaveAttribute('href', '/games/game-1')
    await attachScreenshot(page, testInfo, 'puzzles-v2-loaded')
    await expectNoHorizontalOverflow(page)

    expect(new URL(gamesRequests[0]).pathname).toBe('/api/v2/me/games')
    expect(new URL(puzzlesRequests[0]).pathname).toBe('/api/v2/me/puzzles')
    expect(legacyRequests).toEqual([])
  })

  test('puzzles: mobile-style list, Add to Review, filters and a practice session', async ({ page }, testInfo) => {
    const puzzlesRequests: URL[] = []
    const bulkRequests: Array<{ url: URL; body: unknown }> = []
    await page.route('**/api/v2/me/puzzles**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/v2/me/puzzles') {
        const id = url.pathname.split('/').pop()!
        const item = corePuzzlesResponse().puzzles.find((p) => p.id === id)!
        await fulfillJSON(route, { puzzle: { ...item, moves: ['f3e5', 'c6e5'] } })
        return
      }
      puzzlesRequests.push(url)
      const body = corePuzzlesResponse()
      await fulfillJSON(route, url.searchParams.get('recommended') === 'true' ? { ...body, puzzles: body.puzzles.slice(0, 1), total_count: 1 } : body)
    })
    await page.route('**/api/v2/me/review-queue/items:bulk**', async (route) => {
      bulkRequests.push({ url: new URL(route.request().url()), body: route.request().postDataJSON() })
      await fulfillJSON(route, { matched: 1, added: 1, restored: 0, already_enrolled: 0, truncated: false })
    })
    const lastList = () => [...puzzlesRequests].reverse().find((u) => u.searchParams.get('limit') !== '1')!.searchParams

    await page.goto('/puzzles')
    await expect(page.getByTestId('analysis-view-puzzles')).toHaveAttribute('aria-current', 'page')
    const rows = page.getByTestId('puzzle-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('vs e2e_opponent · Move 32')
    await expect(rows.nth(0)).toContainText('Recommended')
    await expect(rows.nth(0)).toContainText('~1,650')
    await expect(page.getByTestId('analysis-practice')).toHaveText(/Practice puzzles \(2\)/)
    await expect(page.getByTestId('puzzles-add-recommended')).toHaveText(/Add recommended \(1\)/)
    await expect(page.getByTestId('puzzles-filters')).toHaveCount(0)
    await attachScreenshot(page, testInfo, 'puzzles-list')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'puzzles-list-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    await page.getByTestId('puzzles-add-recommended').click()
    await expect(page.getByTestId('puzzles-add-recommended')).toHaveText('Recommended in Review')
    expect(bulkRequests[0].body).toEqual({ recommended_only: true })
    expect(bulkRequests[0].url.searchParams.get('puzzle_source')).toBe('user_game')
    await expect(rows.nth(0).getByTestId('add-to-review')).toHaveText('In Review')
    await attachScreenshot(page, testInfo, 'puzzles-bulk-done')

    // Opening view and drawer filters narrow both the list and the practice set.
    await page.getByTestId('puzzle-view-opening').click()
    await expect.poll(() => lastList().get('phase_tag')).toBe('opening')
    await expect(page.getByTestId('analysis-practice')).toHaveText(/Practice Opening Puzzles/)
    await page.getByTestId('puzzles-filter-toggle').click()
    await page.getByTestId('puzzles-filters').getByLabel('Sort').selectOption('difficulty_desc')
    await page.getByTestId('puzzles-filters').getByRole('button', { name: 'Apply' }).click()
    await expect.poll(() => lastList().get('sort')).toBe('difficulty_desc')
    await expect(page).toHaveURL(/phase_tag=opening/)
    await attachScreenshot(page, testInfo, 'puzzles-filters')
    await page.setViewportSize({ width: 390, height: 844 })
    await attachScreenshot(page, testInfo, 'puzzles-mobile')
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 1280, height: 720 })

    // A row opens the practice session at that puzzle.
    await page.getByTestId('puzzle-view-all').click()
    await expect(rows).toHaveCount(2)
    await rows.nth(1).getByText(/Move 32/).click()
    await expect(page).toHaveURL(/\/puzzles\/practice\?.*start=1/)
    await expect(page.getByTestId('practice-progress')).toHaveText('2 / 2')
    await expect(page.getByTestId('practice-line')).toBeVisible()
    await page.waitForTimeout(1200)
    await attachScreenshot(page, testInfo, 'puzzle-practice')
    // Nxe5 plays itself; Black recaptures and the set is finished.
    const board = page.getByTestId('practice-line')
    await board.locator('[data-square="c6"]').click()
    await board.locator('[data-square="e5"]').click()
    await expect(page.getByTestId('practice-finished')).toBeVisible()
    await expect(page.getByTestId('practice-finished').getByRole('link', { name: 'Back to puzzles' })).toHaveAttribute('href', /^\/puzzles(\?|$)/)
    await page.waitForTimeout(600)
    await attachScreenshot(page, testInfo, 'puzzle-practice-finished')
    await page.getByRole('button', { name: 'Previous replay puzzle' }).click()
    await expect(page.getByTestId('practice-progress')).toHaveText('1 / 2')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(600)
    await attachScreenshot(page, testInfo, 'puzzle-practice-mobile')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'puzzle-practice-mobile-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 1280, height: 720 })

    // Other locales.
    await page.evaluate(() => window.localStorage.setItem('chessticize_locale_preference', 'zh-Hans'))
    await page.goto('/puzzles')
    await expect(page.getByTestId('analysis-practice')).toContainText('练习题目')
    await attachScreenshot(page, testInfo, 'puzzles-zh-hans')
    await page.evaluate(() => {
      window.localStorage.setItem('chessticize_locale_preference', 'de')
      document.cookie = 'chessticize_locale=de; path=/'
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(page.getByTestId('puzzle-view-recommended')).toHaveText('Zum Wiederholen empfohlen')
    await attachScreenshot(page, testInfo, 'puzzles-de-mobile')
    await expectNoHorizontalOverflow(page)
  })

  test('single-game review shows accuracy, key moments, keyboard navigation and URL state', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    await page.route('**/api/v2/me/games/game-1/review', async (route) => {
      await fulfillJSON(route, { game_id: 'game-1', status: 'analyzed', extractor_version: 'core@1.0.0', review: singleGameReview() })
    })
    await page.route('**/api/v2/me/games/game-1?**', async (route) => {
      await fulfillJSON(route, { game: { ...gamesResponse().games[0], has_review: true, pgn: SINGLE_GAME_PGN } })
    })

    await page.goto('/games/game-1')
    await expect(page.getByRole('heading', { name: 'Game Review' })).toBeVisible()
    await expect(page.getByTestId('accuracy')).toContainText('81.4')
    await expect(page.getByTestId('eval-graph')).toBeVisible()

    await page.getByRole('button', { name: '3… a6?' }).first().click()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    // Desktop: board, verdict and move list share the first screen.
    await expect(page.getByTestId('board-card')).toBeInViewport({ ratio: 0.95 })
    await expect(page.locator('[data-testid="current-move"]:visible')).toBeInViewport()
    await testInfo.attach('single-game-review-desktop-first-screen', { body: await page.screenshot(), contentType: 'image/png' })
    await expect(page).toHaveURL(/\?ply=6$/)
    await expect(page.locator('[data-testid="current-move"]:visible')).toContainText('Mistake')
    await expect(page.locator('[data-testid="current-move"]:visible').getByText('Best was Nf6')).toBeVisible()
    await expect(page.locator('[data-testid="next-key"]:visible')).toBeVisible()
    await page.waitForTimeout(300)
    await testInfo.attach('single-game-review-verdict', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('single-game-review-verdict-dark', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await attachScreenshot(page, testInfo, 'single-game-review-key-moment')

    // The mistake carries mobile's glyph badge on its destination square.
    await expect(page.getByTestId('square-badge-a6')).toHaveText('?')
    // "Why?" plays the engine's refutation back as a punishment line.
    await page.locator('[data-testid="why"]:visible').click()
    const whyLine = page.locator('[data-testid="punishment-line"]:visible')
    await expect(whyLine).toContainText('Why a6 loses', { timeout: 30_000 })
    await expect(page.locator('[data-testid="why"]:visible')).toHaveCount(0)
    await expect(page.getByTestId('square-badge-a6')).toHaveCount(0)
    await page.waitForTimeout(1200)
    await attachScreenshot(page, testInfo, 'single-game-review-why')
    await page.getByTestId('game-review-help').click()
    await expect(page.getByTestId('game-review-help-content')).toContainText('How Game Review works')
    await page.waitForTimeout(200)
    await testInfo.attach('single-game-review-help', { body: await page.screenshot(), contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await page.locator('[data-testid="close-why"]:visible').click()
    await expect(whyLine).toHaveCount(0)
    await expect(page.locator('[data-testid="why"]:visible')).toBeVisible()
    await expect(page.getByTestId('square-badge-a6')).toHaveText('?')

    // Next Key walks the key moments from the start.
    await page.goto('/games/game-1?ply=0')
    await page.locator('[data-testid="next-key"]:visible').click()
    await expect(page).toHaveURL(/\?ply=6$/)
    await page.goto('/games/game-1?ply=6')
    await expect(page.locator('[data-testid="current-move"]:visible')).toContainText('a6')

    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/\?ply=7$/)
    await page.keyboard.press('ArrowUp')
    await expect(page).toHaveURL(/\?ply=6$/)

    await page.reload()
    await expect(page.locator('[data-testid="current-move"]:visible')).toContainText('a6')
    await expectNoHorizontalOverflow(page)

    await page.setViewportSize({ width: 390, height: 844 })
    await attachScreenshot(page, testInfo, 'single-game-review-mobile')
    await page.locator('[data-testid="why"]:visible').click()
    await expect(page.locator('[data-testid="punishment-line"]:visible')).toContainText('Why a6 loses', { timeout: 30_000 })
    await page.locator('[data-testid="board-card"]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(1500)
    await testInfo.attach('single-game-review-why-mobile', { body: await page.screenshot(), contentType: 'image/png' })
    await page.locator('[data-testid="close-why"]:visible').click()
    await expectNoHorizontalOverflow(page)
    expect(legacyRequests).toEqual([])
  })

  test('single-game review falls back to move browsing when the review is not ready', async ({ page }, testInfo) => {
    await page.route('**/api/v2/me/games/game-1/review', async (route) => {
      await fulfillJSON(route, { game_id: 'game-1', status: 'not_analyzed' })
    })
    await page.route('**/api/v2/me/games/game-1?**', async (route) => {
      await fulfillJSON(route, { game: { ...gamesResponse().games[0], has_review: false, pgn: SINGLE_GAME_PGN } })
    })

    await page.goto('/games/game-1?ply=3')
    await expect(page.getByTestId('not-analyzed')).toBeVisible()
    await expect(page.getByTestId('eval-graph')).toHaveCount(0)
    await expect(page.getByTestId('current-move')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Nf3' })).toHaveAttribute('aria-current', 'step')
    await attachScreenshot(page, testInfo, 'single-game-review-not-analyzed')
  })

  test('renders Game Review from bundled v2 insights', async ({ page }, testInfo) => {
    await page.route('**/api/v2/me/games?**', async (route) => {
      await fulfillJSON(route, gamesResponse())
    })
    await page.route('**/api/v2/me/puzzles?**', async (route) => {
      await fulfillJSON(route, { puzzles: [], total_count: 12, offset: 0, limit: 1 })
    })
    const legacyRequests = collectLegacyRequests(page)
    const insightsRequests: string[] = []
    const standaloneStatsRequests: string[] = []

    await page.route('**/api/v2/me/insights/game-review**', async (route) => {
      insightsRequests.push(route.request().url())
      await fulfillJSON(route, { ...gameReviewInsightsResponse(), diagnosis: hubDiagnosis() })
    })
    await page.route('**/api/v2/me/stats/puzzles**', async (route) => {
      standaloneStatsRequests.push(route.request().url())
      await fulfillJSON(route, statsResponse())
    })

    // Analysis opens on the Games view of the hub, as on mobile.
    await page.goto('/game-review')
    await expect(page).toHaveURL(/\/games$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Games' })).toBeVisible()
    await expect(page.getByTestId('analysis-practice')).toHaveText(/Practice puzzles \(12\)/)
    await expect(page.getByTestId('analysis-view-games')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('analysis-view-puzzles')).toHaveText('Puzzles (12)')
    await expect(page.getByTestId('game-row')).toHaveCount(3)
    const insights = page.getByTestId('in-game-insights')
    await expect(insights.getByTestId('in-game-insights-headline')).toHaveText('Time trouble (60% of mistakes)')
    await expect(insights.getByRole('link', { name: 'Fork (4)' })).toHaveAttribute('href', '/puzzles?tags=fork')
    await expect(page.getByText('Experimental Feature')).toHaveCount(0)
    await attachScreenshot(page, testInfo, 'analysis-hub')
    await expectNoHorizontalOverflow(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'analysis-hub-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.getByTestId('games-filter-toggle').click()
    await expect(page.getByTestId('games-filters')).toBeVisible()
    await attachScreenshot(page, testInfo, 'analysis-hub-filters-open')
    await page.getByTestId('games-filter-toggle').click()

    // Sync shows its progress while the import refresh is in flight.
    let releaseRefresh: () => void = () => {}
    await page.route('**/api/v2/me/chess-profiles/*:refresh', async (route) => {
      await new Promise<void>((resolve) => (releaseRefresh = resolve))
      await fulfillJSON(route, importRefreshResponse())
    })
    await page.route('**/api/v2/me/import-jobs/*', async (route) => fulfillJSON(route, importJobResponse()))
    await page.getByTestId('games-sync').click()
    await expect(page.getByTestId('games-sync')).toHaveText('Syncing…')
    await attachScreenshot(page, testInfo, 'analysis-hub-syncing')
    releaseRefresh()

    await page.goto('/games')
    await page.setViewportSize({ width: 390, height: 844 })
    // On a phone the first game is on the first screen.
    await expect(page.getByTestId('game-row').first()).toBeInViewport()
    await testInfo.attach('analysis-hub-mobile-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await expectNoHorizontalOverflow(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('analysis-hub-mobile-dark-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.evaluate(() => {
      window.localStorage.setItem('chessticize_locale_preference', 'de')
      document.cookie = 'chessticize_locale=de; path=/'
    })
    await page.reload()
    await expect(page.getByTestId('analysis-view-games')).toHaveText('Partien')
    await expect(page.getByTestId('game-row').first()).toBeInViewport()
    await testInfo.attach('analysis-hub-de-mobile-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await expectNoHorizontalOverflow(page)
    await page.evaluate(() => {
      window.localStorage.setItem('chessticize_locale_preference', 'en')
      document.cookie = 'chessticize_locale=en; path=/'
    })
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.reload()

    // The deeper report is one click away, and comes back to the hub.
    await insights.getByTestId('in-game-insights-detailed').click()
    await expect(page).toHaveURL(/\/game-review\/insights$/)
    await expect(page.getByRole('heading', { name: 'Detailed Insights' })).toBeVisible()
    await expect(page.getByTestId('training-focus')).toBeVisible()
    // Let the charts finish their entry animation before capturing.
    await page.waitForTimeout(1500)
    await attachScreenshot(page, testInfo, 'detailed-insights')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'detailed-insights-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 390, height: 844 })
    await testInfo.attach('detailed-insights-mobile-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.getByRole('link', { name: 'Games', exact: true }).first().click()
    await expect(page).toHaveURL(/\/games$/)

    // The hub and the Detailed Insights page each read the bundle once.
    expect(insightsRequests.length).toBeGreaterThanOrEqual(1)
    const requestedURL = new URL(insightsRequests[0])
    expect(requestedURL.pathname).toBe('/api/v2/me/insights/game-review')
    expect(requestedURL.searchParams.get('include_stats_bundle')).toBe('true')
    expect(requestedURL.searchParams.get('platform')).toBe('lichess.org')
    expect(requestedURL.searchParams.get('username')).toBe('e2e_lichess')
    expect(standaloneStatsRequests).toEqual([])
    expect(legacyRequests).toEqual([])
  })

  test('analysis pages fit phone, tablet and desktop widths, with app-style tabs', async ({ page }, testInfo) => {
    await page.route('**/api/v2/me/games?**', async (route) => fulfillJSON(route, gamesResponse()))
    await page.route('**/api/v2/me/insights/game-review**', async (route) => fulfillJSON(route, { ...gameReviewInsightsResponse(), diagnosis: hubDiagnosis() }))
    await page.route('**/api/v2/me/puzzles**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/v2/me/puzzles') {
        const id = url.pathname.split('/').pop()!
        const item = corePuzzlesResponse().puzzles.find((p) => p.id === id)!
        await fulfillJSON(route, { puzzle: { ...item, moves: ['f3e5', 'c6e5'] } })
        return
      }
      await fulfillJSON(route, url.searchParams.get('limit') === '1' ? { ...corePuzzlesResponse(), puzzles: [] } : corePuzzlesResponse())
    })
    await page.route('**/api/v2/me/games/game-1/review', async (route) => {
      await fulfillJSON(route, { game_id: 'game-1', status: 'analyzed', extractor_version: 'core@1.0.0', review: singleGameReview() })
    })
    await page.route('**/api/v2/me/games/game-1?**', async (route) => {
      await fulfillJSON(route, { game: { ...gamesResponse().games[0], has_review: true, pgn: SINGLE_GAME_PGN } })
    })

    const sizes = [
      { name: 'phone', width: 390, height: 844 },
      { name: 'tablet', width: 768, height: 1024 },
      { name: 'laptop', width: 1280, height: 800 },
      { name: 'desktop', width: 1440, height: 900 },
    ]
    const pages = [
      { name: 'games', path: '/games', ready: () => expect(page.getByTestId('game-row').first()).toBeVisible() },
      { name: 'puzzles', path: '/puzzles', ready: () => expect(page.getByTestId('puzzle-row').first()).toBeVisible() },
      { name: 'practice', path: '/puzzles/practice', ready: () => expect(page.getByTestId('practice-session')).toBeVisible() },
      { name: 'review', path: '/games/game-1?ply=6', ready: () => expect(page.getByTestId('board-card')).toBeVisible() },
      { name: 'insights', path: '/game-review/insights', ready: () => expect(page.getByTestId('training-focus')).toBeVisible() },
    ]
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height })
      for (const target of pages) {
        await page.goto(target.path)
        await target.ready()
        await page.waitForTimeout(400)
        await expectNoHorizontalOverflow(page)
        await testInfo.attach(`${target.name}-${size.name}`, { body: await page.screenshot(), contentType: 'image/png' })
      }
      // The app's tab bar: same order, short labels that never truncate on phones.
      const tabs = size.width < 1024 ? page.locator('div.fixed.bottom-0 a') : page.locator('nav div.hidden.lg\\:flex > a')
      await expect(tabs).toHaveText(['Practice', 'Review', 'Games', 'History', 'Settings'])
      if (size.width < 1024) {
        const clipped = await tabs.evaluateAll((links) => links.filter((link) => {
          const label = link.querySelector('span')
          return !!label && label.scrollWidth > label.clientWidth
        }).length)
        expect(clipped).toBe(0)
      }
      // Games tab inactive elsewhere; the hub in dark mode; a single theme as one row.
      await page.goto('/history')
      await page.waitForTimeout(400)
      await testInfo.attach(`history-${size.name}`, { body: await page.screenshot(), contentType: 'image/png' })
      await page.goto('/games')
      await expect(page.getByTestId('game-row').first()).toBeVisible()
      await page.emulateMedia({ colorScheme: 'dark' })
      await testInfo.attach(`games-${size.name}-dark`, { body: await page.screenshot(), contentType: 'image/png' })
      await page.emulateMedia({ colorScheme: 'light' })
      await page.goto('/game-review/insights')
      const compact = page.getByTestId('compact-theme-rows').first()
      await expect(compact).toBeVisible()
      await compact.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)
      await testInfo.attach(`insights-${size.name}-single-theme`, { body: await page.screenshot(), contentType: 'image/png' })
      // Desktop review: board and verdict on the first screen.
      if (size.width >= 1280) {
        await page.goto('/games/game-1?ply=6')
        await expect(page.getByTestId('board-card')).toBeInViewport({ ratio: 0.95 })
      }
    }
  })

  test('ux capture: every page on phone and desktop', async ({ page, browser }, testInfo) => {
    test.setTimeout(240_000)
    const unstubbed = new Set<string>()
    // Lowest priority: anything not stubbed below answers 404 and is reported.
    await page.route('**/api/v2/**', async (route) => {
      unstubbed.add(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
    })
    await stubBootstrap(page)
    await page.route('**/api/v2/me/stats/attempts**', async (route) => fulfillJSON(route, dashboardAttemptStatsResponse()))
    await page.route('**/api/v2/me/stats/puzzles**', async (route) => fulfillJSON(route, statsResponse()))
    await page.route('**/api/v2/me/review-queue/stats**', async (route) => fulfillJSON(route, reviewQueueStatsResponse()))
    await page.route('**/api/v2/me/review-queue?**', async (route) => fulfillJSON(route, reviewQueueListResponse()))
    await page.route('**/api/v2/me/attempts**', async (route) => fulfillJSON(route, { attempts: [], total_count: 0, offset: 0, limit: 50 }))
    await page.route('**/api/v2/me/games?**', async (route) => fulfillJSON(route, gamesResponse()))
    await page.route('**/api/v2/me/insights/game-review**', async (route) => fulfillJSON(route, { ...gameReviewInsightsResponse(), diagnosis: hubDiagnosis() }))
    await page.route('**/api/v2/me/opening-repertoire', async (route) => {
      await fulfillJSON(route, { status: 'ready', min_games: 5, game_count: 18, core_version: 'core@1.0.0', computed_at: '2026-12-01T00:00:00Z', repertoire: repertoireFixture })
    })
    await page.route('**/api/v2/me/puzzles**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/v2/me/puzzles') {
        const id = url.pathname.split('/').pop()!
        const item = corePuzzlesResponse().puzzles.find((p) => p.id === id) ?? corePuzzlesResponse().puzzles[0]
        await fulfillJSON(route, { puzzle: { ...item, moves: ['f3e5', 'c6e5'] } })
        return
      }
      await fulfillJSON(route, corePuzzlesResponse())
    })
    await page.route('**/api/v2/me/games/game-1/review', async (route) => {
      await fulfillJSON(route, { game_id: 'game-1', status: 'analyzed', extractor_version: 'core@1.0.0', review: singleGameReview() })
    })
    await page.route('**/api/v2/me/games/game-1?**', async (route) => {
      await fulfillJSON(route, { game: { ...gamesResponse().games[0], has_review: true, pgn: SINGLE_GAME_PGN } })
    })
    await page.route('**/api/v2/me/chess-profiles', async (route) => fulfillJSON(route, { profiles: buildBootstrapResponse().profiles }))

    const signedIn = ['/puzzle-sprint', '/puzzle-sprint/custom', '/review-queue', '/history', '/games', '/openings', '/puzzles', '/puzzles/practice', '/games/game-1?ply=6', '/game-review/insights', '/settings']
    const sizes = [
      { name: 'phone', width: 390, height: 844 },
      { name: 'desktop', width: 1440, height: 900 },
    ]
    const shot = async (target: Page, name: string) => {
      await target.waitForTimeout(900)
      await expectNoHorizontalOverflow(target)
      await testInfo.attach(name, { body: await target.screenshot({ fullPage: true }), contentType: 'image/png' })
    }
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height })
      for (const path of signedIn) {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        await shot(page, `${size.name}${path.replace(/[/?=&]+/g, '-')}`)
      }
    }
    // Phone dark mode for the main tabs.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'dark' })
    for (const path of ['/puzzle-sprint', '/review-queue', '/games', '/history', '/settings']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await shot(page, `phone-dark${path.replace(/[/?=&]+/g, '-')}`)
    }

    // Signed out.
    const anon = await browser.newPage({ baseURL: testInfo.project.use.baseURL })
    for (const size of sizes) {
      await anon.setViewportSize({ width: size.width, height: size.height })
      for (const path of ['/', '/auth', '/privacy', '/offline']) {
        await anon.goto(path)
        await anon.waitForLoadState('networkidle')
        await shot(anon, `${size.name}-signed-out${path === '/' ? '-home' : path.replace(/\//g, '-')}`)
      }
    }
    await anon.close()
    await testInfo.attach('unstubbed-api', { body: [...unstubbed].sort().join('\n') || '(none)', contentType: 'text/plain' })
  })

  test('analysis hub states: no account, import running or failed, and too few games for insights', async ({ page }, testInfo) => {
    await page.route('**/api/v2/me/puzzles?**', async (route) => fulfillJSON(route, { puzzles: [], total_count: 0, offset: 0, limit: 1 }))
    const noPuzzleGames = gamesResponse()
    noPuzzleGames.games = noPuzzleGames.games.map((game) => ({ ...game, puzzle_count: 0 }))
    await page.route('**/api/v2/me/games?**', async (route) => fulfillJSON(route, noPuzzleGames))
    await page.route('**/api/v2/me/insights/game-review**', async (route) => fulfillJSON(route, gameReviewInsightsResponse()))

    // Too few analyzed games: the card asks for more, and there is no Practice without puzzles.
    await page.goto('/games')
    await expect(page.getByTestId('in-game-insights-headline')).toHaveText('Analyze more games')
    await expect(page.getByTestId('analysis-view-puzzles')).toHaveText('Puzzles (0)')
    await expect(page.getByTestId('analysis-practice')).toHaveCount(0)
    await attachScreenshot(page, testInfo, 'analysis-hub-insights-pending')

    // No chess account yet.
    await stubBootstrap(page, buildBootstrapResponse({ profiles: [] }))
    await page.goto('/games')
    await expect(page.getByTestId('analysis-connect-profile')).toBeVisible()
    await attachScreenshot(page, testInfo, 'analysis-hub-no-account')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'analysis-hub-no-account-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    // Connected, importing, then failed.
    let importState: 'running' | 'failed' = 'running'
    await stubBootstrap(page, pendingImportBootstrapResponse())
    await page.route('**/api/v2/me/import-status', async (route) => fulfillJSON(route, importStatusResponse(importState)))
    await page.goto('/games')
    await expect(page.getByRole('button', { name: 'Import Running' })).toBeDisabled()
    await attachScreenshot(page, testInfo, 'analysis-hub-import-running')
    importState = 'failed'
    await page.reload()
    await expect(page.getByRole('button', { name: 'Retry Import' })).toBeEnabled()
    await attachScreenshot(page, testInfo, 'analysis-hub-import-failed')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.setViewportSize({ width: 390, height: 844 })
    await testInfo.attach('analysis-hub-import-failed-mobile-dark', { body: await page.screenshot(), contentType: 'image/png' })
    await expectNoHorizontalOverflow(page)
  })

  test('starts Game Review import refresh through v2 without legacy requests', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const bootstrapRequests: string[] = []
    const importStatusRequests: string[] = []
    const importJobRequests: string[] = []
    const refreshRequests: Array<{ url: string; method: string }> = []

    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.pathname === '/api/v2/me/bootstrap') {
        bootstrapRequests.push(request.url())
      }
    })
    await page.route('**/api/v2/me/import-status', async (route) => {
      importStatusRequests.push(route.request().url())
      await fulfillJSON(route, importStatusResponse(importStatusRequests.length === 1 ? 'not_started' : 'queued'))
    })
    await page.route('**/api/v2/me/chess-profiles/*:refresh', async (route) => {
      refreshRequests.push({
        url: route.request().url(),
        method: route.request().method(),
      })
      await fulfillJSON(route, importRefreshResponse())
    })
    await page.route('**/api/v2/me/import-jobs/*', async (route) => {
      importJobRequests.push(route.request().url())
      await fulfillJSON(route, importJobResponse())
    })

    await page.goto('/game-review')

    await expect(page).toHaveURL(/\/games$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Games' })).toBeVisible()
    await expect(page.getByText('Game Import Pending')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start Import' })).toBeVisible()
    await attachScreenshot(page, testInfo, 'game-review-import-ready')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('button', { name: 'Start Import' }).click()
    await expect(page.getByRole('button', { name: 'Import Queued' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Games imported: 12' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Games analyzed: 8' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Puzzles generated: 0' })).toBeVisible()
    await attachScreenshot(page, testInfo, 'game-review-import-queued')
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const mobileImported = page.getByRole('group', { name: 'Games imported: 12' })
    const mobileAnalyzed = page.getByRole('group', { name: 'Games analyzed: 8' })
    const mobileGenerated = page.getByRole('group', { name: 'Puzzles generated: 0' })
    await mobileGenerated.evaluate(element => element.scrollIntoView({ block: 'center' }))
    await expect(mobileImported).toBeVisible()
    await expect(mobileAnalyzed).toBeVisible()
    await expect(mobileGenerated).toBeVisible()
    await expectNoMobileBottomNavOverlap(page, mobileGenerated)
    await attachScreenshot(page, testInfo, 'game-review-import-queued-mobile')
    await expectNoHorizontalOverflow(page)

    expect(importStatusRequests).toHaveLength(2)
    expect(importJobRequests).toEqual([
      expect.stringContaining('/api/v2/me/import-jobs/job-import-1'),
    ])
    expect(bootstrapRequests.length).toBeGreaterThanOrEqual(1)
    expect(importStatusRequests.every(requestURL => new URL(requestURL).pathname === '/api/v2/me/import-status')).toBe(true)
    expect(refreshRequests).toEqual([
      {
        url: expect.stringContaining('/api/v2/me/chess-profiles/profile-pending:refresh'),
        method: 'POST',
      },
    ])
    expect(legacyRequests).toEqual([])
  })

  test('renders Review Queue from v2 queue endpoints and draws a review batch', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const statsRequests: string[] = []
    const listRequests: string[] = []
    const drawBodies: unknown[] = []
    const attemptBodies: unknown[] = []

    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      statsRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      listRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueListResponse())
    })
    await page.route('**/api/v2/me/review-queue/puzzles:draw', async (route) => {
      drawBodies.push(route.request().postDataJSON())
      await fulfillJSON(route, reviewQueueDrawResponse())
    })
    await page.route('**/api/v2/me/review-queue/attempts', async (route) => {
      attemptBodies.push(route.request().postDataJSON())
      await fulfillJSON(route, reviewQueueAttemptResponse())
    })

    await page.route('**/api/v2/me/stats/attempts**', async (route) => {
      await fulfillJSON(route, dashboardAttemptStatsResponse())
    })
    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=user_game&theme_groups=missed_attack')

    await expect(page.getByRole('heading', { name: 'Review', level: 1 })).toBeVisible()
    await expect(page.getByText("Today's Review Progress")).toBeVisible()
    await expect(page.getByLabel('Source')).toHaveValue('user_game')
    await expect(page.getByTestId('review-schedule-list')).toBeVisible()
    // The due count lives on the Review tab badge (no separate pill on the page).
    await expect(page.getByTestId('review-due-badge')).toContainText('2')
    await page.getByRole('button', { name: 'Start Review' }).click()
    await expect(page.getByText('Review Session')).toBeVisible()
    // Pick candidate move e2e4 directly on the chessboard (no side buttons!)
    await page.locator('[data-square="e4"]').click()
    await expect(page.getByText('Review Complete')).toBeVisible()
    await attachScreenshot(page, testInfo, 'review-queue-v2-loaded')
    await expectNoHorizontalOverflow(page)

    expect(statsRequests.length).toBeGreaterThanOrEqual(1)
    // The nav's due-count badge also reads the stats (without filters); check the page's own request.
    const statsURL = new URL(statsRequests.find((url) => new URL(url).search !== '') ?? statsRequests[0])
    expect(statsURL.pathname).toBe('/api/v2/me/review-queue/stats')
    expect(statsURL.searchParams.get('mode')).toBe('arrow_duel')
    expect(statsURL.searchParams.get('puzzle_source')).toBe('user_game')
    expect(statsURL.searchParams.get('theme_groups')).toBe('missed_attack')
    expect(listRequests.length).toBeGreaterThanOrEqual(1)
    const listURL = new URL(listRequests[0])
    expect(listURL.pathname).toBe('/api/v2/me/review-queue')
    expect(listURL.searchParams.get('mode')).toBe('arrow_duel')
    expect(listURL.searchParams.get('puzzle_source')).toBe('user_game')
    expect(listURL.searchParams.get('due')).toBe('now')
    expect(listURL.searchParams.get('theme_groups')).toBe('missed_attack')
    expect(drawBodies).toEqual([
      {
        mode: 'arrow_duel',
        puzzle_source: 'user_game',
        limit: 5,
        theme_groups: ['missed_attack'],
      },
    ])
    expect(attemptBodies).toHaveLength(1)
    expect(attemptBodies[0]).toMatchObject({
      attempts: [{
        review_item_id: 'drawn-review-item',
        puzzle_source: 'user_game',
        puzzle_id: 'drawn-review-puzzle',
        mode: 'arrow_duel',
        chosen_move: 'e2e4',
        was_correct: true,
      }],
    })
    const submittedCandidates = (attemptBodies[0] as { attempts: Array<{ candidate_moves: string[] }> }).attempts[0].candidate_moves
    expect([...submittedCandidates].sort()).toEqual(['e2e3', 'e2e4'])
    expect(legacyRequests).toEqual([])
  })

  test('a wrong Arrow Duel review answer plays back the punishment line', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const attemptBodies: unknown[] = []
    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      await fulfillJSON(route, reviewQueueListResponse())
    })
    await page.route('**/api/v2/me/review-queue/puzzles:draw', async (route) => {
      await fulfillJSON(route, { puzzles: [punishmentReviewPuzzle()] })
    })
    await page.route('**/api/v2/me/review-queue/attempts', async (route) => {
      attemptBodies.push(route.request().postDataJSON())
      await fulfillJSON(route, reviewQueueAttemptResponse())
    })
    await page.route('**/api/v2/me/stats/attempts**', async (route) => {
      await fulfillJSON(route, dashboardAttemptStatsResponse())
    })

    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=user_game&theme_groups=missed_attack')
    await page.getByRole('button', { name: 'Start Review' }).click()
    await expect(page.getByText('Review Session')).toBeVisible()
    // Choose the losing candidate (…Nf6??) on the board.
    await page.locator('[data-square="f6"]').click()

    const line = page.getByTestId('punishment-line')
    await expect(line).toBeVisible()
    await expect(line).toContainText('Why Nf6 loses')
    // Auto-play walks through Nf6 and Qxf7#, then offers a replay.
    await expect(line.getByRole('button', { name: 'Qxf7#' })).toHaveAttribute('aria-current', 'step', { timeout: 10_000 })
    await expect(line.getByRole('button', { name: 'Replay' })).toBeVisible()
    // Black chose between the arrows, so Black stays at the bottom during playback.
    const a1 = await page.locator('[data-square="a1"]').boundingBox()
    const a8 = await page.locator('[data-square="a8"]').boundingBox()
    expect(a1!.y).toBeLessThan(a8!.y)
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line')

    // The duel prompt is gone once the arrows are.
    await expect(page.getByText('Tap the better arrow')).toHaveCount(0)

    await page.keyboard.press('ArrowLeft')
    await expect(line.getByRole('button', { name: 'Nf6' })).toHaveAttribute('aria-current', 'step')
    // The losing move stays highlighted on the board after stepping back.
    await expect(page.locator('[data-square="f6"][style*="239, 68, 68"], [data-square="f6"] [style*="239, 68, 68"]')).toHaveCount(1)
    await page.waitForTimeout(400) // let the board animation settle
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line-stepped-back')
    await page.keyboard.press('ArrowRight')
    await expect(line.getByRole('button', { name: 'Qxf7#' })).toHaveAttribute('aria-current', 'step')
    await expectNoHorizontalOverflow(page)

    // Replay shows the playing state.
    await line.getByRole('button', { name: 'Replay' }).click()
    await expect(line.getByRole('button', { name: 'Pause' })).toBeVisible()
    await page.waitForTimeout(400) // let the board animation settle
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line-playing')
    await line.getByRole('button', { name: 'Pause' }).click()
    await expect(line.getByRole('button', { name: 'Play' })).toBeVisible()

    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(line).toBeVisible()
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line-mobile')
    await expectNoHorizontalOverflow(page)

    expect(attemptBodies[0]).toMatchObject({ attempts: [{ mode: 'arrow_duel', chosen_move: 'g8f6', was_correct: false }] })
    expect(legacyRequests).toEqual([])
  })

  test('punishment line fits a long-copy locale on mobile', async ({ page }, testInfo) => {
    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      await fulfillJSON(route, reviewQueueListResponse())
    })
    await page.route('**/api/v2/me/review-queue/puzzles:draw', async (route) => {
      await fulfillJSON(route, { puzzles: [punishmentReviewPuzzle()] })
    })
    await page.route('**/api/v2/me/review-queue/attempts', async (route) => {
      await fulfillJSON(route, reviewQueueAttemptResponse())
    })
    await page.route('**/api/v2/me/stats/attempts**', async (route) => {
      await fulfillJSON(route, dashboardAttemptStatsResponse())
    })
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=user_game&theme_groups=missed_attack')
    await page.evaluate(() => {
      window.localStorage.setItem('chessticize_locale_preference', 'de')
      document.cookie = 'chessticize_locale=de; path=/'
    })
    await page.reload()
    await page.getByRole('button', { name: 'Wiederholung starten' }).click()
    await page.locator('[data-square="f6"]').click()
    const line = page.getByTestId('punishment-line')
    await expect(line).toContainText('Warum Nf6 verliert')
    await expect(line.getByRole('button', { name: 'Erneut abspielen' })).toBeVisible({ timeout: 10_000 })
    await attachScreenshot(page, testInfo, 'review-arrow-duel-punishment-line-de-mobile')
    await expectNoHorizontalOverflow(page)
  })

  test('answers on a board rendered with a custom piece set', async ({ page }, testInfo) => {
    await page.addInitScript(() => window.localStorage.setItem('chessticize_piece_set', 'merida'))
    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      await fulfillJSON(route, reviewQueueListResponse())
    })
    await page.route('**/api/v2/me/review-queue/puzzles:draw', async (route) => {
      await fulfillJSON(route, reviewQueueDrawResponse())
    })
    await page.route('**/api/v2/me/review-queue/attempts', async (route) => {
      await fulfillJSON(route, reviewQueueAttemptResponse())
    })
    await page.route('**/api/v2/me/stats/attempts**', async (route) => {
      await fulfillJSON(route, dashboardAttemptStatsResponse())
    })

    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=user_game&theme_groups=missed_attack')
    await page.getByRole('button', { name: 'Start Review' }).click()
    await expect(page.locator('img[data-piece-set="merida"]')).toHaveCount(32)
    await attachScreenshot(page, testInfo, 'review-board-merida')
    await page.locator('[data-square="e4"]').click()
    await expect(page.getByText('Review Complete')).toBeVisible()
  })

  test('opening repertoire: color, continuations, keyboard, findings and URL state', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    await page.route('**/api/v2/me/opening-repertoire', async (route) => {
      await fulfillJSON(route, { status: 'ready', min_games: 5, game_count: 18, core_version: 'core@1.0.0', computed_at: '2026-12-01T00:00:00Z', repertoire: repertoireFixture })
    })

    await page.goto('/openings')
    await expect(page.getByTestId('analysis-view-openings')).toHaveAttribute('aria-current', 'page')
    // Defaults to the color with more games (Black: 10 vs White: 8).
    await expect(page.getByTestId('openings-color-black')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('openings-section-tacticalBlindSpots')).toContainText('1. d4')
    await expect(page.getByTestId('openings-section-positionalBlindSpots')).toContainText('1. e4 c6 2. d4')

    // Explorer: click a reply, then the keyboard walks the tree.
    const continuations = page.getByTestId('openings-continuations')
    await continuations.getByRole('button', { name: /^e4:/ }).click()
    await expect(page).toHaveURL(/color=black&line=e4$/)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/line=e4%2Cc6$|line=e4,c6$/)
    await page.keyboard.press('ArrowDown')
    await expect(continuations.getByRole('button').first()).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/line=e4%2Cc6%2Cd4$|line=e4,c6,d4$/)
    await page.keyboard.press('ArrowLeft')
    await expect(page).toHaveURL(/line=e4%2Cc6$|line=e4,c6$/)

    // A focused finding activates with Enter (the page's keys don't hijack it) and opens its position.
    const leaks = page.getByTestId('openings-section-activeLeaks')
    const leak = leaks.getByRole('button', { name: /1\. e4 c6 2\. d4 d5 3\. e5/ })
    await leak.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/line=e4%2Cc6%2Cd4%2Cd5%2Ce5$|line=e4,c6,d4,d5,e5$/)
    await expect(leak).toHaveAttribute('aria-current', 'location')
    await expect(leaks).toContainText('Played c5')
    await expect(leaks).toContainText('Best Bf5')
    await expect(leaks).toContainText('Refutation: 4. dxc5 e6 5. Be3')
    // Focus moved to the board, so ← keeps walking the tree.
    await page.keyboard.press('ArrowLeft')
    await expect(page).toHaveURL(/line=e4%2Cc6%2Cd4%2Cd5$|line=e4,c6,d4,d5$/)
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/line=e4%2Cc6%2Cd4%2Cd5%2Ce5$|line=e4,c6,d4,d5,e5$/)
    await expect(page.getByTestId('openings-node')).toContainText('50%')
    await expect(page.getByTestId('openings-game-link').first()).toHaveAttribute('href', /^\/games\/game-\d+-\d+\?ply=5$/)
    await expect(page.getByTestId('openings-puzzles')).toHaveAttribute('href', '/puzzles?phase_tag=opening')
    await page.waitForTimeout(300)
    await attachScreenshot(page, testInfo, 'openings-desktop-leak')
    await page.getByTestId('openings-help').click()
    const openingsHelp = page.getByTestId('openings-help-content')
    await expect(openingsHelp).toContainText('How Openings works')
    await expect(openingsHelp).toContainText('Active Leaks')
    await expect(openingsHelp).toContainText('Past leaks you haven')
    await page.waitForTimeout(200)
    await testInfo.attach('openings-help', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('openings-help-dark', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.keyboard.press('Escape')
    await expect(openingsHelp).toHaveCount(0)
    // Short and narrow screens: the popover stays inside the viewport and scrolls.
    for (const size of [{ width: 1280, height: 560 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size)
      await page.getByTestId('openings-help').click()
      const box = await openingsHelp.boundingBox()
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height + 1)
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1)
      await page.waitForTimeout(200)
      await testInfo.attach(`openings-help-${size.width}x${size.height}`, { body: await page.screenshot(), contentType: 'image/png' })
      await page.keyboard.press('Escape')
    }
    await page.setViewportSize({ width: 1280, height: 720 })
    await expectNoHorizontalOverflow(page)

    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'openings-desktop-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    // A leaf position and White's watchlist / fixed habits.
    await page.getByTestId('openings-color-white').click()
    await expect(page).toHaveURL(/color=white$/)
    await page.getByTestId('openings-section-resolvedHabits').getByRole('button').first().click()
    await expect(page.getByTestId('openings-section-workingTraps')).toContainText('Played g4')
    await page.goto('/openings?color=white&line=d4,d5,Nc3,Nf6,Bf4')
    await expect(page.getByTestId('openings-leaf')).toBeVisible()

    // Mobile: a finding far below the board brings the board back into view.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/openings?color=black')
    const mobileLeak = page.getByTestId('openings-section-activeLeaks').getByRole('button').first()
    await mobileLeak.scrollIntoViewIfNeeded()
    await mobileLeak.click()
    await expect(page).toHaveURL(/line=e4%2Cc6%2Cd4%2Cd5%2Ce5$|line=e4,c6,d4,d5,e5$/)
    await expect.poll(() => page.locator('[data-square="a1"]').evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(844)
    await page.waitForTimeout(400)
    await testInfo.attach('openings-mobile-after-finding', { body: await page.screenshot(), contentType: 'image/png' })
    await page.reload()
    await expect(page.getByTestId('openings-line')).toContainText('e5')
    await attachScreenshot(page, testInfo, 'openings-mobile')
    await expectNoHorizontalOverflow(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'openings-mobile-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    // Tablet: the board stays a reasonable size in the single column.
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.reload()
    await expect(page.getByTestId('openings-line')).toContainText('e5')
    const boardWidth = await page.locator('[data-square="a1"]').evaluate((el) => el.getBoundingClientRect().width * 8)
    expect(boardWidth).toBeLessThanOrEqual(520)
    await attachScreenshot(page, testInfo, 'openings-tablet')
    await expectNoHorizontalOverflow(page)
    expect(legacyRequests).toEqual([])
  })

  test('opening repertoire shows a per-color empty state', async ({ page }, testInfo) => {
    const few = JSON.parse(JSON.stringify(repertoireFixture))
    few.trees.white.totalGames = 3
    await page.route('**/api/v2/me/opening-repertoire', async (route) => {
      await fulfillJSON(route, { status: 'ready', min_games: 5, game_count: 13, repertoire: few })
    })
    await page.goto('/openings?color=white')
    await expect(page.getByTestId('openings-color-empty')).toContainText('Import at least 5 games as White')
    await attachScreenshot(page, testInfo, 'openings-color-empty')
  })

  test('an opening finding drills its game puzzle and adds it to Review', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const listQueries: string[] = []
    const enrollBodies: unknown[] = []
    // Black's leak after 1.e4 c6 2.d4 d5 3.e5: played 3...c5, best 3...Bf5.
    const leakFen = 'rnbqkbnr/pp2pppp/2p5/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3'
    const openingPuzzle = {
      id: 'op-1',
      puzzle_source: 'user_game',
      game_id: 'game-op-1',
      game_move: 3,
      game_phase: 'opening',
      fen: leakFen,
      moves: ['c6c5', 'd4c5'],
      theme: 'own_mistake_punished',
      theme_group: 'own_mistake_punished',
      user_color: 'black',
      puzzle_color: 'white',
      zugzwang: false,
      tags: [],
      puzzle_kind: 'arrow_duel',
      game: { id: 'game-op-1', platform: 'lichess.org', username: 'e2e_lichess', game_time: now, time_control: '5+0', time_class: 'blitz', rated: true, result: 'resign' },
      created_at: now,
      updated_at: now,
    }
    await page.route('**/api/v2/me/opening-repertoire', async (route) => {
      await fulfillJSON(route, { status: 'ready', min_games: 5, game_count: 18, core_version: 'core@1.0.0', computed_at: '2026-12-01T00:00:00Z', repertoire: repertoireFixture })
    })
    await page.route('**/api/v2/me/puzzles**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/me/puzzles')) {
        // The hub header's count read (limit=1) is not the finding lookup.
        if (url.searchParams.get('limit') !== '1') listQueries.push(url.search)
        await fulfillJSON(route, { puzzles: [openingPuzzle], total_count: 1, offset: 0, limit: 100 })
        return
      }
      await fulfillJSON(route, {
        puzzle: { ...openingPuzzle, arrow_duel: { blunder_move: 'c6c5', best_move: 'c8f5', punishment_line: ['d4c5'] }, review_modes: enrollBodies.length ? ['arrow_duel'] : [] },
      })
    })
    await page.route('**/api/v2/me/review-queue/items', async (route) => {
      enrollBodies.push(route.request().postDataJSON())
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ review_item_id: 'review-op-1', mode: 'arrow_duel', status: 'added', next_due_at: now }) })
    })

    await page.goto('/openings?color=black&line=e4,c6,d4,d5,e5')
    const drill = page.getByTestId('openings-drill-arrow_duel')
    await expect(drill).toHaveAttribute('href', '/puzzles/op-1?practice=arrow_duel')
    expect(listQueries[0]).toContain('user_color=black')
    expect(listQueries[0]).toContain('include_solution=true')
    await page.waitForTimeout(300)
    await attachScreenshot(page, testInfo, 'openings-finding-puzzle-actions')

    const add = page.getByTestId('openings-position-puzzle').getByTestId('add-to-review')
    await add.click()
    await expect(add).toHaveText('In Review')
    expect(enrollBodies).toEqual([{ puzzle_source: 'user_game', puzzle_id: 'op-1', mode: 'arrow_duel' }])
    await attachScreenshot(page, testInfo, 'openings-finding-in-review')
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'openings-finding-in-review-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    // Positions without a finding have no puzzle actions.
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByTestId('openings-position-puzzle')).toHaveCount(0)
    // Coming back keeps the enrolled state without another request.
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('openings-position-puzzle').getByTestId('add-to-review')).toHaveText('In Review')
    expect(listQueries).toHaveLength(1)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTestId('openings-node').scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    await testInfo.attach('openings-finding-in-review-mobile', { body: await page.screenshot(), contentType: 'image/png' })
    await expectNoHorizontalOverflow(page)
    await page.setViewportSize({ width: 1280, height: 900 })

    // The drill opens the puzzle with its Arrow Duel ready.
    await page.goto('/puzzles/op-1?practice=arrow_duel')
    const duel = page.getByTestId('practice-arrow_duel')
    await expect(duel).toBeVisible()
    await expect(page.getByTestId('add-to-review')).toHaveText('In Review')
    await duel.locator('[data-square="c5"]').click()
    await expect(duel.getByRole('status')).toContainText('Incorrect')
    await page.waitForTimeout(300)
    await page.getByTestId('practice-arrow_duel-button').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(200)
    await testInfo.attach('puzzle-practice-arrow-duel-missed-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await duel.getByRole('button', { name: 'Try Again' }).click()
    await duel.locator('[data-square="f5"]').click()
    await expect(duel.getByRole('status')).toContainText('Correct')

    // Line Drill: the setup move (3...c5) plays itself, then White finds dxc5.
    await page.getByTestId('practice-line-button').click()
    const line = page.getByTestId('practice-line')
    await expect(line).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(1200)
    await page.getByTestId('practice-arrow_duel-button').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await page.mouse.wheel(0, -120)
    await page.waitForTimeout(300)
    await testInfo.attach('puzzle-practice-line-mobile-viewport', { body: await page.screenshot(), contentType: 'image/png' })
    await attachScreenshot(page, testInfo, 'puzzle-practice-line-mobile')
    await expectNoHorizontalOverflow(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await attachScreenshot(page, testInfo, 'puzzle-practice-line-mobile-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    expect(legacyRequests).toEqual([])
  })

  test('opening repertoire shows the not-enough-games and pending states', async ({ page }, testInfo) => {
    let body: Record<string, unknown> = { status: 'not_enough_games', min_games: 5, game_count: 3 }
    await page.route('**/api/v2/me/opening-repertoire', async (route) => {
      await fulfillJSON(route, body)
    })
    await page.goto('/openings')
    await expect(page.getByTestId('openings-not-enough')).toContainText('Import at least 5 games to map your repertoire (3 so far).')
    await attachScreenshot(page, testInfo, 'openings-not-enough')

    body = { status: 'pending', min_games: 5, game_count: 40 }
    await page.reload()
    await expect(page.getByTestId('openings-pending')).toContainText('Building your repertoire')
    await attachScreenshot(page, testInfo, 'openings-pending')
  })

  test('renders Lichess arrow-duel Review Queue from v2 queue endpoints without theme scope', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const statsRequests: string[] = []
    const listRequests: string[] = []

    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      statsRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      listRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueListResponse({ puzzleSource: 'lichess' }))
    })

    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=lichess&due=all&theme_groups=missed_attack')

    await expect(page.getByRole('heading', { name: 'Review', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Mode')).toHaveValue('arrow_duel')
    await expect(page.getByLabel('Source')).toHaveValue('lichess')
    await expect(page.getByLabel('Due')).toHaveValue('all')
    await expect(page.getByLabel('Theme Scope')).toBeDisabled()
    await expect(page.getByTestId('review-schedule-list')).toBeVisible()
    await attachScreenshot(page, testInfo, 'review-queue-lichess-arrow-duel-v2-loaded')
    await expectNoHorizontalOverflow(page)

    expect(statsRequests.length).toBeGreaterThanOrEqual(1)
    // The nav's due-count badge also reads the stats (without filters); check the page's own request.
    const statsURL = new URL(statsRequests.find((url) => new URL(url).search !== '') ?? statsRequests[0])
    expect(statsURL.pathname).toBe('/api/v2/me/review-queue/stats')
    expect(statsURL.searchParams.get('mode')).toBe('arrow_duel')
    expect(statsURL.searchParams.get('puzzle_source')).toBe('lichess')
    expect(statsURL.searchParams.has('theme_groups')).toBe(false)
    expect(listRequests.length).toBeGreaterThanOrEqual(1)
    const listURL = new URL(listRequests[0])
    expect(listURL.pathname).toBe('/api/v2/me/review-queue')
    expect(listURL.searchParams.get('mode')).toBe('arrow_duel')
    expect(listURL.searchParams.get('puzzle_source')).toBe('lichess')
    expect(listURL.searchParams.get('due')).toBe('all')
    expect(listURL.searchParams.has('theme_groups')).toBe(false)
    expect(legacyRequests).toEqual([])
  })

  test('excludes a drawn Review Queue item through v2', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    const statsRequests: string[] = []
    const listRequests: string[] = []
    const drawBodies: unknown[] = []
    const excludeRequests: Array<{ url: string; body: unknown }> = []

    await page.route('**/api/v2/me/review-queue/stats**', async (route) => {
      statsRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueStatsResponse())
    })
    await page.route('**/api/v2/me/review-queue?**', async (route) => {
      listRequests.push(route.request().url())
      await fulfillJSON(route, reviewQueueListResponse())
    })
    await page.route('**/api/v2/me/review-queue/puzzles:draw', async (route) => {
      drawBodies.push(route.request().postDataJSON())
      await fulfillJSON(route, reviewQueueDrawResponse())
    })
    await page.route('**/api/v2/me/review-queue/items/*:exclude', async (route) => {
      excludeRequests.push({
        url: route.request().url(),
        body: route.request().postDataJSON(),
      })
      await fulfillJSON(route, reviewQueueExcludeResponse())
    })

    await page.goto('/review-queue?mode=arrow_duel&puzzle_source=user_game&theme_groups=missed_attack')

    await expect(page.getByRole('heading', { name: 'Review', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Source')).toHaveValue('user_game')
    await expect(page.getByTestId('review-schedule-list')).toBeVisible()
    await page.getByRole('button', { name: 'Start Review' }).click()
    await expect(page.getByText('Review Session')).toBeVisible()
    await page.getByRole('button', { name: 'Exclude' }).click()
    await expect(page.getByText('Position excluded from review.')).toBeVisible()
    await attachScreenshot(page, testInfo, 'review-queue-v2-excluded')
    await expectNoHorizontalOverflow(page)

    expect(statsRequests.length).toBeGreaterThanOrEqual(1)
    // The nav's due-count badge also reads the stats (without filters); check the page's own request.
    const statsURL = new URL(statsRequests.find((url) => new URL(url).search !== '') ?? statsRequests[0])
    expect(statsURL.pathname).toBe('/api/v2/me/review-queue/stats')
    expect(statsURL.searchParams.get('mode')).toBe('arrow_duel')
    expect(statsURL.searchParams.get('puzzle_source')).toBe('user_game')
    expect(statsURL.searchParams.get('theme_groups')).toBe('missed_attack')
    expect(listRequests.length).toBeGreaterThanOrEqual(1)
    expect(drawBodies).toEqual([
      {
        mode: 'arrow_duel',
        puzzle_source: 'user_game',
        limit: 5,
        theme_groups: ['missed_attack'],
      },
    ])
    expect(excludeRequests).toEqual([
      {
        url: expect.stringContaining('/api/v2/me/review-queue/items/drawn-review-item:exclude'),
        body: { reason: 'not_relevant' },
      },
    ])
    expect(legacyRequests).toEqual([])
  })

  test('history practice plays back the punishment line after a wrong Arrow Duel answer', async ({ page }, testInfo) => {
    const puzzle = punishmentReviewPuzzle()
    await page.route('**/api/v2/me/attempts**', async (route) => {
      await fulfillJSON(route, {
        attempts: [{
          attempt_id: 'hist-duel',
          puzzle_source: 'user_game',
          puzzle_id: 'duel-puzzle',
          mode: 'arrow_duel',
          context: 'review',
          was_correct: false,
          chosen_move: 'g8f6',
          time_taken_ms: 3000,
          attempted_at: new Date().toISOString(),
          fen: puzzle.fen,
          solution_moves: puzzle.solution_moves,
          rating: 1210,
          themes: ['mate'],
          candidate_moves: puzzle.candidate_moves,
          correct_move: puzzle.correct_move,
          punishment_line: puzzle.punishment_line,
        }],
        total_count: 1,
        offset: 0,
        limit: 50,
      })
    })

    await page.goto('/history')
    await page.getByText('Elo 1210').click()
    await page.locator('[data-square="f6"]').click()
    const line = page.getByTestId('punishment-line')
    await expect(line).toContainText('Why Nf6 loses')
    await expect(line.getByRole('button', { name: 'Qxf7#' })).toHaveAttribute('aria-current', 'step', { timeout: 10_000 })
    await attachScreenshot(page, testInfo, 'history-arrow-duel-punishment-line')

    // Try again restores the duel.
    await page.getByRole('button', { name: 'Try Again' }).click()
    await expect(line).toHaveCount(0)
    await expect(page.getByText('Tap the better arrow')).toBeVisible()
  })

  test('renders Puzzle History from v2 attempts endpoint and opens position analyzer', async ({ page }, testInfo) => {
    const legacyRequests = collectLegacyRequests(page)
    await page.route('**/api/v2/me/attempts**', async (route) => {
      await fulfillJSON(route, {
        attempts: [
          {
            attempt_id: 'hist-1',
            puzzle_source: 'lichess',
            puzzle_id: 'lichess-1',
            mode: 'regular',
            context: 'sprint',
            was_correct: false,
            user_moves: ['f1c4'],
            time_taken_ms: 4200,
            attempted_at: now,
            fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
            solution_moves: ['f1b5', 'a7a6'],
            rating: 1450,
            themes: ['pin'],
          },
        ],
        total_count: 1,
        offset: 0,
        limit: 50,
      })
    })

    await page.goto('/history')
    await expect(page.getByRole('heading', { name: 'Puzzle History', level: 1 })).toBeVisible()
    await expect(page.getByText('Regular Puzzle')).toBeVisible()
    await expect(page.getByText('Elo 1450')).toBeVisible()
    await attachScreenshot(page, testInfo, 'history-v2-loaded')

    // Opening a history item enters free-solve practice mode first, then Analyze opens Stockfish
    await page.getByText('Regular Puzzle').click()
    await expect(page.getByRole('button', { name: 'Analyze' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to Practice' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Analyze' }).click()
    await expect(page.getByRole('button', { name: 'Back to Practice' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    expect(legacyRequests).toEqual([])
  })
})

async function stubBootstrap(page: Page, response = buildBootstrapResponse()) {
  await page.route('**/api/v2/me/bootstrap', async (route) => {
    await fulfillJSON(route, response)
  })
}

function buildBootstrapResponse(overrides: Record<string, unknown> = {}) {
  return {
    ...bootstrapResponse,
    ...overrides,
  }
}

function dashboardAttemptStatsResponse() {
  const today = new Date()
  const series = []
  for (let daysAgo = 3; daysAgo >= 0; daysAgo -= 1) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
    day.setUTCDate(day.getUTCDate() - daysAgo)
    series.push(attemptStatsSeriesPoint(day.toISOString(), 1))
  }

  return {
    summary: {
      attempt_count: 4,
      correct_count: 4,
      incorrect_count: 0,
      accuracy: 1,
      timed_attempt_count: 0,
      average_time_ms: 0,
    },
    buckets: {},
    series,
  }
}

function attemptStatsSeriesPoint(start: string, correctCount: number) {
  return {
    start,
    end: start,
    summary: {
      attempt_count: correctCount,
      correct_count: correctCount,
      incorrect_count: 0,
      accuracy: correctCount > 0 ? 1 : 0,
      timed_attempt_count: 0,
      average_time_ms: 0,
    },
    buckets: {},
  }
}

function pendingImportBootstrapResponse() {
  return buildBootstrapResponse({
    profiles: [
      {
        profile_id: 'profile-pending',
        id: 'profile-pending',
        platform: 'lichess.org',
        username: 'pending_lichess',
        games_fetched: 0,
        last_game_fetched_at: null,
        last_game_played_at: null,
        updated_at: now,
      },
    ],
  })
}

function importStatusResponse(status: 'not_started' | 'queued' | 'running' | 'failed' | 'complete') {
  return {
    profiles: [
      {
        profile_id: 'profile-pending',
        platform: 'lichess.org',
        username: 'pending_lichess',
        status,
        games_fetched: 0,
        ...(status === 'not_started'
          ? {
              games_imported: 0,
              games_analyzed: null,
              puzzles_generated: null,
            }
          : {}),
        task_id: status === 'not_started' ? undefined : 'task-import-1',
        task_status: status === 'not_started'
          ? undefined
          : status === 'queued'
            ? 'pending'
            : status === 'running'
              ? 'in_progress'
              : status === 'complete'
                ? 'completed'
                : 'failed',
        task_created_at: status === 'not_started' ? undefined : now,
        task_updated_at: status === 'not_started' ? undefined : now,
      },
    ],
    summary: {
      status,
      has_profiles: true,
      has_imported_games: false,
      queued_count: status === 'queued' ? 1 : 0,
      running_count: status === 'running' ? 1 : 0,
      failed_count: status === 'failed' ? 1 : 0,
      complete_count: status === 'complete' ? 1 : 0,
      not_started_count: status === 'not_started' ? 1 : 0,
    },
  }
}

function importRefreshResponse() {
  return importJobResponse()
}

function importJobResponse() {
  return {
    job_id: 'job-import-1',
    import_id: 'job-import-1',
    status: 'queued',
    task_status: 'pending',
    profile_id: 'profile-pending',
    platform: 'lichess.org',
    username: 'pending_lichess',
    reused_existing: false,
    games_imported: 12,
    games_analyzed: 8,
    puzzles_generated: 0,
    created_at: now,
    updated_at: now,
  }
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

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true)
}

async function expectNoMobileBottomNavOverlap(page: Page, target: Locator) {
  await expect.poll(async () => {
    return await page.evaluate(() => {
      const targetElement = document.querySelector('[aria-label="Puzzles generated: 0"]')
      const bottomNav = document.querySelector('.fixed.bottom-0.left-0.right-0')
      if (!targetElement || !bottomNav) return false

      const targetBox = targetElement.getBoundingClientRect()
      const navBox = bottomNav.getBoundingClientRect()
      return targetBox.bottom <= navBox.top || targetBox.top >= navBox.bottom
    })
  }).toBe(true)
  await expect(target).toBeVisible()
}

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
}

async function fulfillJSON(route: Route, data: unknown) {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(data),
  })
}

const SINGLE_GAME_PGN = '[Event "E2E"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 1-0'

function singleGameReview() {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6']
  const ucis = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6']
  return {
    schema: 1,
    extractor_version: 'core@1.0.0',
    white_accuracy: 81.4,
    black_accuracy: 62.0,
    key_moment_plies: [6],
    summary: { w: { accuracy: 81.4, classifications: {} }, b: { accuracy: 62.0, classifications: {} } },
    plies: sans.map((san, i) => ({
      ply: i + 1,
      move_number: Math.ceil((i + 1) / 2),
      color: i % 2 === 0 ? 'w' : 'b',
      san,
      uci: ucis[i],
      eval: { cp: i === 5 ? 180 : 20 + i * 5 },
      white_win: i === 5 ? 66 : 52,
      loss: i === 5 ? 14 : 0,
      classification: i === 5 ? 'mistake' : i === 6 ? 'great' : 'best',
      ...(i === 5 ? { best_move: 'g8f6', key_moment: true } : {}),
    })),
  }
}

function gamesResponse() {
  return {
    games: [
      {
        id: 'game-1',
        platform: 'lichess.org',
        username: 'e2e_lichess',
        user_color: 'white',
        game_time: '2026-06-19T12:00:00Z',
        time_control: '5+0',
        time_class: 'blitz',
        rated: true,
        url: 'https://lichess.org/e2e',
        winner: 'white',
        result: 'mate',
        has_review: true,
        analysis_status: 'analyzed',
        opponent: { username: 'e2e_opponent', rating: 1540 },
        user_accuracy: 81.4,
        puzzle_count: 2,
        created_at: '2026-06-19T12:01:00Z',
        updated_at: '2026-06-19T12:01:00Z',
      },
      {
        id: 'game-2', platform: 'lichess.org', username: 'e2e_lichess', user_color: 'black', game_time: '2026-06-18T12:00:00Z',
        time_control: '3+2', time_class: 'blitz', rated: true, winner: 'white', result: 'resign', has_review: false,
        analysis_status: 'analyzing', opponent: { username: 'e2e_rival', rating: 1602 }, puzzle_count: 0,
        created_at: '2026-06-18T12:01:00Z', updated_at: '2026-06-18T12:01:00Z',
      },
      {
        id: 'game-3', platform: 'lichess.org', username: 'e2e_lichess', user_color: 'white', game_time: '2026-06-17T12:00:00Z',
        time_control: '10+0', time_class: 'rapid', rated: false, winner: '', result: 'draw', has_review: false,
        analysis_status: 'not_analyzed', opponent: { username: 'e2e_friend' }, puzzle_count: 0,
        created_at: '2026-06-17T12:01:00Z', updated_at: '2026-06-17T12:01:00Z',
      },
    ],
    total_count: 3,
    offset: 0,
    limit: 20,
  }
}

function puzzlesResponse() {
  return {
    puzzles: [
      {
        id: 'puzzle-1',
        puzzle_source: 'user_game',
        game_id: 'game-1',
        game_move: 32,
        game_phase: 'middlegame',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        theme: 'OPPONENT_BLUNDER_MISSED',
        theme_group: 'missed_attack',
        user_color: 'white',
        puzzle_color: 'black',
        zugzwang: false,
        tags: ['fork', 'attack'],
        game: {
          id: 'game-1',
          platform: 'lichess.org',
          username: 'e2e_lichess',
          game_time: '2026-06-19T12:00:00Z',
          time_control: '5+0',
          time_class: 'blitz',
          rated: true,
          result: 'mate',
          opponent: { username: 'e2e_opponent', rating: 1540 },
        },
        created_at: '2026-06-19T12:01:00Z',
        updated_at: '2026-06-19T12:01:00Z',
      },
    ],
    total_count: 1,
    offset: 0,
    limit: 20,
  }
}

function corePuzzlesResponse() {
  const base = puzzlesResponse().puzzles[0]
  return {
    puzzles: [
      {
        ...base,
        id: 'puzzle-core',
        theme: 'opponent_mistake_missed',
        phase_tag: 'opening',
        puzzle_kind: 'line',
        difficulty_rating: 1650,
        rating_source: 'maia2_sf_v2',
        recommended_for_review: true,
      },
      { ...base, id: 'puzzle-legacy', theme: 'own_blunder_punished', theme_group: 'own_mistake_punished' },
    ],
    total_count: 2,
    offset: 0,
    limit: 20,
  }
}

function hubDiagnosis() {
  return {
    time_class_breakdown: [],
    clock_breakdown: { total_with_clock: 0, time_trouble_count: 0, impulsive_count: 0, deliberate_count: 0, avg_time_spent_sec: 0, time_trouble_rate: 0, impulsive_rate: 0, deliberate_rate: 0 },
    priority_weaknesses: [],
    own_mistake_causes: [],
    blind_spots: {
      scope: 'all',
      core_version: 'core@1.0.0',
      computed_at: '2026-12-01T00:00:00Z',
      diagnosis: {
        sufficientData: true,
        minGamesRequired: 5,
        analyzedGameCount: 18,
        significantBlindspots: [],
        topBlindspots: [
          { theme: 'fork', totalCount: 4, gameCount: 3, ownMistakeCount: 2, missedOpportunityCount: 2, expectedExcessPer100: 3, posteriorExcessConfidence: 0.9, statisticallySignificant: true, priorityScore: 1, confidence: 'established' },
          { theme: 'pin', totalCount: 2, gameCount: 2, ownMistakeCount: 1, missedOpportunityCount: 1, expectedExcessPer100: 1, posteriorExcessConfidence: 0.5, statisticallySignificant: false, priorityScore: 0.5, confidence: 'emerging' },
        ],
        headlineKind: 'time_trouble',
        headlineStats: { dominantClockShare: 0.6 },
        clockTimingBreakdown: { knownClockOwnMistakes: 10, knownShares: { time_trouble: 0.6, impulsive: 0.1, deliberate: 0.3 } },
      },
    },
  }
}

function gameReviewInsightsResponse() {
  return {
    filters: {
      platform: 'lichess.org',
      username: 'e2e_lichess',
    },
    summary: {
      games: 18,
      puzzles: 12,
      missed_opportunities: 3,
      missed_attacks: 2,
      missed_attack_rate: 0.25,
      caught_opportunities: 7,
      caught_attacks: 5,
      own_mistakes: 4,
      average_move_length: 3.4,
    },
    blindspots: [
      {
        tag: 'fork',
        missed_count: 3,
        total_count: 5,
        miss_rate: 0.6,
      },
    ],
    phase_breakdown: [
      {
        game_phase: 'middlegame',
        missed_count: 5,
      },
    ],
    series: [
      {
        start: '2026-06-01T00:00:00Z',
        end: '2026-06-08T00:00:00Z',
        games: 8,
        missed_opportunities: 2,
        missed_attacks: 1,
        missed_attack_rate: 0.2,
      },
      {
        start: '2026-06-08T00:00:00Z',
        end: '2026-06-15T00:00:00Z',
        games: 8,
        missed_opportunities: 1,
        missed_attacks: 1,
        missed_attack_rate: 0.125,
      },
    ],
    recommended_review: {
      due_count: 2,
      due_regular_count: 1,
      due_arrow_duel_count: 1,
      total_queued: 4,
      excluded_count: 0,
    },
    stats_bundle: {
      opponent_series: statsResponse({
        series: [
          statsSeriesPoint('2026-06-01T00:00:00Z', '2026-06-08T00:00:00Z', [
            { key: 'missed_attack', count: 3 },
            { key: 'caught_attack', count: 5 },
          ]),
          statsSeriesPoint('2026-06-08T00:00:00Z', '2026-06-15T00:00:00Z', [
            { key: 'missed_attack', count: 2 },
            { key: 'caught_attack', count: 7 },
          ]),
        ],
      }),
      my_mistakes_series: statsResponse({
        series: [
          statsSeriesPoint(
            '2026-06-01T00:00:00Z',
            '2026-06-08T00:00:00Z',
            [{ key: 'own_mistake_punished', count: 6 }],
            3,
          ),
          statsSeriesPoint(
            '2026-06-08T00:00:00Z',
            '2026-06-15T00:00:00Z',
            [{ key: 'own_mistake_punished', count: 2 }],
            2,
          ),
        ],
      }),
      opponent_missed_3m: statsResponse(),
      opponent_caught_3m: statsResponse(),
      opponent_missed_3_to_6m: statsResponse(),
      opponent_caught_3_to_6m: statsResponse(),
      my_mistakes_3m: statsResponse(),
      opponent_missed_all_time: statsResponse(),
      opponent_caught_all_time: statsResponse(),
      my_mistakes_all_time: statsResponse(),
    },
  }
}

function reviewQueueStatsResponse() {
  return {
    total_queued: 5,
    due_now: 2,
    due_regular: 1,
    due_arrow_duel: 1,
    excluded: 1,
  }
}

function reviewQueueListResponse(options: { puzzleSource?: 'user_game' | 'lichess' } = {}) {
  return {
    items: [reviewQueuePuzzle('review-item-1', 'missed-review-puzzle', 'arrow_duel', options.puzzleSource)],
    total_count: 1,
    offset: 0,
    limit: 20,
  }
}

function reviewQueueDrawResponse() {
  return {
    puzzles: [reviewQueuePuzzle('drawn-review-item', 'drawn-review-puzzle', 'arrow_duel')],
  }
}

function reviewQueueAttemptResponse() {
  return {
    processed_count: 1,
    updated_items: [{
      review_item_id: 'drawn-review-item',
      status: 'scheduled',
      consecutive_correct: 1,
      next_due_at: '2026-06-22T00:00:00Z',
    }],
  }
}

function reviewQueueExcludeResponse() {
  return {
    review_item_id: 'drawn-review-item',
    status: 'excluded',
  }
}

function reviewQueuePuzzle(
  reviewItemID: string,
  puzzleID: string,
  mode: 'regular' | 'arrow_duel' = 'regular',
  puzzleSource: 'user_game' | 'lichess' = 'user_game',
) {
  return {
    review_item_id: reviewItemID,
    puzzle_source: puzzleSource,
    puzzle_id: puzzleID,
    mode,
    due_at: '2026-06-20T00:00:00Z',
    attempts_since_added: 1,
    consecutive_correct: 0,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    solution_moves: ['f3e5'],
    rating: 1200,
    themes: ['fork'],
    candidate_moves: mode === 'arrow_duel'
      ? [
          { move: 'e2e3', kind: 'blunder', eval_after: -100 },
          { move: 'e2e4', kind: 'best', eval_after: 40 },
        ]
      : undefined,
    correct_move: mode === 'arrow_duel' ? 'e2e4' : undefined,
    metadata: {
      theme_group: mode === 'arrow_duel' ? 'missed_attack' : 'missed_opportunity',
      origin: 'game_analysis',
    },
  }
}

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 — Black's duel is g6 against Nf6??, which Qxf7# punishes.
function punishmentReviewPuzzle() {
  return {
    ...reviewQueuePuzzle('drawn-review-item', 'drawn-review-puzzle', 'arrow_duel'),
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    solution_moves: ['g7g6'],
    candidate_moves: [
      { move: 'g8f6', kind: 'blunder', eval_after: -10000 },
      { move: 'g7g6', kind: 'best', eval_after: 30 },
    ],
    correct_move: 'g7g6',
    punishment_line: ['h5f7'],
  }
}

function statsResponse(overrides: Record<string, unknown> = {}) {
  return {
    range: {
      from: '2026-03-20T00:00:00Z',
      to: '2026-06-20T00:00:00Z',
    },
    summary: {
      total_puzzles: 8,
      unique_games: 6,
      average_move_length: 3.1,
    },
    buckets: {
      tag: [{ key: 'fork', count: 3 }],
      game_move_bucket: [{ key: '21-40', min_move: 21, max_move: 40, count: 5 }],
      user_color: [{ key: 'white', count: 4 }],
      move_length: [{ key: 3, count: 5 }],
      theme: [{ key: 'missed_attack', count: 3 }],
    },
    series: [
      statsSeriesPoint('2026-06-01T00:00:00Z', '2026-06-08T00:00:00Z', [
        { key: 'missed_attack', count: 3 },
      ]),
    ],
    ...overrides,
  }
}

function statsSeriesPoint(
  start: string,
  end: string,
  themeBuckets: Array<{ key: string; count: number }>,
  uniqueGames = 3,
) {
  return {
    start,
    end,
    total_puzzles: themeBuckets.reduce((sum, bucket) => sum + bucket.count, 0),
    unique_games: uniqueGames,
    average_move_length: 3.2,
    buckets: {
      theme: themeBuckets,
    },
  }
}
