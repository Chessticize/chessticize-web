import { expect, test, type Page, type TestInfo } from '@playwright/test'

// Promotion picker and dragging with each piece set, using the local-only regression puzzles.
const SETS = ['cburnett', 'merida', 'fantasy'] as const

async function usePieceSet(page: Page, set: string) {
  await page.addInitScript((value) => window.localStorage.setItem('chessticize_piece_set', value), set)
}

async function playClick(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

async function attachBoard(page: Page, testInfo: TestInfo, name: string) {
  const board = page.getByTestId('promotion-picker').locator('xpath=ancestor::*[.//*[@data-square="a1"]][1]')
  await testInfo.attach(name, { body: await board.screenshot(), contentType: 'image/png' })
}

for (const scheme of ['light', 'dark'] as const) {
  for (const set of SETS) {
    test(`promotion picker uses the ${set} set in ${scheme} mode`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme })
      await usePieceSet(page, set)
      await page.goto('/puzzle-sprint/regression')

      // White underpromotion: the opponent opens with ...Ke7, then d6, ...Ke6, d7, ...Bd2, d8=N.
      await page.getByRole('button', { name: /Knight Underpromotion/ }).click()
      await expect(page.locator('[data-square="e7"] [data-piece="bK"]')).toHaveCount(1, { timeout: 10_000 })
      if (set === 'merida') {
        // Dragging still works when pieces are images.
        await page.locator('[data-square="d5"] [data-piece="wP"]').dragTo(page.locator('[data-square="d6"]'))
      } else {
        await playClick(page, 'd5', 'd6')
      }
      await expect(page.locator('[data-square="e6"] [data-piece="bK"]')).toHaveCount(1, { timeout: 10_000 })
      await playClick(page, 'd6', 'd7')
      await expect(page.locator('[data-square="d2"] [data-piece="bB"]')).toHaveCount(1, { timeout: 10_000 })
      await playClick(page, 'd7', 'd8')
      const picker = page.getByTestId('promotion-picker')
      await expect(picker).toBeVisible()
      await expect(picker.locator(`img[data-piece-set="${set}"]`)).toHaveCount(4)
      if (set !== 'cburnett') {
        await expect(page.locator(`[data-square="e4"] img[data-piece-set="${set}"]`)).toHaveCount(1)
      }
      await attachBoard(page, testInfo, `promotion-white-${set}-${scheme}`)
      await picker.getByTestId('promotion-option-n').click()
      await expect(picker).toHaveCount(0)

      // Black promotion: Arrow Duel e1=Q vs e1=N on the same square opens a two-piece picker.
      await page.getByRole('button', { name: /Arrow Duel: Q vs N Promotion/ }).click()
      await page.locator('[data-square="e1"]').click()
      await expect(picker).toBeVisible()
      await expect(picker.locator(`img[data-piece-set="${set}"][src$="/bQ.svg"]`)).toHaveCount(1)
      await attachBoard(page, testInfo, `promotion-black-${set}-${scheme}`)
    })
  }
}
