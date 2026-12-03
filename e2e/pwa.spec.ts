import { expect, test, type Page } from '@playwright/test'
import { signInWithTestToken } from './helpers/auth'

// This spec needs the real service worker (the default config blocks them).
test.use({ serviceWorkers: 'allow' })

const now = '2026-06-20T00:00:00Z'

async function stubBootstrap(page: Page) {
  await page.context().route('**/api/v2/me/bootstrap', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: { id: 'user-e2e', email: 'e2e@example.com', registered_at: now, updated_at: now, last_sign_in_at: now },
        profiles: [],
        elos: [],
      }),
    })
  })
}

function pngSize(buffer: Buffer): { width: number; height: number } {
  expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

test.describe('Installable PWA', () => {
  test('serves a valid manifest with real icons', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest')
    expect(response.ok()).toBe(true)
    const manifest = await response.json()
    expect(manifest).toMatchObject({ name: 'Chessticize', display: 'standalone', start_url: '/puzzle-sprint', scope: '/', theme_color: '#2563eb' })
    const purposes = new Set<string>()
    for (const icon of manifest.icons as Array<{ src: string; sizes: string; purpose: string }>) {
      const iconResponse = await request.get(icon.src)
      expect(iconResponse.headers()['content-type']).toBe('image/png')
      const { width, height } = pngSize(await iconResponse.body())
      expect(`${width}x${height}`).toBe(icon.sizes)
      purposes.add(icon.purpose)
    }
    expect(purposes).toEqual(new Set(['any', 'maskable']))
  })

  test('serves a versioned, uncached service worker', async ({ request }) => {
    const response = await request.get('/sw.js')
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toContain('javascript')
    expect(response.headers()['cache-control']).toContain('no-cache')
    const source = await response.text()
    expect(source).not.toContain('__SW_VERSION__')
    expect(source).toContain('chessticize-shell-')
  })

  test('installs, caches the shell, never touches the API, and launches offline', async ({ page, context }, testInfo) => {
    await signInWithTestToken(page)
    await stubBootstrap(page)

    await page.goto('/puzzle-sprint')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)

    // Chrome's own installability verdict.
    const cdp = await context.newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors).toEqual([])

    const cachedPaths = await page.evaluate(async () => {
      const paths: string[] = []
      for (const key of await caches.keys()) {
        for (const request of await (await caches.open(key)).keys()) paths.push(new URL(request.url).pathname)
      }
      return paths
    })
    expect(cachedPaths).toEqual(expect.arrayContaining(['/puzzle-sprint', '/offline']))
    expect(cachedPaths.some((path) => path.startsWith('/_next/static/'))).toBe(true)
    expect(cachedPaths.filter((path) => path.startsWith('/api/') || path.startsWith('/__/'))).toEqual([])

    // Same-origin API and auth requests go straight to the network.
    const apiResponse = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/firebase-init')
    await page.evaluate(() => fetch('/api/firebase-init').catch(() => undefined))
    expect((await apiResponse).fromServiceWorker()).toBe(false)

    // Offline: the cached start page still launches, cross-origin isolated (COEP/COOP kept).
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('body')).not.toContainText("You're offline")
    expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true)
    await testInfo.attach('pwa-offline-start-page', { body: await page.screenshot(), contentType: 'image/png' })

    // A page that was never visited shows the offline fallback.
    await page.goto('/history')
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()
    await testInfo.attach('pwa-offline-fallback', { body: await page.screenshot(), contentType: 'image/png' })
    await context.setOffline(false)
  })

  test('offers a new version and switches to it on Reload', async ({ page, context }, testInfo) => {
    await signInWithTestToken(page)
    await stubBootstrap(page)
    await page.goto('/puzzle-sprint')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    await expect(page.getByTestId('pwa-update')).toHaveCount(0)

    // A new deploy: the browser finds a different worker script for the same scope.
    // (Playwright can't intercept the browser's own update fetch, so register a new script URL.)
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js?deploy=next', { scope: '/' }))

    const banner = page.getByTestId('pwa-update')
    await expect(banner).toBeVisible()
    await testInfo.attach('pwa-update-banner', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await testInfo.attach('pwa-update-banner-dark', { body: await page.screenshot(), contentType: 'image/png' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 390, height: 844 })
    await testInfo.attach('pwa-update-banner-mobile', { body: await page.screenshot(), contentType: 'image/png' })

    await Promise.all([page.waitForEvent('load'), banner.getByRole('button', { name: 'Reload' }).click()])
    await expect(page.getByTestId('pwa-update')).toHaveCount(0)
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? ''))
      .toContain('/sw.js?deploy=next')
  })
})
