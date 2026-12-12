// Tiny markdown subset for chat: fenced code blocks, code spans, bold,
// italic, links. Everything is HTML-escaped first; links open outside the app.

const PLACEHOLDER = '\u0000'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function unescapeHtml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

const TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|if|else|for|while|import|from|export|default|class|extends|new|await|async|try|catch|throw|switch|case|break|continue|typeof|instanceof|in|of|do|void|delete|yield)\b|\b(\d[\d_]*(\.\d+)?)\b/g

/** Minimal token highlighting for fenced blocks. Input is raw code; every
 * segment is escaped before wrapping, so this stays XSS-safe. */
function highlightCode(raw: string): string {
  let out = ''
  let last = 0
  for (const m of raw.matchAll(TOKEN_RE)) {
    const index = m.index ?? 0
    out += escapeHtml(raw.slice(last, index))
    const klass = m[1] ? 'tok-com' : m[2] ? 'tok-str' : m[4] ? 'tok-num' : 'tok-kw'
    out += `<span class="${klass}">${escapeHtml(m[0])}</span>`
    last = index + m[0].length
  }
  out += escapeHtml(raw.slice(last))
  return out
}

export function renderMarkdown(src: string): string {
  const stash: string[] = []
  const keep = (html: string): string => {
    stash.push(html)
    return `${PLACEHOLDER}${stash.length - 1}${PLACEHOLDER}`
  }
  const restore = (s: string): string =>
    s.replace(
      new RegExp(`${PLACEHOLDER}(\\d+)${PLACEHOLDER}`, 'g'),
      (_m: string, i: string) => stash[Number(i)] ?? '',
    )

  // Escape HTML metacharacters AND quotes: URLs are interpolated into
  // double-quoted href attributes below, so an unescaped " breaks out into
  // event-handler injection (stored XSS — see SECURITY.md audit A1).
  let esc = src
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

  // Fenced code blocks first (Astryx-style header + copy button). The raw
  // code rides in the copy button as URI-encoded text; the visible code is
  // token-highlighted from the unescaped source, segment by segment.
  esc = esc.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_m: string, lang: string, code: string) => {
    const raw = unescapeHtml(code).replace(/\n$/, '')
    const label = lang || 'text'
    return keep(
      `<div class="code-block" data-testid="code-block">` +
        `<div class="code-block-head"><span>${label}</span>` +
        `<button type="button" class="code-block-copy" data-copy-code="${encodeURIComponent(raw)}">Copy</button></div>` +
        `<pre><code>${highlightCode(raw)}</code></pre></div>`,
    )
  })

  esc = esc.replace(/`([^`\n]+)`/g, (_m: string, code: string) =>
    keep(`<code class="rounded bg-black/30 px-1 font-mono text-[12px]">${code}</code>`),
  )
  esc = esc.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_m: string, text: string, url: string) =>
      keep(
        `<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-rascal-accent-text underline">${text}</a>`,
      ),
  )
  esc = esc.replace(
    /(^|[\s(])((https?:\/\/)[^\s<]+)/g,
    (_m: string, pre: string, url: string) =>
      keep(
        `${pre}<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-rascal-accent-text underline">${url}</a>`,
      ),
  )
  esc = esc.replace(/\*\*([^*]+)\*\*/g, (_m: string, b: string) =>
    keep(`<strong>${b}</strong>`),
  )
  esc = esc.replace(/(^|[^*\w])\*([^*\n]+)\*/g, (_m: string, pre: string, i: string) =>
    keep(`${pre}<em>${i}</em>`),
  )
  // @mentions highlight (1:1 chats are small, so highlight only).
  esc = esc.replace(/(^|\s)(@[A-Za-z0-9_.-]+)/g, (_m: string, pre: string, m: string) =>
    keep(`${pre}<span class="rounded bg-rascal-accent/25 px-1 text-rascal-accent-text">${m}</span>`),
  )

  // Newlines become breaks everywhere except inside stashed code blocks
  // (placeholders carry no newlines), so <pre> keeps its real line breaks.
  return restore(esc.replace(/\n/g, '<br />'))
}
