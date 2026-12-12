import { describe, expect, it } from 'vitest'
import { qrSvg } from './qr'

describe('qrSvg', () => {
  it('renders an SVG for the given payload', async () => {
    const svg = await qrSvg('rascals://pair/abc123')
    expect(svg).toContain('<svg')
    expect(svg).toContain('</svg>')
    // Ink modules on white — white-on-transparent was invisible on the light UI.
    expect(svg).toContain('#0f0d0c')
  })

  it('renders a different module count for different payloads', async () => {
    const a = await qrSvg('rascals://pair/abc123')
    const b = await qrSvg('rascals://pair/a-much-longer-payload-value')
    expect(a).not.toBe(b)
  })
})
