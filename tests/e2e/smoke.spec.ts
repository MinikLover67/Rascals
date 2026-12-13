import { expect, test } from '@playwright/test'
import { onboard, openHomeSidebar, seedStore, watchErrors } from '../helpers'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test('onboarding creates a local identity and a usable empty state', async ({ page }) => {
  const errors = watchErrors(page)
  await onboard(page, 'Tester')
  await openHomeSidebar(page)

  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await expect(page.getByTestId('show-code')).toBeVisible()
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-friends').click()
  await expect(page.getByRole('heading', { name: 'Friends' })).toBeVisible()
  expect(errors).toEqual([])
})

test('invite code is shown and can be copied', async ({ page }) => {
  await onboard(page, 'Inviter')
  await openHomeSidebar(page)
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByTestId('show-code').click()
  const code = page.getByTestId('invite-code')
  await expect(code).toBeVisible()
  expect((await code.textContent())?.length).toBeGreaterThan(20)
  if ((page.viewportSize()?.width ?? 1440) < 640) {
    // Mobile invite row copies on tap and shows the copied title.
    await expect(page.getByTestId('show-code')).toHaveAttribute('title', 'Copied')
  } else {
    await page.getByTestId('invite-copy').click()
    await expect(page.getByTestId('invite-copy')).toHaveAttribute('title', 'Copied')
  }
})

test('an invalid invite code reports an error instead of silently failing', async ({ page }) => {
  await onboard(page, 'InvalidCode')
  await page.getByRole('button', { name: 'Add friend' }).click()
  await page.getByTestId('friends-add-input').fill('not-a-real-code')
  await page.getByTestId('friends-add-button').click()
  await expect(page.getByText(/does not look like a Rascals invite code/i)).toBeVisible()
})

test('persisted custom accent cannot override the exact HTML theme', async ({ page }) => {
  await onboard(page, 'ExactTheme')
  await page.evaluate(() => {
    const raw = localStorage.getItem('rascals.settings.v1')
    const settings = raw ? JSON.parse(raw) : {}
    settings.theme = 'ch3'
    settings.accent = '#ff5d5d'
    settings.bgMode = 'acrylic'
    localStorage.setItem('rascals.settings.v1', JSON.stringify(settings))
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Friends' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const colors = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const home = document.querySelector('button[aria-label="Home"]')
    return {
      accent: root.getPropertyValue('--color-rascal-accent').trim(),
      homeBg: home ? getComputedStyle(home).backgroundColor : null,
    }
  })
  expect(colors.accent).toBe('#255a41')
  // The desktop rail Home button carries the accent; on phones the tab bar replaces it.
  if (colors.homeBg !== null) expect(colors.homeBg).toBe('rgb(37, 90, 65)')
})

test('settings opens without an Appearance section', async ({ page }) => {
  await onboard(page, 'ThemeTester')
  await openHomeSidebar(page)
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Appearance' })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

const friend = (userId: string, displayName: string, online = true) => ({
  userId,
  displayName,
  online,
  addedAt: Date.now(),
})

test('restored friend actions work from the Friends view', async ({ page }) => {
  await onboard(page, 'Actions')
  await seedStore(page, {
    friends: [friend('aaaaaaaa', 'Aria', true), friend('bbbbbbbb', 'Kai', false)],
  })
  await expect(page.getByTestId('friend-row')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Online/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'All 2' })).toBeVisible()

  const first = page.getByTestId('friend-row').first()
  await first.getByRole('button', { name: 'Favorite' }).click()
  await expect(first.getByRole('button', { name: 'Unfavorite' })).toBeVisible()

  await first.getByRole('button', { name: /View Aria profile/ }).click()
  await expect(page.getByRole('button', { name: 'Close profile' })).toBeVisible()
  await page.getByRole('button', { name: 'Close profile' }).click()

  // App-styled confirm modal (not window.confirm): Cancel keeps the friend.
  await first.getByRole('button', { name: 'Remove friend' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByTestId('friend-row')).toHaveCount(2)
  await first.getByRole('button', { name: 'Remove friend' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  await expect(page.getByTestId('recent-row')).toHaveCount(1)
})

test('remove friend from the profile modal; touch widths show row actions without hover', async ({ page }) => {
  await onboard(page, 'Remover')
  await seedStore(page, {
    friends: [friend('aaaaaaaa', 'Aria', true)],
  })
  const row = page.getByTestId('friend-row').first()
  // Touch has no hover: below the sm breakpoint the remove/favorite actions
  // must be plainly visible (computed opacity 1), not hover-revealed.
  if ((page.viewportSize()?.width ?? 1440) < 640) {
    const removeOpacity = await row
      .getByRole('button', { name: 'Remove friend' })
      .evaluate((el) => getComputedStyle(el).opacity)
    expect(removeOpacity).toBe('1')
  }
  await row.getByRole('button', { name: 'View Aria profile' }).click()
  await expect(page.getByTestId('profile-remove-friend')).toBeVisible()
  await page.getByTestId('profile-remove-friend').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('friend-row')).toHaveCount(0)
  await expect(page.getByTestId('recent-row')).toBeVisible()
  // Removal feedback: a toast with Undo lands immediately (not OS-only).
  const toast = page.getByTestId('toast')
  await expect(toast).toBeVisible()
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /Pending/ })).toContainText('1')
})

test('sidebar search filters conversations and New chat opens the add input', async ({ page }) => {
  await onboard(page, 'Searchy')
  await seedStore(page, {
    friends: [friend('aaaaaaaa', 'Aria', true), friend('bbbbbbbb', 'Kai', false)],
  })
  await openHomeSidebar(page)
  await page.getByTestId('sidebar-search').fill('kai')
  await expect(page.getByTestId('dm-row')).toHaveCount(1)
  await expect(page.getByTestId('dm-row')).toContainText('Kai')
  await page.getByTestId('sidebar-search').fill('')
  await expect(page.getByTestId('dm-row')).toHaveCount(2)
  await page.getByTestId('new-chat-button').click()
  await expect(page.getByTestId('friends-add-input')).toBeVisible()
})

test('empty friends canvas shows the prompt card and real activity counts', async ({ page }) => {
  await onboard(page, 'PromptCard')
  await page.evaluate(() => {
    const now = Date.now()
    const msg = (id: string, ts: number) => ({
      id,
      friendId: 'peer1',
      mine: false,
      ts,
      rev: 1,
      body: 'hi',
      replyTo: null,
      editedAt: null,
      deleted: false,
      status: 'delivered',
    })
    localStorage.setItem(
      'rascals.messages.v2',
      JSON.stringify({ peer1: [msg('m1', now), msg('m2', now - 1000), msg('m3', now - 86_400_000)] }),
    )
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Friends' })).toBeVisible()
  const cont = page.getByRole('button', { name: 'Continue' })
  if (await cont.isVisible().catch(() => false)) await cont.click()
  await expect(page.getByTestId('friends-prompt-card')).toBeVisible()
  await expect(page.getByTestId('friends-prompt-input')).toBeVisible()
  await expect(page.getByTestId('activity-card')).toContainText('3 messages')
  await expect(page.getByTestId('activity-cell')).toHaveCount(84)
  await page.getByTestId('friends-prompt-input').fill('not-a-real-code')
  await page.getByTestId('friends-prompt-button').click()
  await expect(page.getByText(/does not look like a Rascals invite code/i)).toBeVisible()
})

test('open chat shows the prompt toolbar chip and status bar', async ({ page }) => {
  await onboard(page, 'Chatter')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'Aria', true)] })
  await page.getByTestId('friend-row').first().getByRole('button', { name: 'Message Aria' }).click()
  await expect(page.getByTestId('composer')).toBeVisible()
  await expect(page.getByTestId('status-bar')).toBeVisible()
  await expect(page.getByTestId('status-bar')).toContainText('Aria')
  await expect(page.locator('main').getByText('E2EE').first()).toBeVisible()
})

test('fenced code blocks render with a working copy button and staged files use attachment cards', async ({ page }) => {
  await onboard(page, 'Coder')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'Aria', true)] })
  await page.evaluate(() => {
    const now = Date.now()
    localStorage.setItem(
      'rascals.messages.v2',
      JSON.stringify({
        aaaaaaaa: [
          {
            id: 'code1',
            friendId: 'aaaaaaaa',
            mine: false,
            ts: now,
            rev: 1,
            body: '```ts\nconst x = 1\n```',
            replyTo: null,
            editedAt: null,
            deleted: false,
            status: 'delivered',
          },
        ],
      }),
    )
  })
  await page.reload()
  await page.getByRole('heading', { name: 'Friends' }).waitFor()
  await page.getByTestId('friend-row').first().getByRole('button', { name: 'Message Aria' }).click()
  const block = page.getByTestId('code-block')
  await expect(block).toBeVisible()
  await expect(block).toContainText('const x = 1')
  await block.getByRole('button', { name: 'Copy' }).click()
  await expect(block.locator('button')).toHaveText('Copied')

  await page.getByTestId('file-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello attachment'),
  })
  const pending = page.getByTestId('pending-file')
  await expect(pending).toContainText('notes.txt')
  await expect(pending).toContainText('staged')
  await pending.getByRole('button', { name: 'Remove notes.txt' }).click()
  await expect(page.getByTestId('pending-file')).toHaveCount(0)
})
test('files dropped on the window stage in the open chat', async ({ page }) => {
  await onboard(page, 'Dropper')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'Aria', true)] })
  await page.getByTestId('friend-row').first().getByRole('button', { name: 'Message Aria' }).click()
  await expect(page.getByTestId('composer')).toBeVisible()
  await page.evaluate(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['drop hello'], 'dropped.txt', { type: 'text/plain' }))
    const root = document.getElementById('root')!.firstElementChild as HTMLElement
    for (const type of ['dragenter', 'dragover'] as const) {
      root.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }))
    }
  })
  await expect(page.getByTestId('drop-overlay')).toBeVisible()
  await expect(page.getByTestId('drop-overlay')).toContainText('Drop files to attach')
  await page.evaluate(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['drop hello'], 'dropped.txt', { type: 'text/plain' }))
    const root = document.getElementById('root')!.firstElementChild as HTMLElement
    root.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  })
  await expect(page.getByTestId('pending-file')).toContainText('dropped.txt', { timeout: 10_000 })
})

test('arabic language setting flips the shell to RTL with translated composer', async ({ page }) => {
  await onboard(page, 'ArabicUser')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'آريا', true)] })
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('rascals.settings.v1') || '{}') as Record<string, unknown>
    s.language = 'ar'
    localStorage.setItem('rascals.settings.v1', JSON.stringify(s))
  })
  await page.reload()
  await page.getByRole('heading', { name: 'Friends' }).waitFor()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await page.getByTestId('friend-row').first().getByText('آريا').click()
  const composer = page.getByTestId('composer')
  await expect(composer).toBeVisible()
  await expect(composer).toHaveAttribute('placeholder', /راسل/)
})

test('chat avatar and name open the sender profile', async ({ page }) => {
  await onboard(page, 'Peeker')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'Aria', true)] })
  await page.evaluate(() => {
    localStorage.setItem(
      'rascals.messages.v2',
      JSON.stringify({
        aaaaaaaa: [
          {
            id: 'msg1',
            friendId: 'aaaaaaaa',
            mine: false,
            ts: Date.now(),
            rev: 1,
            body: 'hello there',
            replyTo: null,
            editedAt: null,
            deleted: false,
            status: 'delivered',
          },
        ],
      }),
    )
  })
  await page.reload()
  await page.getByRole('heading', { name: 'Friends' }).waitFor()
  await page.getByTestId('friend-row').first().getByRole('button', { name: 'Message Aria' }).click()
  await expect(page.getByTestId('composer')).toBeVisible()
  await page.getByRole('button', { name: 'View Aria profile' }).first().click()
  await expect(page.getByRole('button', { name: 'Close profile' })).toBeVisible()
  await page.getByRole('button', { name: 'Close profile' }).click()
  await expect(page.getByRole('button', { name: 'Close profile' })).toHaveCount(0)
})

test('DM sidebar avatar opens the peer profile', async ({ page }) => {
  await onboard(page, 'SidebarPeeker')
  await seedStore(page, { friends: [friend('aaaaaaaa', 'Aria', true)] })
  await openHomeSidebar(page)
  await page.getByTestId('dm-row').getByRole('button', { name: 'View Aria profile' }).click()
  await expect(page.getByRole('button', { name: 'Close profile' })).toBeVisible()
})

test('customize profile preview is live and saving persists the bio', async ({ page }) => {
  await onboard(page, 'Styler')
  await openHomeSidebar(page)
  if ((page.viewportSize()?.width ?? 1440) < 640) {
    await page.getByTestId('mobile-tab-profile').click()
    await page.getByRole('button', { name: 'Customize profile' }).click()
  } else {
    await page.getByTestId('rail-profile').click()
    await page.getByRole('button', { name: 'Customize' }).click()
  }
  const preview = page.getByTestId('customize-preview')
  await expect(preview).toBeVisible()
  await expect(preview).toContainText('Styler')
  await page.getByLabel('Bio').fill('Premium bio test')
  await expect(preview).toContainText('Premium bio test')
  await page.getByTestId('customize-save').click()
  await expect(page.getByText('Saved').first()).toBeVisible()
  await page.getByRole('button', { name: 'Close customize' }).click()
  await expect(
    page.evaluate(() => (JSON.parse(localStorage.getItem('rascals.profile.v1') || '{}') as { bio?: string }).bio),
  ).resolves.toBe('Premium bio test')
})

test('send feedback copies a structured report', async ({ page }) => {
  await onboard(page, 'FeedbackUser')
  await openHomeSidebar(page)
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect(page.getByTestId('feedback-modal')).toBeVisible()
  await page.getByTestId('feedback-copy').click()
  await expect(page.getByText('Describe what happened first.')).toBeVisible()
  await page.getByTestId('feedback-message').fill('Dark mode would help at night')
  await page.getByTestId('feedback-copy').click()
  await expect(page.getByTestId('feedback-copy')).toContainText('Copied')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('rascals-feedback')
  expect(copied).toContain('Dark mode would help at night')
})

test('incoming requests can be accepted and recent friends re-added', async ({ page }) => {
  await onboard(page, 'Requests')
  await seedStore(page, {
    requests: [{ userId: 'cccccccc', displayName: 'Zoe', direction: 'in', ts: Date.now() }],
    recent: [{ userId: 'dddddddd', displayName: 'Remy', removedAt: Date.now() }],
  })
  await page.getByRole('button', { name: /Pending/ }).click()
  await expect(page.getByTestId('request-in')).toHaveCount(1)
  await page.getByTestId('accept-request').click()
  await expect(page.getByTestId('request-in')).toHaveCount(0)
  await page.getByRole('button', { name: 'All 1' }).click()
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  await page.getByTestId('readd-friend').click()
  await page.getByRole('button', { name: /Pending/ }).click()
  await expect(page.getByTestId('request-out')).toHaveCount(1)
})

test('connection doctor is only in settings, with white icons', async ({ page }) => {
  await onboard(page, 'Doctor')
  await openHomeSidebar(page)
  await expect(page.getByTestId('doctor-toggle')).toHaveCount(0)
  await expect(page.getByTestId('doctor-panel')).toHaveCount(0)

  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await page.getByRole('button', { name: 'Connection', exact: true }).last().click()
  const toggle = page.locator('.fixed').getByTestId('doctor-toggle')
  await expect(toggle).toBeVisible()
  await expect(toggle.locator('svg')).toHaveCount(2)
  for (const icon of await toggle.locator('svg').all()) {
    await expect.poll(async () => icon.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)')
    await expect.poll(async () => icon.evaluate((el) => getComputedStyle(el).stroke)).toBe('rgb(255, 255, 255)')
  }
  await toggle.click()
  await expect(page.getByTestId('doctor-panel')).toBeVisible()
  const panelIcons = page.getByTestId('doctor-panel').locator('svg')
  if ((await panelIcons.count()) > 0) {
    await expect.poll(async () => panelIcons.first().evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)')
  }
  await toggle.click()
  await expect(page.getByTestId('doctor-panel')).toBeHidden()
})

test('settings can hide connection help', async ({ page }) => {
  await onboard(page, 'HideConnections')
  await openHomeSidebar(page)
  await expect(page.getByRole('button', { name: 'Connection doctor' })).toHaveCount(0)

  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await page.getByRole('button', { name: 'Connection', exact: true }).last().click()
  await expect(page.getByRole('button', { name: 'Connection doctor' })).toBeVisible()
  await page.getByRole('switch', { name: 'Hide connection help' }).click()
  await page.keyboard.press('Escape')

  await expect(page.getByRole('button', { name: 'Connection doctor' })).toHaveCount(0)
  await expect(page.getByTestId('conn-health')).toHaveCount(0)
})

test('mobile layout uses a bottom tab bar instead of rail and sidebar', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) >= 640, 'mobile-only layout check')
  await onboard(page, 'MobileTester')
  await expect(page.getByTestId('mobile-tabbar')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Servers' })).toHaveCount(0)
  await page.getByTestId('mobile-tab-chats').click()
  await expect(page.getByTestId('sidebar-search')).toBeVisible()
  await page.getByTestId('mobile-tab-servers').click()
  await expect(page.getByText('Your servers')).toBeVisible()
  await page.getByTestId('mobile-tab-profile').click()
  await expect(page.getByTestId('mobile-profile')).toBeVisible()
  await page.getByTestId('mobile-tab-friends').click()
  await expect(page.getByRole('heading', { name: 'Friends' })).toBeVisible()
})

test('language has its own settings section and the picker drives the locale', async ({ page }) => {
  await onboard(page, 'Picker')
  await openHomeSidebar(page)
  if ((page.viewportSize()?.width ?? 1440) < 640) await page.getByTestId('mobile-tab-profile').click()
  await page.getByRole('button', { name: 'Settings' }).last().click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: 'Language' }).click()
  await expect(page.getByTestId('language-select')).toBeVisible()
  await page.getByTestId('language-select').selectOption('ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.getByTestId('language-select').selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})

test('add-friend panel shows your invite code with copy and QR', async ({ page }) => {
  await onboard(page, 'Coder')
  await page.getByRole('button', { name: 'Add friend' }).click()
  const code = page.getByTestId('my-invite-code')
  await expect(code).toBeVisible()
  await expect(code).toContainText('rascal1:')
  await page.getByTestId('add-panel-copy-code').click()
  await expect(page.getByTestId('add-panel-copy-code')).toHaveText('Copied')
  await page.getByTestId('add-panel-qr-toggle').click()
  await expect(page.getByTestId('add-panel-qr').locator('svg')).toBeVisible()
  await page.getByTestId('add-panel-qr-toggle').click()
  await expect(page.getByTestId('add-panel-qr')).toBeHidden()
})

test('a pasted sentence containing an invite code still works', async ({ page }) => {
  await onboard(page, 'Paster')
  await page.getByRole('button', { name: 'Add friend' }).click()
  await page
    .getByTestId('friends-add-input')
    .fill('hey, add me here: rascal1:bbbbbbbb:Bobby — that is my code')
  await page.getByTestId('friends-add-button').click()
  await expect(page.getByTestId('toast')).toContainText('Request sent')
  await page.getByRole('button', { name: /Pending \d+/ }).click()
  await expect(page.getByTestId('request-out').first()).toBeVisible()
})
