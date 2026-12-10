import { beforeAll, describe, expect, it } from 'vitest'
import sodium from 'libsodium-wrappers'
import { openBox, seal, sessionKey } from './box'

/**
 * Pairwise encryption is the core promise of the app: if this breaks, two
 * friends can read each other's traffic. These tests derive a real shared
 * key from two real Ed25519 identities and check both directions.
 */
describe('pairwise encryption', () => {
  beforeAll(async () => {
    await sodium.ready
  })

  function makeIdentity() {
    const kp = sodium.crypto_sign_keypair()
    return {
      userId: sodium.to_base64(kp.publicKey, sodium.base64_variants.URLSAFE_NO_PADDING),
      secretKey: sodium.to_base64(kp.privateKey, sodium.base64_variants.URLSAFE_NO_PADDING),
    }
  }

  it('derives the same session key on both sides', async () => {
    const a = makeIdentity()
    const b = makeIdentity()
    const keyA = await sessionKey(a.secretKey, b.userId)
    const keyB = await sessionKey(b.secretKey, a.userId)
    expect(keyA).toHaveLength(32)
    expect(Array.from(keyA)).toEqual(Array.from(keyB))
  })

  it('derives a different key for a different peer', async () => {
    const a = makeIdentity()
    const b = makeIdentity()
    const c = makeIdentity()
    const keyAB = await sessionKey(a.secretKey, b.userId)
    const keyAC = await sessionKey(a.secretKey, c.userId)
    expect(Array.from(keyAB)).not.toEqual(Array.from(keyAC))
  })

  it('round-trips a message and rejects a tampered box', async () => {
    const a = makeIdentity()
    const b = makeIdentity()
    const key = await sessionKey(a.secretKey, b.userId)

    const { nonce, box } = await seal(key, 'hello over the direct line')
    expect(await openBox(key, nonce, box)).toBe('hello over the direct line')

    const tampered = box.slice(0, -2) + (box.endsWith('AA') ? 'BB' : 'AA')
    expect(await openBox(key, nonce, tampered)).toBeNull()
  })

  it('cannot open a message sealed for another key', async () => {
    const a = makeIdentity()
    const b = makeIdentity()
    const c = makeIdentity()
    const keyAB = await sessionKey(a.secretKey, b.userId)
    const keyAC = await sessionKey(a.secretKey, c.userId)

    const { nonce, box } = await seal(keyAB, 'for b only')
    expect(await openBox(keyAC, nonce, box)).toBeNull()
  })

  it('uses a fresh nonce for every message', async () => {
    const a = makeIdentity()
    const b = makeIdentity()
    const key = await sessionKey(a.secretKey, b.userId)
    const first = await seal(key, 'same text')
    const second = await seal(key, 'same text')
    expect(first.nonce).not.toBe(second.nonce)
    expect(first.box).not.toBe(second.box)
  })
})
