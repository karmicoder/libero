import { expect, test, type Page } from '@playwright/test'
import { durationToken } from './motionTokens.ts'

/** Opens the goal sheet, the console's most common sheet. */
async function openGoalSheet(page: Page) {
  await page.goto('/match/football')
  await page.getByRole('button', { name: 'Goal for Home', exact: true }).click()
  return page.getByRole('dialog')
}

const toastText = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Undid goal' }).locator('span')

/** Scores a goal and undoes it, which raises the undo toast. */
async function undoGoal(page: Page) {
  await page.goto('/match/football')
  await page.getByRole('button', { name: 'Goal for Home', exact: true }).click()
  await page.getByRole('button', { name: 'Skip details' }).click()
  await page.getByRole('button', { name: 'Undo · Goal' }).click()
  return toastText(page)
}

const stoppageValue = (page: Page) =>
  page.getByRole('group', { name: 'Stoppage time' }).locator('output')

test.describe('console motion', () => {
  test.describe('with motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('a sheet rises in with the console-scale tokens', async ({ page }) => {
      const sheet = await openGoalSheet(page)
      await expect(sheet).toHaveCSS('animation-name', /enter/)
      await expect(sheet).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )
    })

    test('a sheet takes input while it enters', async ({ page }) => {
      await page.goto('/match/football')
      // Slow the entrance right down, so the typing below lands mid-animation.
      await page.addStyleTag({ content: ':root { --duration-slow: 5s; }' })
      await page
        .getByRole('button', { name: 'Goal for Home', exact: true })
        .focus()
      await page.keyboard.press('Enter')
      await page.keyboard.type('9')

      const scorer = page.getByRole('button', { name: /^Scorer/ })
      await expect(scorer).toHaveText(/9/)
      await expect(page.getByRole('dialog')).toHaveCSS(
        'animation-duration',
        '5s',
      )
    })

    test('a toast fades in with the same tokens', async ({ page }) => {
      const toast = await undoGoal(page)
      await expect(toast).toHaveCSS('animation-name', /enter/)
      await expect(toast).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )
    })

    test('the pending stoppage marker fades in place', async ({ page }) => {
      await page.goto('/match/football')
      await page.getByRole('button', { name: 'Increase stoppage time' }).click()
      await expect(stoppageValue(page)).toHaveAttribute('data-pending', 'true')
      await expect(stoppageValue(page)).toHaveCSS(
        'transition-duration',
        await durationToken(page, '--duration-fast'),
      )
      await expect(stoppageValue(page)).toHaveCSS('transform', 'none')
    })
  })

  test.describe('with the OS set to reduce motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('sheets and toasts arrive at once', async ({ page }) => {
      const sheet = await openGoalSheet(page)
      await expect(sheet).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )

      await page.getByRole('button', { name: 'Skip details' }).click()
      await page.getByRole('button', { name: 'Undo · Goal' }).click()
      const toast = toastText(page)
      await expect(toast).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )
    })

    test('the pending marker changes at once', async ({ page }) => {
      await page.goto('/match/football')
      await page.getByRole('button', { name: 'Increase stoppage time' }).click()
      await expect(stoppageValue(page)).toHaveCSS(
        'transition-duration',
        await durationToken(page, '--duration-fast'),
      )
    })
  })
})
