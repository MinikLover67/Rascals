import { beforeEach, describe, expect, it } from 'vitest'
import { ensureIdentity, exportIdentity, importIdentity, renameIdentity } from './identity'

const KEY = 'rascals.identity.v1'

describe('identity', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('creates a keypair on first run and keeps it afterwards', async () => {
    const created = await ensureIdentity('Tester')
    expect(created).not.toBeNull()
    expect(created?.userId.length).toBeGreaterThan(20)
    expect(created?.secretKey.length).toBeGreaterThan(20)

    const again = await ensureIdentity('Someone else')
    expect(again?.userId).toBe(created?.userId)
    expect(again?.name).toBe('Tester')
  })

  it('returns null when there is no identity and no name is given', async () => {
    expect(await ensureIdentity()).toBeNull()
  })

  it('renames without touching the keys', async () => {
    const created = await ensureIdentity('Tester')
    const renamed = await renameIdentity('  New Name  ')
    expect(renamed?.name).toBe('New Name')
    expect(renamed?.userId).toBe(created?.userId)
    expect(renamed?.secretKey).toBe(created?.secretKey)
  })

  it('refuses an empty rename and a rename without an identity', async () => {
    expect(await renameIdentity('   ')).toBeNull()
    expect(await renameIdentity('Tester')).toBeNull()
  })

  it('exports and restores an identity through a file', async () => {
    const created = await ensureIdentity('Tester')
    const file = await exportIdentity()
    expect(file).toContain('rascals-identity')

    localStorage.clear()
    expect(await ensureIdentity()).toBeNull()

    const restored = await importIdentity(file as string)
    expect(restored?.userId).toBe(created?.userId)
    expect(restored?.name).toBe('Tester')
  })

  it('rejects a backup whose keypair does not verify', async () => {
    const created = await ensureIdentity('Tester')
    const file = JSON.parse((await exportIdentity()) as string)
    file.identity.publicKey = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
    expect(await importIdentity(JSON.stringify(file))).toBeNull()
    expect(created).not.toBeNull()
  })

  it('rejects files that are not Rascals identities', async () => {
    expect(await importIdentity('not json')).toBeNull()
    expect(await importIdentity('{"app":"something-else"}')).toBeNull()
    expect(await importIdentity('{"app":"rascals-identity","identity":{}}')).toBeNull()
  })

  it('ignores a corrupt stored identity', async () => {
    localStorage.setItem(KEY, '{not json')
    expect(await ensureIdentity()).toBeNull()
    const created = await ensureIdentity('Fresh')
    expect(created?.name).toBe('Fresh')
  })
})
