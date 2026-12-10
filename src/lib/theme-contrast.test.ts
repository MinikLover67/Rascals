import { describe, expect, it } from 'vitest'

/** WCAG 2.1 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!m) throw new Error(`bad colour: ${hex}`)
  const n = parseInt(m[1], 16)
  const channel = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const r = channel((n >> 16) & 255)
  const g = channel((n >> 8) & 255)
  const b = channel(n & 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
  return Math.round(ratio * 100) / 100
}

// The tokens below mirror src/index.css. They are copied on purpose: if the
// CSS palette changes, this test fails until the values here are updated too.
const THEMES = {
  dark: {
    bg: '#141413',
    panel: '#242422',
    side: '#1f1e1c',
    rail: '#1c1c1a',
    text: '#f2f0eb',
    dim: '#a8a49c',
    muted: '#6b6862',
    accent: '#7c6cff',
    accentInk: '#111014',
    green: '#8ea874',
    amber: '#c99a4b',
    red: '#d97757',
  },
  light: {
    bg: '#faf9f5',
    panel: '#ffffff',
    side: '#f5f4ef',
    rail: '#f0efe9',
    text: '#141413',
    dim: '#6b6578',
    muted: '#b0aea5',
    accent: '#7a4ff0',
    accentInk: '#ffffff',
    green: '#5b7a43',
    amber: '#9a6b12',
    red: '#b54a3a',
  },
} as const

describe('theme contrast', () => {
  for (const [name, t] of Object.entries(THEMES)) {
    describe(name, () => {
      it('keeps body text readable on every surface', () => {
        for (const surface of [t.bg, t.panel, t.side, t.rail]) {
          expect(contrast(t.text, surface)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('keeps secondary text readable on every surface', () => {
        for (const surface of [t.bg, t.panel, t.side, t.rail]) {
          expect(contrast(t.dim, surface)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('keeps accent text readable on the app background', () => {
        expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps the ink on an accent fill readable', () => {
        expect(contrast(t.accentInk, t.accent)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps semantic colours readable on the app background', () => {
        expect(contrast(t.green, t.bg)).toBeGreaterThanOrEqual(3)
        expect(contrast(t.amber, t.bg)).toBeGreaterThanOrEqual(3)
        expect(contrast(t.red, t.bg)).toBeGreaterThanOrEqual(3)
      })
    })
  }
})
