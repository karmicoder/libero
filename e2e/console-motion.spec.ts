import { expect, test, type Page } from '@playwright/test'

/** Opens the goal sheet, the console's most common sheet. */
async function openGoalSheet(page: Page) {
  await page.goto('/match/football')
  await page.getByRole('button', { name: 'Goal for Home', exact: true }).click()
  return page.getByRole('dialog')
}

/** Scores a goal and undoes it, which raises the undo toast. */
async function undoGoal(page: Page) {
  await page.goto('/match/football')
  await page.getByRole('button', { name: 'Goal for Home', exact: true }).click()
  await page.getByRole('button', { name: 'Skip details' }).click()
  await page.getByRole('button', { name: 'Undo · Goal' }).click()
  return page.locator('span', { hasText: 'Undid goal' })
}

const stoppageValue = (page: Page) => page.locator('output', { hasText: '+1′' })

test.describe('console motion', () => {
  test.describe('with motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('a sheet rises in with the console-scale tokens', async ({ page }) => {
      const sheet = await openGoalSheet(page)
      await expect(sheet).toHaveCSS('animation-name', /sheet-enter/)
      await expect(sheet).toHaveCSS('animation-duration', '0.32s')
    })

    test('a toast fades in with the same tokens', async ({ page }) => {
      const toast = await undoGoal(page)
      await expect(toast).toHaveCSS('animation-name', /toast-enter/)
      await expect(toast).toHaveCSS('animation-duration', '0.32s')
    })

    test('the pending stoppage marker fades in place', async ({ page }) => {
      await page.goto('/match/football')
      await page.getByRole('button', { name: 'Increase stoppage time' }).click()
      await expect(stoppageValue(page)).toHaveAttribute('data-pending', 'true')
      await expect(stoppageValue(page)).toHaveCSS(
        'transition-duration',
        '0.12s',
      )
      await expect(stoppageValue(page)).toHaveCSS('transform', 'none')
    })
  })

  test.describe('with the OS set to reduce motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('sheets and toasts arrive at once', async ({ page }) => {
      const sheet = await openGoalSheet(page)
      await expect(sheet).toHaveCSS('animation-duration', '0s')

      await page.getByRole('button', { name: 'Skip details' }).click()
      await page.getByRole('button', { name: 'Undo · Goal' }).click()
      await expect(page.locator('span', { hasText: 'Undid goal' })).toHaveCSS(
        'animation-duration',
        '0s',
      )
    })

    test('the pending marker changes at once', async ({ page }) => {
      await page.goto('/match/football')
      await page.getByRole('button', { name: 'Increase stoppage time' }).click()
      await expect(stoppageValue(page)).toHaveCSS('transition-duration', '0s')
    })
  })
})
