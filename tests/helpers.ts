import { expect, type Page } from '@playwright/test'

/** Create a fresh local identity and dismiss the one-time changelog. */
export async function onboard(page: Page, name = 'Tester'): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('onboard-name')).toBeVisible()
  await page.getByTestId('onboard-name').fill(name)
  await page.getByTestId('onboard-create').click()
  // The main pane is the stable landing state on both desktop and mobile;
  // the profile chip lives in the sidebar drawer on narrow screens.
  await expect(page.getByRole('heading', { name: 'Friends' })).toBeVisible({ timeout: 15_000 })
  const continueButton = page.getByRole('button', { name: 'Continue' })
  if (await continueButton.isVisible().catch(() => false)) await continueButton.click()
}

/** On phone widths the chat list lives behind the Chats tab; open it before using its controls. */
export async function openHomeSidebar(page: Page): Promise<void> {
  if ((page.viewportSize()?.width ?? 1440) >= 640) return
  await page.getByTestId('mobile-tab-chats').click()
  await expect(page.getByTestId('sidebar-search')).toBeVisible()
}

/** Seed local store buckets after onboarding, then reload so the app loads them. */
export async function seedStore(
  page: Page,
  seed: {
    friends?: Array<{ userId: string; displayName: string; online: boolean; addedAt: number }>
    requests?: Array<{ userId: string; displayName: string; direction: 'in' | 'out'; ts: number }>
    recent?: Array<{ userId: string; displayName: string; removedAt: number }>
  },
): Promise<void> {
  await page.evaluate((data) => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, JSON.stringify(value))
  }, {
    'rascals.friends.v1': seed.friends ?? [],
    'rascals.requests.v1': seed.requests ?? [],
    'rascals.recent.v1': seed.recent ?? [],
  })
  await page.reload()
  await page.getByRole('heading', { name: 'Friends' }).waitFor()
  const cont = page.getByRole('button', { name: 'Continue' })
  if (await cont.isVisible().catch(() => false)) await cont.click()
}

export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}
