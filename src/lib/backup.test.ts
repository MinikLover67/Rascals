import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup } from './backup'
import { ensureIdentity } from './identity'

describe('full backup', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('exports the identity and the local buckets', async () => {
    await ensureIdentity('Tester')
    localStorage.setItem('rascals.friends.v1', JSON.stringify([{ userId: 'abc' }]))

    const file = await exportBackup()
    expect(file).toContain('rascals-backup-full')
    const parsed = JSON.parse(file as string)
    expect(parsed.identity.userId).toBeTruthy()
    expect(parsed.state['rascals.friends.v1']).toEqual([{ userId: 'abc' }])
  })

  it('returns null when there is no identity to export', async () => {
    expect(await exportBackup()).toBeNull()
  })

  it('restores identity and data buckets', async () => {
    await ensureIdentity('Tester')
    localStorage.setItem('rascals.friends.v1', JSON.stringify([{ userId: 'abc' }]))
    const file = (await exportBackup()) as string

    localStorage.clear()
    const result = await importBackup(file)
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('restored')
    expect(localStorage.getItem('rascals.friends.v1')).toBe('[{"userId":"abc"}]')
  })

  it('accepts an identity-only export', async () => {
    await ensureIdentity('Tester')
    const identityOnly = localStorage.getItem('rascals.identity.v1')
    const result = await importBackup(
      JSON.stringify({ app: 'rascals-identity', v: 1, identity: JSON.parse(identityOnly as string) }),
    )
    expect(result.ok).toBe(true)
    expect(result.summary).toBe('Identity restored.')
  })

  it('rejects files that are not Rascals backups', async () => {
    expect((await importBackup('not json')).ok).toBe(false)
    expect((await importBackup('{"app":"other"}')).ok).toBe(false)
    expect((await importBackup('{"app":"rascals-backup-full"}')).ok).toBe(false)
  })

  it('skips a corrupt bucket instead of failing the whole restore', async () => {
    await ensureIdentity('Tester')
    const file = (await exportBackup()) as string
    const parsed = JSON.parse(file)
    parsed.state['rascals.friends.v1'] = { fine: true }
    parsed.state['rascals.broken.v1'] = { also: 'fine' }

    localStorage.clear()
    const result = await importBackup(JSON.stringify(parsed))
    expect(result.ok).toBe(true)
  })
})
