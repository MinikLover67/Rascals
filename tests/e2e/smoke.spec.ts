import { expect, test } from '@playwright/test'
import { onboard, watchErrors } from '../helpers'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test('onboarding creates a local identity and a usable empty state', async ({ page }) => {
  const errors = watchErrors(page)
  await onboard(page, 'Tester')

  await expect(page.getByTestId('show-code')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy my invite code' }).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('invite code is shown and can be copied', async ({ page }) => {
  await onboard(page, 'Inviter')
  await page.getByTestId('show-code').click()
  const code = page.getByTestId('invite-code')
  await expect(code).toBeVisible()
  expect((await code.textContent())?.length).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'Copy code' }).click()
  await expect(page.getByRole('button', { name: 'Copied' }).first()).toBeVisible()
})

test('an invalid invite code reports an error instead of silently failing', async ({ page }) => {
  await onboard(page, 'InvalidCode')
  await page.getByTestId('add-input').fill('not-a-real-code')
  await page.getByTestId('add-button').click()
  await expect(page.getByText(/does not look like a Rascals invite code/i)).toBeVisible()
})

test('settings opens and the theme toggle changes the app theme', async ({ page }) => {
  await onboard(page, 'ThemeTester')
  const initial = await page.locator('html').getAttribute('data-theme')
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: 'Appearance' }).click()
  await page.getByRole('button', { name: /Light/ }).click()
  await expect.poll(async () => page.locator('html').getAttribute('data-theme')).not.toBe(initial)
})

test('mobile layout keeps the conversation list reachable', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) >= 1024, 'mobile-only layout check')
  await onboard(page, 'MobileTester')
  await expect(page.getByRole('button', { name: 'Chats' })).toBeVisible()
  await expect(page.getByTestId('show-code')).toBeVisible()
})
