import { expect, type Page } from '@playwright/test'

/** Create a fresh local identity and dismiss the one-time changelog. */
export async function onboard(page: Page, name = 'Tester'): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('onboard-name')).toBeVisible()
  await page.getByTestId('onboard-name').fill(name)
  await page.getByTestId('onboard-create').click()
  // Desktop renders a rail profile chip; mobile renders the bottom nav instead.
  await expect(
    page.getByTestId('rail-profile').or(page.getByRole('button', { name: 'Chats' })),
  ).toBeVisible({ timeout: 15_000 })
  const continueButton = page.getByRole('button', { name: 'Continue' })
  if (await continueButton.isVisible().catch(() => false)) await continueButton.click()
}

export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}
