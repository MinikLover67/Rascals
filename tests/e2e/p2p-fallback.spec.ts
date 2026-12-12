import { expect, test, type Page } from '@playwright/test'
import { onboard } from '../helpers'

// Relay-fallback delivery: both peers are forced relay-only (hideIp) with
// the built-in TURN — the DM data channel cannot establish here, so the
// sealed envelope must travel via the Nostr relay mailbox instead.
test.describe('relay fallback transport', () => {
  test.skip(!process.env.RASCALS_P2P, 'set RASCALS_P2P=1 for the live two-peer fallback check')
  test.setTimeout(240_000)

  async function userIdOf(page: Page): Promise<string> {
    return page.evaluate(() => {
      const raw = localStorage.getItem('rascals.identity.v1')
      return raw ? (JSON.parse(raw) as { userId: string }).userId : ''
    })
  }

  async function seedPeer(page: Page, friendId: string, friendName: string): Promise<void> {
    await page.evaluate(
      (args) => {
        localStorage.setItem(
          'rascals.friends.v1',
          JSON.stringify([{ userId: args.friendId, displayName: args.friendName, online: true, addedAt: 1 }]),
        )
        const settings = JSON.parse(localStorage.getItem('rascals.settings.v1') ?? '{}') as Record<string, unknown>
        settings.hideIp = true
        settings.defaultTurn = true
        settings.turnUrl = ''
        localStorage.setItem('rascals.settings.v1', JSON.stringify(settings))
      },
      { friendId, friendName },
    )
    await page.reload()
    await page.getByRole('heading', { name: 'Friends' }).waitFor({ timeout: 20_000 })
    const cont = page.getByRole('button', { name: 'Continue' })
    if (await cont.isVisible().catch(() => false)) await cont.click()
  }

  test('message arrives via relay fallback when the DM channel cannot connect', async ({ browser }) => {
    const ctxA = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    const ctxB = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    try {
      await onboard(pageA, 'Alice')
      await onboard(pageB, 'Bob')
      const idA = await userIdOf(pageA)
      const idB = await userIdOf(pageB)
      expect(idA).not.toBe('')
      expect(idB).not.toBe('')
      await seedPeer(pageA, idB, 'Bob')
      await seedPeer(pageB, idA, 'Alice')

      await pageA.getByTestId('friend-row').first().getByRole('button', { name: 'Message Bob' }).click()
      const composer = pageA.getByTestId('composer')
      await composer.fill('hello via relay fallback')
      await composer.press('Enter')
      await expect(pageA.getByText('hello via relay fallback')).toBeVisible()

      // Bob's side: open Alice's chat and see the message WITHOUT any DM
      // data channel (relay-only TURN is dead on this network).
      await pageB.getByTestId('friend-row').first().getByRole('button', { name: 'Message Alice' }).click()
      await expect(pageB.getByText('hello via relay fallback')).toBeVisible({ timeout: 90_000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  // Presence-only path: with the DM data channel impossible (relay-only
  // TURN), the friend must still flip online via Nostr presence beacons.
  // Seeded offline:true here, so any flip to online can only come from the
  // persistent channel. Regression guard for "friend shows offline forever
  // despite both apps open and relays connected".
  test('friend shows online via nostr presence when the DM channel cannot connect', async ({ browser }) => {
    const ctxA = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    const ctxB = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    try {
      await onboard(pageA, 'Alice')
      await onboard(pageB, 'Bob')
      const idA = await userIdOf(pageA)
      const idB = await userIdOf(pageB)
      expect(idA).not.toBe('')
      expect(idB).not.toBe('')
      for (const [page, fid, fname] of [
        [pageA, idB, 'Bob'],
        [pageB, idA, 'Alice'],
      ] as const) {
        await page.evaluate(
          (args) => {
            localStorage.setItem(
              'rascals.friends.v1',
              JSON.stringify([{ userId: args.friendId, displayName: args.friendName, online: false, addedAt: 1 }]),
            )
            const settings = JSON.parse(localStorage.getItem('rascals.settings.v1') ?? '{}') as Record<string, unknown>
            settings.hideIp = true
            settings.defaultTurn = true
            settings.turnUrl = ''
            localStorage.setItem('rascals.settings.v1', JSON.stringify(settings))
          },
          { friendId: fid, friendName: fname },
        )
        await page.reload()
        await page.getByRole('heading', { name: 'Friends' }).waitFor({ timeout: 20_000 })
        const cont = page.getByRole('button', { name: 'Continue' })
        if (await cont.isVisible().catch(() => false)) await cont.click()
      }

      const onlineFlag = (page: Page, fid: string) => () =>
        page.evaluate((f) => {
          const raw = localStorage.getItem('rascals.friends.v1')
          const list = raw ? (JSON.parse(raw) as Array<{ userId: string; online: boolean }>) : []
          return list.find((x) => x.userId === f)?.online ?? false
        }, fid)
      // Beacons publish at +3s then every 30s; give the relay round-trip room.
      await expect.poll(onlineFlag(pageA, idB), { timeout: 90_000 }).toBe(true)
      await expect.poll(onlineFlag(pageB, idA), { timeout: 90_000 }).toBe(true)
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })
})
