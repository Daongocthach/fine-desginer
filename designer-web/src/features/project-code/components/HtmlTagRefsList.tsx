import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, RefreshCw } from 'lucide-react'
import { Alert } from '@/common/components/ui/alert'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Tag } from '@/features/tags/types'
import type { WidgetConfig } from '@/features/widgets/types'
import {
  findHtmlTag,
  htmlTagRefsOf,
  resolveHtmlTagRefs,
  sameHtmlTagRefs,
  scanHtmlTagNames,
} from '../utils/html-tag-refs.utils'

/**
 * Tags the inline HTML of a widget names (`fine.readTag`, `fine.subscribe`,
 * `fine.writeTag`, `data-tag`), with their status in the project. Offers to
 * update `config.htmlTagRefs` when it no longer matches the code or the tags.
 */
export function HtmlTagRefsList({
  html,
  config,
  tags,
  onChange,
}: {
  html: string
  config: WidgetConfig
  /** Tags of the project; undefined while loading. */
  tags?: readonly Tag[]
  onChange?: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  const scan = useMemo(() => scanHtmlTagNames(html), [html])
  const saved = htmlTagRefsOf(config)
  const resolved = useMemo(() => (tags ? resolveHtmlTagRefs(scan, tags) : undefined), [scan, tags])
  const outdated = resolved !== undefined && !sameHtmlTagRefs(resolved, saved)

  return (
    <div className="space-y-1.5" aria-label={t('designer.properties.htmlTags.title')}>
      <p className="text-xs font-medium">{t('designer.properties.htmlTags.title')}</p>
      {scan.names.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('designer.properties.htmlTags.empty')}</p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-md border border-border/60">
          {scan.names.map((name) => {
            const status = tags ? findHtmlTag(name, tags).status : 'ok'
            return (
              <li key={name} className="flex items-center gap-2 px-2 py-1.5 text-xs">
                <SimpleTooltip content={name}>
                  <span className="min-w-0 flex-1 truncate font-mono">{name}</span>
                </SimpleTooltip>
                {status !== 'ok' && (
                  <span className="flex shrink-0 items-center gap-1 text-destructive" role="status">
                    <CircleAlert size={12} aria-hidden="true" />
                    {t(`designer.properties.htmlTags.${status}`)}
                  </span>
                )}
                <Badge variant="outline" size="sm" className="shrink-0 text-3xs">
                  {scan.writes.has(name)
                    ? t('designer.properties.htmlTags.write')
                    : t('designer.properties.htmlTags.read')}
                </Badge>
              </li>
            )
          })}
        </ul>
      )}
      {scan.dynamic && <p className="text-xs text-muted-foreground">{t('designer.properties.htmlTags.dynamic')}</p>}
      {outdated && onChange && (
        <Alert
          variant="warning"
          role="status"
          className="flex items-center gap-2 rounded-md border-0 px-2 py-1.5 text-xs text-foreground"
        >
          <span className="flex-1">{t('designer.properties.htmlTags.outdated')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={() => onChange({ htmlTagRefs: resolved.length ? resolved : null })}
          >
            <RefreshCw size={12} aria-hidden="true" />
            {t('designer.properties.htmlTags.sync')}
          </Button>
        </Alert>
      )}
    </div>
  )
}
