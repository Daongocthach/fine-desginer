export interface MarkdownHeading {
  id: string
  title: string
  /** 1-based source line, used to match the rendered heading to its anchor. */
  line: number
}

/** URL-safe anchor for a heading: lower case, Vietnamese marks removed, words joined by "-". */
export function headingSlug(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** The level-2 headings (`## …`) of a Markdown document, outside fenced code blocks, with unique anchors. */
export function extractH2Headings(markdown: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const used = new Map<string, number>()
  let inFence = false
  markdown.split('\n').forEach((line, index) => {
    if (line.trimStart().startsWith('```')) inFence = !inFence
    if (inFence) return
    const match = /^##\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match) return
    const title = match[1].replace(/[`*_]/g, '')
    const base = headingSlug(title) || 'section'
    const seen = used.get(base) ?? 0
    used.set(base, seen + 1)
    headings.push({ id: seen === 0 ? base : `${base}-${seen + 1}`, title, line: index + 1 })
  })
  return headings
}
