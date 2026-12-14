import { Children, createContext, isValidElement, useContext, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Markdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { AlertTriangle, Check, Copy, Info, Lightbulb, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { copyText } from '../../utils/clipboard'
import type { MarkdownHeading } from '../../utils/markdown-headings'
import { remarkCallouts, type CalloutKind } from '../../utils/remark-callouts'

const GUIDE_LINK = 'guide:'

/** Anchor id of each `##` heading, by its source line. */
const HeadingIdsContext = createContext<Map<number, string>>(new Map())

/** Plain text of rendered Markdown children, for copy buttons. */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

function CodeBlock({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const code = textOf(children).replace(/\n$/, '')

  const copy = async () => {
    if (!(await copyText(code))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const label = copied ? t('settings.helpCenter.copied') : t('settings.helpCenter.copy')

  return (
    <div className="group relative mt-4">
      <pre className="overflow-x-auto rounded-lg border border-border bg-muted/60 p-4 pr-12 font-mono text-xs leading-6 text-foreground">
        {code}
      </pre>
      <SimpleTooltip content={label}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={copy}
          aria-label={label}
          className="absolute right-2 top-2 h-8 w-8 bg-muted text-muted-foreground hover:bg-accent"
        >
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </Button>
      </SimpleTooltip>
    </div>
  )
}

const CALLOUTS: Record<CalloutKind, { icon: LucideIcon; className: string; iconClassName: string }> = {
  note: { icon: Info, className: 'border-primary/30 bg-primary/5', iconClassName: 'text-primary' },
  tip: { icon: Lightbulb, className: 'border-success/30 bg-success/5', iconClassName: 'text-success' },
  warning: { icon: AlertTriangle, className: 'border-warning/40 bg-warning/10', iconClassName: 'text-warning' },
}

function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const { t } = useTranslation()
  const { icon: Icon, className, iconClassName } = CALLOUTS[kind]
  return (
    <aside
      aria-label={t(`settings.helpCenter.callout.${kind}`)}
      className={cn('mt-5 flex gap-3 rounded-lg border px-4 py-3', className)}
    >
      <Icon size={18} aria-hidden="true" className={cn('mt-1 shrink-0', iconClassName)} />
      <div className="min-w-0 flex-1 [&>*:first-child]:mt-0 [&_p]:text-foreground/90">{children}</div>
    </aside>
  )
}

function Heading2({ line, children }: { line?: number; children: ReactNode }) {
  const ids = useContext(HeadingIdsContext)
  return (
    <h2
      id={line === undefined ? undefined : ids.get(line)}
      className="mt-12 scroll-mt-6 border-b border-border pb-2 text-xl font-semibold tracking-tight text-foreground first:mt-0"
    >
      {children}
    </h2>
  )
}

function GuideLink({ href, children }: { href?: string; children: ReactNode }) {
  const className = 'font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary'
  if (href?.startsWith(GUIDE_LINK)) {
    const [slug, hash] = href.slice(GUIDE_LINK.length).split('#')
    return (
      <Link to={`${paths.guideArticle(slug)}${hash ? `#${hash}` : ''}`} className={className}>
        {children}
      </Link>
    )
  }
  if (href?.startsWith('#')) return <a href={href} className={className}>{children}</a>
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={className}>
      {children}
    </a>
  )
}

const TEXT = 'text-sm leading-7 sm:text-base text-foreground/80'

const COMPONENTS: Components = {
  // The article header already shows the title.
  h1: () => null,
  h2: ({ node, children }) => <Heading2 line={node?.position?.start.line}>{children}</Heading2>,
  h3: ({ children }) => <h3 className="mt-8 text-base font-semibold text-foreground">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-6 text-sm font-semibold text-foreground">{children}</h4>,
  p: ({ children }) => <p className={cn('mt-4', TEXT)}>{children}</p>,
  ul: ({ children }) => <ul className={cn('mt-4 list-disc space-y-2 pl-6 marker:text-muted-foreground', TEXT)}>{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className={cn('mt-4 list-decimal space-y-2 pl-6 marker:font-semibold marker:text-primary', TEXT)}>
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1 [&>ol]:mt-2 [&>p]:mt-0 [&>ul]:mt-2">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  a: ({ href, children }) => <GuideLink href={href}>{children}</GuideLink>,
  hr: () => <hr className="mt-10 border-border" />,
  blockquote: ({ node, children }) => {
    const kind = node?.properties?.dataCallout as CalloutKind | undefined
    if (kind && kind in CALLOUTS) return <Callout kind={kind}>{children}</Callout>
    return (
      <blockquote className="mt-5 border-l-4 border-border pl-4 italic [&>p]:mt-2 [&>p]:text-muted-foreground">
        {children}
      </blockquote>
    )
  },
  pre: ({ children }) => <CodeBlock>{Children.toArray(children)}</CodeBlock>,
  code: ({ children }) => (
    <code className="rounded-md border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[0.8125em] text-foreground">
      {children}
    </code>
  ),
  table: ({ children }) => (
    <Table wrapperClassName="mt-5 h-auto flex-none rounded-lg border border-border">{children}</Table>
  ),
  thead: ({ children }) => <TableHeader className="bg-muted/60">{children}</TableHeader>,
  tbody: ({ children }) => <TableBody>{children}</TableBody>,
  tr: ({ children }) => <TableRow className="hover:bg-transparent">{children}</TableRow>,
  th: ({ children }) => <TableHead className="h-auto px-3 py-2 text-left">{children}</TableHead>,
  td: ({ children }) => (
    <TableCell className="px-3 py-2 align-top text-sm leading-6 text-foreground/80">{children}</TableCell>
  ),
}

function urlTransform(url: string): string {
  return url.startsWith(GUIDE_LINK) ? url : defaultUrlTransform(url)
}

interface GuideMarkdownProps {
  markdown: string
  /** The document's `##` headings, so each rendered heading gets its anchor. */
  headings: MarkdownHeading[]
}

/** Renders a bundled guide article: GFM tables, callouts, copyable code and links between articles. */
export function GuideMarkdown({ markdown, headings }: GuideMarkdownProps) {
  const ids = useMemo(() => new Map(headings.map((heading) => [heading.line, heading.id])), [headings])
  return (
    <HeadingIdsContext.Provider value={ids}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkCallouts]}
        components={COMPONENTS}
        urlTransform={urlTransform}
      >
        {markdown}
      </Markdown>
    </HeadingIdsContext.Provider>
  )
}
