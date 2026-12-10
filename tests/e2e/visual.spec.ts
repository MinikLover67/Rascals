import { expect, test } from '@playwright/test'
import { onboard } from '../helpers'
import { connectPeers } from '../p2p-flow'

test('@visual empty state at desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await onboard(page, 'VisualDesktop')
  await expect(page.getByTestId('show-code')).toBeVisible()
  await expect(page).toHaveScreenshot('empty-desktop.png', { animations: 'disabled', caret: 'hide', stylePath: 'tests/e2e/visual-hide-volatile.css' })
})

test('@visual empty state at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await onboard(page, 'VisualMobile')
  await expect(page.getByTestId('show-code')).toBeVisible()
  await expect(page).toHaveScreenshot('empty-mobile.png', { animations: 'disabled', caret: 'hide', stylePath: 'tests/e2e/visual-hide-volatile.css' })
})

test('@visual settings at desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await onboard(page, 'VisualSettings')
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: 'Appearance' }).click()
  await expect(page).toHaveScreenshot('settings-desktop.png', { animations: 'disabled', caret: 'hide', stylePath: 'tests/e2e/visual-hide-volatile.css' })
})

test('@visual a real conversation in the dark theme', async ({ browser }) => {
  test.skip(!process.env.RASCALS_P2P, 'set RASCALS_P2P=1 to render a live conversation')
  test.setTimeout(150_000)
  const { ctxA, ctxB, pageA, pageB } = await connectPeers(browser)
  await pageA.setViewportSize({ width: 1440, height: 900 })
  await pageB.setViewportSize({ width: 1440, height: 900 })

  await pageB.getByTestId('friend-row').first().click()
  const composer = pageB.getByTestId('composer')
  await composer.fill('Shipping the new look tonight')
  await composer.press('Enter')
  await expect(pageA.getByText('Shipping the new look tonight')).toBeVisible({ timeout: 60_000 })

  await pageA.getByTestId('friend-row').first().click()
  await expect(pageA.getByText('Shipping the new look tonight').first()).toBeVisible()
  await expect(pageA).toHaveScreenshot('chat-dark-desktop.png', { animations: 'disabled', caret: 'hide', stylePath: 'tests/e2e/visual-hide-volatile.css' })

  // Same conversation in the light theme.
  await pageA.getByRole('button', { name: 'Settings' }).last().click()
  await pageA.getByRole('button', { name: 'Appearance' }).click()
  await pageA.getByRole('button', { name: /Light/ }).click()
  await pageA.getByRole('button', { name: 'Close' }).click()
  await expect(pageA).toHaveScreenshot('chat-light-desktop.png', { animations: 'disabled', caret: 'hide', stylePath: 'tests/e2e/visual-hide-volatile.css' })

  await ctxA.close()
  await ctxB.close()
})
