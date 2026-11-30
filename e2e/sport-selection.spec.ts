import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { durationToken } from './motionTokens.ts'

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`${colorScheme} scheme`, () => {
    test.use({ colorScheme })

    test('has no detectable accessibility violations', async ({ page }) => {
      await page.goto('/')
      await expect(
        page.getByRole('heading', { name: 'Choose a sport' }),
      ).toBeVisible()
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    })
  })
}

test('a coming-soon sport cannot be opened by URL', async ({ page }) => {
  await page.goto('/match/basketball')
  await expect(
    page.getByRole('heading', { name: 'Sport not available' }),
  ).toBeVisible()
})

test('choosing a sport starts the match', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('button', { name: /basketball/i })).toBeDisabled()

  await page.getByRole('button', { name: /volleyball/i }).click()

  await expect(page).toHaveURL(/\/match\/volleyball$/)
  await expect(
    page.getByRole('button', { name: 'Point for Home', exact: true }),
  ).toBeVisible()
})

test.describe('tile entrance', () => {
  test.describe('with motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('tiles enter with the console duration and stagger', async ({
      page,
    }) => {
      await page.goto('/')
      const football = page.getByRole('button', { name: /football/i })
      await expect(football).toHaveCSS('animation-name', /tileIn/)
      await expect(football).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )
      const volleyball = page.getByRole('button', { name: /volleyball/i })
      await expect(volleyball).toHaveCSS(
        'animation-delay',
        await durationToken(page, '--motion-stagger'),
      )
    })
  })

  test.describe('with the OS set to reduce motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('tiles arrive at once', async ({ page }) => {
      await page.goto('/')
      const football = page.getByRole('button', { name: /football/i })
      await expect(football).toHaveCSS(
        'animation-duration',
        await durationToken(page, '--duration-slow'),
      )
      const volleyball = page.getByRole('button', { name: /volleyball/i })
      await expect(volleyball).toHaveCSS(
        'animation-delay',
        await durationToken(page, '--motion-stagger'),
      )
    })
  })
})
