import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { extractH2Headings } from '../../utils/markdown-headings'
import { GuideMarkdown } from './GuideMarkdown'

const MARKDOWN = `## Cài đặt

> [!WARNING]
> Không tắt máy khi đang cập nhật.

Xem thêm [Kết nối MCP](guide:mcp-connect).

## Cài đặt
`

function renderMarkdown(markdown: string) {
  return render(
    <MemoryRouter>
      <GuideMarkdown markdown={markdown} headings={extractH2Headings(markdown)} />
    </MemoryRouter>,
  )
}

describe('GuideMarkdown', () => {
  it('renders callouts without their marker', () => {
    renderMarkdown(MARKDOWN)
    const callout = screen.getByRole('complementary')
    expect(callout).toHaveTextContent('Không tắt máy khi đang cập nhật.')
    expect(callout).not.toHaveTextContent('[!WARNING]')
  })

  it('turns guide: links into in-app links', () => {
    renderMarkdown(MARKDOWN)
    expect(screen.getByRole('link', { name: 'Kết nối MCP' })).toHaveAttribute('href', '/settings/help/mcp-connect')
  })

  it('gives each section heading its own anchor', () => {
    renderMarkdown(MARKDOWN)
    const ids = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.id)
    expect(ids).toEqual(['cai-dat', 'cai-dat-2'])
  })
})
