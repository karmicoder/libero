/// <reference lib="dom" />
import type { Page } from '@playwright/test'

/** A duration token as the computed CSS time (seconds). */
export async function durationToken(page: Page, name: string) {
  const raw = await page.evaluate(
    (token) =>
      getComputedStyle(document.documentElement).getPropertyValue(token).trim(),
    name,
  )
  return raw.endsWith('ms') ? `${Number.parseFloat(raw) / 1000}s` : raw
}
