import { expect, test } from '@playwright/test'
import { connectPeers } from '../p2p-flow'

/**
 * Real two-peer 1:1 voice call over the actual signaling + media rooms,
 * with fake media devices (no real mic). Opt-in like the other live P2P
 * suites: RASCALS_P2P=1 npm run test:e2e — relays must be reachable.
 */
// Fake media must be a browser-launch flag, so it lives at file top level.
test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
})

test.describe('two-peer voice call', () => {
  test.skip(!process.env.RASCALS_P2P, 'set RASCALS_P2P=1 to run live signaling tests')

  test('offer rings the callee, accept connects media, hangup ends both sides', async ({ browser }) => {
    test.setTimeout(240_000)
    const { ctxA, ctxB, pageA, pageB } = await connectPeers(browser)

    await pageB.getByTestId('friend-row').first().getByRole('button', { name: 'Message Alice' }).click()
    await pageB.getByTestId('call-button').click()

    // Callee sees the incoming-call modal (and caller is ringing, not stuck
    // on a silent failure).
    await expect(pageA.getByTestId('accept-call')).toBeVisible({ timeout: 60_000 })
    await pageA.getByTestId('accept-call').click()

    // Media connects on both sides: the persistent control bar appears.
    await expect(pageA.getByTestId('leave-call')).toBeVisible({ timeout: 60_000 })
    await expect(pageB.getByTestId('leave-call')).toBeVisible({ timeout: 60_000 })

    await pageB.getByTestId('leave-call').click()
    await expect(pageA.getByTestId('leave-call')).toHaveCount(0, { timeout: 60_000 })
    await expect(pageB.getByTestId('leave-call')).toHaveCount(0)

    await ctxA.close()
    await ctxB.close()
  })

  test('decline ends the call on both sides', async ({ browser }) => {
    test.setTimeout(240_000)
    const { ctxA, ctxB, pageA, pageB } = await connectPeers(browser)

    await pageB.getByTestId('friend-row').first().getByRole('button', { name: 'Message Alice' }).click()
    await pageB.getByTestId('call-button').click()
    await expect(pageA.getByTestId('accept-call')).toBeVisible({ timeout: 60_000 })
    await pageA.getByRole('button', { name: 'Decline' }).click()

    await expect(pageB.getByTestId('leave-call')).toHaveCount(0, { timeout: 60_000 })
    await expect(pageA.getByTestId('accept-call')).toHaveCount(0)

    await ctxA.close()
    await ctxB.close()
  })
})
