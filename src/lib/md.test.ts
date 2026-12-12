import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './md'

describe('renderMarkdown', () => {
  it('neutralizes stored XSS (audit A1)', () => {
    const html = renderMarkdown('<script>alert(1)</script>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('escapes quotes so href attributes cannot break out', () => {
    const html = renderMarkdown('[x](https://e.com/"onload="alert(1))')
    expect(html).not.toContain('"onload="')
  })

  it('renders links with rel/target, bare URLs autolinked', () => {
    const html = renderMarkdown('[Docs](https://e.com) and https://f.com/x')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('>Docs</a>')
    expect(html).toContain('>https://f.com/x</a>')
  })

  it('renders code, bold, italic, mentions', () => {
    expect(renderMarkdown('`a+b`')).toContain('<code')
    expect(renderMarkdown('**bold**')).toContain('<strong>bold</strong>')
    expect(renderMarkdown('*it*')).toContain('<em>it</em>')
    expect(renderMarkdown('hi @minik')).toContain('@minik')
  })


  it('renders fenced code blocks with a header, highlights tokens, and escapes code', () => {
    const html = renderMarkdown('```ts\nconst x = "<b>hi</b>" // note\n```')
    expect(html).toContain('data-testid="code-block"')
    expect(html).toContain('>ts</span>')
    expect(html).toContain('data-copy-code=')
    expect(html).toContain('tok-kw')
    expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;')
    expect(html).not.toContain('<b>hi</b>')
    expect(html).not.toContain('<br />')
  })

  it('keeps fenced code inert even with script tags inside', () => {
    const html = renderMarkdown('```\n<script>alert(1)</script>\n```')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })
  it('keeps newlines as breaks', () => {
    expect(renderMarkdown('a\nb')).toContain('a<br />b')
  })
})
