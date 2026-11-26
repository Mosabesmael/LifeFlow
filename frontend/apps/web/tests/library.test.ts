import { describe, expect, it } from 'vitest'
import { parseLibraryMarkdown } from '@lifeflow/localization/library'

describe('library Markdown', () => {
  it('keeps raw HTML and unsafe Markdown destinations as text', () => {
    const blocks = parseLibraryMarkdown('<img src=x onerror=alert(1)>\n[Unsafe](javascript:alert(1))\n[Credentials](https://user@example.com)')
    const lines = blocks.flatMap(block => block.lines).flat()
    expect(lines.map(token => token.type)).toEqual(['normal', 'normal', 'normal'])
    expect(lines[0].text).toBe('<img src=x onerror=alert(1)>')
  })

  it('parses supported Markdown in mixed Arabic and English content', () => {
    const blocks = parseLibraryMarkdown('# ملاحظات\r\n- **Book**\r\n- [المصدر](https://example.com/)')
    expect(blocks[0]).toEqual({ type: 'heading', lines: [[{ type: 'normal', text: 'ملاحظات' }]] })
    expect(blocks[1]).toEqual({ type: 'list', lines: [
      [{ type: 'strong', text: 'Book' }],
      [{ type: 'link', text: 'المصدر', url: 'https://example.com/' }]
    ] })
  })
})
