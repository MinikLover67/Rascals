import { describe, expect, it } from 'vitest'
import { appPlatform, platformFromAgent, supportsOsBlur } from './platform'

// platformFromAgent is pure, so every case is pinned without stubbing
// navigator; appPlatform/supportsOsBlur are exercised against whatever
// agent the test runner itself carries (jsdom = 'web' or 'linux').

const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36'

describe('platformFromAgent', () => {
  it('recognizes Windows, macOS and desktop Linux', () => {
    expect(platformFromAgent(WIN)).toBe('windows')
    expect(platformFromAgent(MAC)).toBe('mac')
    expect(platformFromAgent(LINUX)).toBe('linux')
  })

  it('does not treat Android phones as desktop Linux', () => {
    expect(platformFromAgent(ANDROID)).toBe('web')
  })

  it('falls back to web for unknown agents', () => {
    expect(platformFromAgent('curl/8.0')).toBe('web')
    expect(platformFromAgent('')).toBe('web')
  })
})

describe('appPlatform / supportsOsBlur', () => {
  it('agree with the agent-based mapping', () => {
    const p = appPlatform()
    expect(['windows', 'mac', 'linux', 'web']).toContain(p)
    expect(supportsOsBlur()).toBe(p === 'windows' || p === 'mac')
  })
})
