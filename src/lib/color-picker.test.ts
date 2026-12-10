import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex } from './color-picker'

describe('color picker conversions', () => {
  it('round-trips hex through hsv', () => {
    for (const hex of ['#7c6cff', '#ffffff', '#000000', '#3ddc84', '#ff5d5d', '#123456']) {
      expect(hsvToHex(hexToHsv(hex)).toLowerCase()).toBe(hex.toLowerCase())
    }
  })

  it('reads black as zero saturation and full darkness', () => {
    expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 })
  })

  it('reads white as zero saturation and full brightness', () => {
    const hsv = hexToHsv('#ffffff')
    expect(hsv.s).toBe(0)
    expect(hsv.v).toBe(1)
  })

  it('falls back to a usable hue for malformed input', () => {
    expect(hexToHsv('nope')).toEqual({ h: 258, s: 0.76, v: 1 })
    expect(hexToHsv('#abc')).toEqual({ h: 258, s: 0.76, v: 1 })
  })

  it('produces six-digit hex output', () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toMatch(/^#[0-9a-f]{6}$/)
  })
})
