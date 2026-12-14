import { describe, expect, it } from 'vitest'
import { GUIDE_CHAPTERS } from '../content/guide/guide.manifest'
import { adjacentGuideArticles, GUIDE_ARTICLES, markdownToPlainText, searchGuide } from './guide.utils'
import { extractH2Headings } from './markdown-headings'

describe('guide content', () => {
  it('has a non-empty Markdown body for every article in the manifest', () => {
    const missing = GUIDE_ARTICLES.filter((article) => article.body.trim().length === 0).map((article) => article.slug)
    expect(missing).toEqual([])
  })

  it('uses each slug once', () => {
    const slugs = GUIDE_CHAPTERS.flatMap((chapter) => chapter.articles.map((article) => article.slug))
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('links only to articles that exist', () => {
    const slugs = new Set(GUIDE_ARTICLES.map((article) => article.slug))
    const broken = GUIDE_ARTICLES.flatMap((article) =>
      [...article.body.matchAll(/\]\(guide:([a-z0-9-]+)/g)]
        .map((match) => match[1])
        .filter((slug) => !slugs.has(slug))
        .map((slug) => `${article.slug} → ${slug}`),
    )
    expect(broken).toEqual([])
  })
})

describe('extractH2Headings', () => {
  it('gives repeated headings unique anchors and skips code fences', () => {
    const headings = extractH2Headings('## Lưu ý\n\n```\n## not a heading\n```\n## Lưu ý\n')
    expect(headings).toEqual([
      { id: 'luu-y', title: 'Lưu ý', line: 1 },
      { id: 'luu-y-2', title: 'Lưu ý', line: 6 },
    ])
  })
})

describe('markdownToPlainText', () => {
  it('drops Markdown markers and keeps link labels', () => {
    expect(markdownToPlainText('## Mục\n\n> [!TIP]\n> Bấm **Lưu** rồi xem [bài khác](guide:faq).')).toBe(
      'Mục Bấm Lưu rồi xem bài khác.',
    )
  })
})

describe('searchGuide', () => {
  it('matches without Vietnamese marks and ranks title matches first', () => {
    const results = searchGuide('thanh vien')
    expect(results[0]?.article.slug).toBe('project-members')
  })

  it('returns nothing for an empty query', () => {
    expect(searchGuide('   ')).toEqual([])
  })
})

describe('adjacentGuideArticles', () => {
  it('follows reading order across chapters', () => {
    const lastOfFirst = GUIDE_CHAPTERS[0].articles.at(-1)!.slug
    expect(adjacentGuideArticles(lastOfFirst).next?.slug).toBe(GUIDE_CHAPTERS[1].articles[0].slug)
    expect(adjacentGuideArticles(GUIDE_ARTICLES[0].slug).previous).toBeUndefined()
  })
})
