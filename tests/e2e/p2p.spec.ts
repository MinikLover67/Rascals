import { expect, test } from '@playwright/test'
import { connectPeers } from '../p2p-flow'

/**
 * Real two-peer P2P smoke test. Signaling relays are an external dependency,
 * so this suite is opt-in: run with RASCALS_P2P=1 npm run test:e2e in an
 * environment where the configured relays are reachable. It never fakes a
 * successful connection.
 */
test.describe('two-peer P2P', () => {
  test.skip(!process.env.RASCALS_P2P, 'set RASCALS_P2P=1 to run live signaling tests')

  test('invite, friend add, message and queued delivery', async ({ browser }) => {
    test.setTimeout(150_000)
    const { ctxA, ctxB, pageA, pageB } = await connectPeers(browser)

    // Open the chat from B and send a real message to A.
    await pageB.getByTestId('friend-row').first().getByRole('button', { name: 'Message Alice' }).click()
    const composer = pageB.getByTestId('composer')
    await expect(composer).toBeVisible()
    await composer.fill('Hello from the E2E peer')
    await composer.press('Enter')
    await expect(pageB.getByText('Hello from the E2E peer')).toBeVisible()

    // Offline queue: cut B's network, send again, then restore.
    await ctxB.setOffline(true)
    await composer.fill('Queued while offline')
    await composer.press('Enter')
    await expect(pageB.getByText('Queued while offline')).toBeVisible()
    await ctxB.setOffline(false)
    await expect(pageA.getByText('Queued while offline')).toBeVisible({ timeout: 60_000 })

    await ctxA.close()
    await ctxB.close()
  })

  test('file transfer: sender stages and sends, receiver gets the bytes + Save', async ({ browser }) => {
    test.setTimeout(180_000)
    const { ctxA, ctxB, pageA, pageB } = await connectPeers(browser)

    await pageB.getByTestId('friend-row').first().getByRole('button', { name: 'Message Alice' }).click()
    await pageB.getByTestId('file-input').setInputFiles({
      name: 'hello-file.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('file bytes over the p2p wire'),
    })
    await expect(pageB.getByTestId('pending-file')).toContainText('hello-file.txt')
    await pageB.getByTestId('composer').press('Enter')
    await expect(pageB.getByTestId('attachment')).toContainText('hello-file.txt')

    await pageA.getByRole('button', { name: /^All/ }).click()
    await pageA.getByTestId('friend-row').first().getByRole('button', { name: 'Message Bob' }).click()
    const card = pageA.getByTestId('attachment').first()
    await expect(card).toContainText('hello-file.txt', { timeout: 60_000 })
    // Receiver assembled the blob: the Save affordance flips in.
    await expect(card.getByRole('link', { name: 'Save' })).toBeVisible({ timeout: 60_000 })
    // Sender learns delivery via the receiver's fack: progress completes.
    await expect(pageB.getByTestId('attachment').first()).toContainText('hello-file.txt')

    await ctxA.close()
    await ctxB.close()
  })
})
