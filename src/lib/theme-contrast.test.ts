import { readFileSync } from 'node:fs'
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

// Read the real stylesheet so this test cannot pass with a stale copy of the
// palette. The values in src/index.css are the single source of truth.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const themeBlock = /@theme\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
const overrides = new Map<string, string>()
for (const match of css.matchAll(/\[data-theme='([a-z0-9]+)'\]\s*\{([\s\S]*?)\n\}/g)) {
  overrides.set(match[1], match[2])
}

function token(block: string, name: string): string {
  const value = new RegExp(`--color-rascal-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1]
  if (!value) throw new Error(`missing token --color-rascal-${name}`)
  return value
}

const names = ['light', 'ch1', 'ch2', 'ch3'] as const
const themes = Object.fromEntries(
  names.map((name) => {
    const block = `${themeBlock}\n${overrides.get(name) ?? ''}`
    return [
      name,
      {
        bg: token(block, 'bg'),
        panel: token(block, 'panel'),
        side: token(block, 'side'),
        el: token(block, 'el'),
        chat: token(block, 'chat'),
        rail: token(block, 'rail'),
        text: token(block, 'text'),
        dim: token(block, 'dim'),
        muted: token(block, 'muted'),
        accent: token(block, 'accent'),
        accentText: token(block, 'accent-text'),
        accentSoft: token(block, 'accent-soft'),
        green: token(block, 'green'),
        amber: token(block, 'amber'),
        red: token(block, 'red'),
      },
    ]
  }),
) as unknown as Record<(typeof names)[number], Record<string, string>>

describe('theme contrast', () => {
  for (const name of names) {
    const t = themes[name]
    const surfaces = [t.bg, t.panel, t.side, t.el, t.chat, t.rail]

    describe(name, () => {
      it('keeps primary text readable on every surface', () => {
        for (const surface of surfaces) expect(contrast(t.text, surface)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps secondary text readable on every surface', () => {
        for (const surface of surfaces) expect(contrast(t.dim, surface)).toBeGreaterThanOrEqual(4.5)
      })

      it('keeps muted meta text legible', () => {
        expect(contrast(t.muted, t.bg)).toBeGreaterThanOrEqual(3)
        expect(contrast(t.muted, t.el)).toBeGreaterThanOrEqual(3)
      })

      it('keeps accent text readable on surfaces and on its soft fill', () => {
        for (const surface of [...surfaces, t.accentSoft]) {
          expect(contrast(t.accentText, surface)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('keeps white ink readable on an accent fill', () => {
        expect(contrast('#ffffff', t.accent)).toBeGreaterThanOrEqual(4.5)
      })

    })
  }
})
