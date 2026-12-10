import { describe, expect, it } from 'vitest'
import { embedUrl, extractYouTubeId, thumbUrl } from './youtube'

describe('extractYouTubeId', () => {
  it('finds the id in every supported link shape', () => {
    const id = 'dQw4w9WgXcQ'
    expect(extractYouTubeId(`https://www.youtube.com/watch?v=${id}`)).toBe(id)
    expect(extractYouTubeId(`https://youtu.be/${id}`)).toBe(id)
    expect(extractYouTubeId(`https://www.youtube.com/shorts/${id}`)).toBe(id)
    expect(extractYouTubeId(`https://www.youtube.com/embed/${id}`)).toBe(id)
  })

  it('finds the id when it is not the only text on the line', () => {
    expect(extractYouTubeId('watch this https://youtu.be/dQw4w9WgXcQ now')).toBe('dQw4w9WgXcQ')
  })

  it('ignores links that are not YouTube', () => {
    expect(extractYouTubeId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(extractYouTubeId('just some text')).toBeNull()
    expect(extractYouTubeId('')).toBeNull()
  })

  it('ignores a YouTube link with a malformed id', () => {
    expect(extractYouTubeId('https://youtu.be/short')).toBeNull()
  })
})

describe('thumbnail and embed urls', () => {
  it('builds the thumbnail url', () => {
    expect(thumbUrl('abc123')).toBe('https://i.ytimg.com/vi/abc123/hqdefault.jpg')
  })

  it('builds a no-cookie embed url that autoplays', () => {
    expect(embedUrl('abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0',
    )
  })
})
