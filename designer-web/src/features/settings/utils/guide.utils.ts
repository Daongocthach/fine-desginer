import { GUIDE_CHAPTERS, type GuideArticleMeta, type GuideChapter } from '../content/guide/guide.manifest'
import { extractH2Headings, type MarkdownHeading } from './markdown-headings'
import { normalizeSearchText } from './search.utils'

export interface GuideArticle extends GuideArticleMeta {
  chapter: GuideChapter
  body: string
  headings: MarkdownHeading[]
  /** Body without Markdown syntax, for search and snippets. */
  plainText: string
}

export interface GuideSearchResult {
  article: GuideArticle
  snippet: string
}

const BODIES = import.meta.glob<string>('../content/guide/*.md', { query: '?raw', import: 'default', eager: true })

function bodyOf(slug: string): string {
  return BODIES[`../content/guide/${slug}.md`] ?? ''
}

/** Markdown reduced to readable text: no markers, links shown as their label, one space between words. */
export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/^```.*$/gm, '')
    .replace(/^\s*>\s?\[![A-Z]+\]\s*$/gim, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, '')
    .replace(/[`*_|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const GUIDE_ARTICLES: GuideArticle[] = GUIDE_CHAPTERS.flatMap((chapter) =>
  chapter.articles.map((meta) => {
    const body = bodyOf(meta.slug)
    return { ...meta, chapter, body, headings: extractH2Headings(body), plainText: markdownToPlainText(body) }
  }),
)

export function findGuideArticle(slug: string | undefined): GuideArticle | undefined {
  return GUIDE_ARTICLES.find((article) => article.slug === slug)
}

/** The articles before and after `slug` in reading order. */
export function adjacentGuideArticles(slug: string): { previous?: GuideArticle; next?: GuideArticle } {
  const index = GUIDE_ARTICLES.findIndex((article) => article.slug === slug)
  if (index < 0) return {}
  return { previous: GUIDE_ARTICLES[index - 1], next: GUIDE_ARTICLES[index + 1] }
}

/** Normalised text plus, for each normalised character, its index in the original text. */
function normalizeWithMap(text: string): { normalized: string; map: number[] } {
  let normalized = ''
  const map: number[] = []
  for (let index = 0; index < text.length; index += 1) {
    const piece = normalizeSearchText(text[index]) || (text[index] === ' ' ? ' ' : '')
    for (let k = 0; k < piece.length; k += 1) map.push(index)
    normalized += piece
  }
  return { normalized, map }
}

const SNIPPET_RADIUS = 80

/** A short excerpt of `text` around the first place `term` appears. */
function snippetAround(text: string, term: string): string {
  const { normalized, map } = normalizeWithMap(text)
  const at = normalized.indexOf(term)
  if (at < 0) return text.slice(0, SNIPPET_RADIUS * 2).trim() + (text.length > SNIPPET_RADIUS * 2 ? '…' : '')
  const start = Math.max(0, map[at] - SNIPPET_RADIUS)
  const end = Math.min(text.length, map[at] + term.length + SNIPPET_RADIUS)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`
}

/** Articles containing every word of `query`, best matches (title, then description, then body) first. */
export function searchGuide(query: string): GuideSearchResult[] {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []
  return GUIDE_ARTICLES.map((article) => {
    const title = normalizeSearchText(article.title)
    const description = normalizeSearchText(`${article.description} ${article.chapter.title}`)
    const body = normalizeSearchText(article.plainText)
    let score = 0
    for (const term of terms) {
      if (title.includes(term)) score += 10
      else if (description.includes(term)) score += 4
      else if (body.includes(term)) score += 1
      else return null
    }
    const bodyTerm = terms.find((term) => body.includes(term))
    const snippet = bodyTerm ? snippetAround(article.plainText, bodyTerm) : article.description
    return { article, snippet, score }
  })
    .filter((result): result is GuideSearchResult & { score: number } => result !== null)
    .sort((a, b) => b.score - a.score)
    .map(({ article, snippet }) => ({ article, snippet }))
}
