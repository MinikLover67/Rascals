import { chromium } from 'playwright'
const OUT = process.env.BRAG_OUT || 'scripts/brag'
const b = await chromium.launch()
// Desktop: seeded conversation open
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 })
const p = await ctx.newPage()
await p.goto('http://localhost:1420/')
await p.getByTestId('onboard-name').fill('Minik')
await p.getByTestId('onboard-create').click()
await p.getByRole('heading', { name: 'Friends' }).waitFor()
const cont = p.getByRole('button', { name: 'Continue' })
if (await cont.isVisible().catch(() => false)) await cont.click()
const now = Date.now()
await p.evaluate(({ now }) => {
  localStorage.setItem('rascals.friends.v1', JSON.stringify([{ userId: 'aaaaaaaa', displayName: 'Aria', online: true, addedAt: now }]))
  const msgs = [
    { id: 'm1', friendId: 'aaaaaaaa', mine: false, ts: now - 90000, rev: 1, body: 'the new build is live — new UI, mobile layout, everything', replyTo: null, editedAt: null, deleted: false, status: 'delivered' },
    { id: 'm2', friendId: 'aaaaaaaa', mine: true, ts: now - 60000, rev: 1, body: 'finally. the phone layout is actually good now', replyTo: null, editedAt: null, deleted: false, status: 'delivered' },
    { id: 'm3', friendId: 'aaaaaaaa', mine: false, ts: now - 30000, rev: 1, body: 'scan the QR in settings and try it on your phone', replyTo: null, editedAt: null, deleted: false, status: 'delivered' },
  ]
  localStorage.setItem('rascals.messages.v2', JSON.stringify({ aaaaaaaa: msgs }))
}, { now })
await p.reload()
await p.getByRole('heading', { name: 'Friends' }).waitFor()
const cont2 = p.getByRole('button', { name: 'Continue' })
if (await cont2.isVisible().catch(() => false)) await cont2.click()
await p.getByTestId('friend-row').first().getByRole('button', { name: 'Message Aria' }).click()
await p.waitForTimeout(600)
await p.screenshot({ path: `${OUT}/shot-desktop-chat.png` })
// Customize sheet
await p.getByTestId('rail-profile').click()
await p.getByRole('button', { name: 'Customize' }).click()
await p.getByTestId('customize-preview').waitFor()
await p.waitForTimeout(400)
await p.screenshot({ path: `${OUT}/shot-desktop-customize.png` })
await ctx.close()
// Mobile: chats tab with the same seeded friend
const mctx = await b.newContext({ viewport: { width: 412, height: 892 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const m = await mctx.newPage()
await m.goto('http://localhost:1420/')
await m.getByTestId('onboard-name').fill('Minik')
await m.getByTestId('onboard-create').click()
await m.getByRole('heading', { name: 'Friends' }).waitFor()
const mcont = m.getByRole('button', { name: 'Continue' })
if (await mcont.isVisible().catch(() => false)) await mcont.click()
await m.evaluate(({ now }) => {
  localStorage.setItem('rascals.friends.v1', JSON.stringify([{ userId: 'aaaaaaaa', displayName: 'Aria', online: true, addedAt: now }]))
}, { now })
await m.reload()
await m.getByRole('heading', { name: 'Friends' }).waitFor()
const mcont2 = m.getByRole('button', { name: 'Continue' })
if (await mcont2.isVisible().catch(() => false)) await mcont2.click()
await m.getByTestId('mobile-tab-chats').tap()
await m.waitForTimeout(400)
await m.screenshot({ path: `${OUT}/shot-mobile-chats.png` })
await b.close()
console.log('assets captured')
