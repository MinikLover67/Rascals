import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { onboard } from './helpers'

export interface PeerPair {
  ctxA: BrowserContext
  ctxB: BrowserContext
  pageA: Page
  pageB: Page
}

/**
 * Boot two isolated identities in one Chromium process and make them friends
 * over the real signaling path. Two contexts in one process keep their own
 * storage and RTCPeerConnection without the cross-context DTLS stalls.
 */
export async function connectPeers(browser: Browser, timeout = 60_000): Promise<PeerPair> {
  const ctxA = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const ctxB = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const pageA = await ctxA.newPage()
  const pageB = await ctxB.newPage()

  await onboard(pageA, 'Alice')
  await onboard(pageB, 'Bob')

  await pageA.getByTestId('show-code').click()
  const code = (await pageA.getByTestId('invite-code').textContent())?.trim() ?? ''
  expect(code).not.toBe('')

  await pageB.getByTestId('add-input').fill(code)
  await pageB.getByTestId('add-button').click()

  await expect(pageA.getByTestId('request-in')).toBeVisible({ timeout })
  await pageA.getByTestId('accept-request').click()
  await expect(pageB.getByTestId('friend-row')).toBeVisible({ timeout })

  return { ctxA, ctxB, pageA, pageB }
}
