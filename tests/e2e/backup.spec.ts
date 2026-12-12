import { mkdir } from 'node:fs/promises'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { onboard } from '../helpers'

async function createSourcePage(browser: Browser): Promise<{ close(): Promise<void>; page: Page }> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await onboard(page, 'BackupSource')
  await openProfileSettings(page)
  return { page, close: () => context.close() }
}

async function openProfileSettings(page: Page): Promise<void> {
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  // First match is the Settings nav; on mobile the tab bar's Profile button sits later in the DOM (behind the modal).
  await page.getByRole('button', { name: 'Profile', exact: true }).first().click()
}

test('onboarding restores a full Rascals backup and rehydrates saved data', async ({ browser }, testInfo) => {
  const source = await createSourcePage(browser)
  const backupPath = testInfo.outputPath('synthetic-rascals-backup.json')
  await mkdir(testInfo.outputDir, { recursive: true })
  try {
    // Seed a harmless public marker, never inspect secret key material.
    await source.page.evaluate(() => localStorage.setItem('rascals.friends.v1', JSON.stringify([{ userId: 'synthetic-friend' }])))
    const downloadPromise = source.page.waitForEvent('download')
    await source.page.getByRole('button', { name: 'Full backup' }).click()
    const download = await downloadPromise
    await download.saveAs(backupPath)
  } finally {
    await source.close()
  }

  const targetContext = await browser.newContext()
  const target = await targetContext.newPage()
  try {
    await target.goto('/')
    await target.getByRole('button', { name: /restore from a backup file/i }).click()
    await target.locator('input[type="file"]').last().setInputFiles(backupPath)
    await expect(target.getByRole('heading', { name: 'Friends' })).toBeVisible()
    await expect.poll(async () => target.evaluate(() => localStorage.getItem('rascals.friends.v1')?.includes('synthetic-friend') ?? false)).toBe(true)
    expect(await target.evaluate(() => Boolean(localStorage.getItem('rascals.identity.v1')))).toBe(true)
  } finally {
    await targetContext.close()
  }
})

test('onboarding restores an identity-only backup', async ({ browser }, testInfo) => {
  const source = await createSourcePage(browser)
  const backupPath = testInfo.outputPath('synthetic-rascals-identity.json')
  try {
    await source.page.getByRole('button', { name: 'Back up identity' }).click()
    const value = await source.page.locator('textarea[readonly]').inputValue()
    const { writeFile } = await import('node:fs/promises')
    await writeFile(backupPath, value, 'utf8')
  } finally {
    await source.close()
  }

  const targetContext = await browser.newContext()
  const target = await targetContext.newPage()
  try {
    await target.goto('/')
    await target.getByRole('button', { name: /restore from a backup file/i }).click()
    await target.locator('input[type="file"]').last().setInputFiles(backupPath)
    await expect(target.getByRole('heading', { name: 'Friends' })).toBeVisible()
    expect(await target.evaluate(() => Boolean(localStorage.getItem('rascals.identity.v1')))).toBe(true)
  } finally {
    await targetContext.close()
  }
})

test('form fields are labelled and keyboard focus is visible', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('onboard-name').fill('LabelCheck')
  await page.keyboard.press('Tab')
  // The display name is itself the first post-browser field in onboarding.
  await page.getByTestId('onboard-name').focus()
  // Use keyboard modality; :focus-visible intentionally ignores plain clicks.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByTestId('onboard-name')).toBeFocused()
  expect(await page.getByTestId('onboard-name').evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  const outline = await page.getByTestId('onboard-name').evaluate((el) => {
    const style = getComputedStyle(el)
    return { style: style.outlineStyle, width: style.outlineWidth }
  })
  expect(outline.style).toBe('solid')
  expect(outline.width).not.toBe('0px')

  await onboard(page, 'SettingsCheck')
  await openProfileSettings(page)
  await expect(page.getByRole('textbox', { name: 'Display name (change anytime)' })).toBeVisible()
})
