import { describe, expect, it } from 'vitest'
import { isRTL, resolveLocale, translate } from './i18n'

describe('resolveLocale', () => {
  it('explicit setting wins over system languages', () => {
    expect(resolveLocale('en', ['ar-EG'])).toBe('en')
    expect(resolveLocale('ar', ['en-US'])).toBe('ar')
  })

  it("system follows the first matching browser language", () => {
    expect(resolveLocale('system', ['ar-EG', 'en'])).toBe('ar')
    expect(resolveLocale('system', ['fr-FR', 'ar'])).toBe('ar')
    expect(resolveLocale('system', ['en-US'])).toBe('en')
    expect(resolveLocale('system', ['de-DE'])).toBe('en')
    expect(resolveLocale(undefined, [])).toBe('en')
  })
})

describe('translate', () => {
  it('interpolates variables in both locales', () => {
    expect(translate('en', 'composer.messageTo', { name: 'Aria' })).toBe('Message Aria')
    expect(translate('ar', 'composer.messageTo', { name: 'آريا' })).toBe('راسل آريا')
    expect(translate('ar', 'files.percentUploaded', { pct: 42 })).toContain('42')
  })

  it('falls back to English text when a variable is missing', () => {
    expect(translate('en', 'call.couldNotReach')).toContain('{name}')
  })
})

describe('isRTL', () => {
  it('only Arabic is RTL', () => {
    expect(isRTL('ar')).toBe(true)
    expect(isRTL('en')).toBe(false)
  })
})
