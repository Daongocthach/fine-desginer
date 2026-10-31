import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Trash2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import { useProjectCode } from '../hooks/useProjectCode'
import { resolveHtmlTagRefs, scanHtmlTagNames } from '../utils/html-tag-refs.utils'
import { HtmlTagRefsList } from './HtmlTagRefsList'
import { preloadCodeEditor } from '../utils/code-editor-loader.utils'
import { CodeEditorDialog } from './CodeEditorDialog'
import { inlineHtmlNameOf, inlineHtmlOf } from '../utils/inline-html.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'

export function WidgetCodePanel({
  projectId,
  widget,
  onChange,
  onOpenCode,
  embedded = false,
}: {
  projectId?: string
  widget: DesignerWidget
  onChange: (patch: WidgetConfig) => void
  onOpenCode?: (id?: string) => void
  /** Drop the frame and heading when a surrounding group already provides them. */
  embedded?: boolean
}) {
  const { t } = useTranslation()
  const query = useProjectCode(projectId)
  const tagsQuery = useProjectTags(projectId)
  const [htmlEditorOpen, setHtmlEditorOpen] = useState(false)
  const config = widget.config
  useEffect(preloadCodeEditor, [])

  const inlineHtml = inlineHtmlOf(config)
  const htmlName = inlineHtmlNameOf(config)
  // Widgets created before inline HTML may still link a project HTML asset; opening the
  // editor copies it into the widget so the link can be dropped on save.
  const linkedHtml = inlineHtml
    ? undefined
    : query.data?.find((item) => item.id === config.htmlAssetId && item.kind === 'HTML')
  const hasHtml = !!inlineHtml || !!linkedHtml

  return (
    <section
      className={embedded ? 'space-y-3' : 'space-y-3 rounded-lg border border-border p-3'}
      aria-label={embedded ? t('designer.properties.htmlAndScript') : undefined}
    >
      {!embedded && <h3 className="font-semibold">{t('designer.properties.htmlAndScript')}</h3>}
      {query.error && (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="widget-html-file">{t('designer.properties.htmlCode')}</Label>
        <div className="flex items-center gap-1.5">
          <SimpleTooltip content={t('designer.properties.editHtmlCode')}>
            <Button
              id="widget-html-file"
              type="button"
              variant="outline"
              className="min-w-0 flex-1 justify-start gap-2 font-mono text-xs"
              disabled={!projectId}
              onClick={() => setHtmlEditorOpen(true)}
            >
              <Code2 size={14} className="shrink-0 text-warning" aria-hidden="true" />
              <span className="truncate">{linkedHtml ? linkedHtml.name : htmlName}</span>
              {!hasHtml && (
                <Badge variant="outline" size="sm" className="ml-auto font-sans text-3xs">
                  {t('designer.properties.htmlEmpty')}
                </Badge>
              )}
            </Button>
          </SimpleTooltip>
          {inlineHtml && (
            <SimpleTooltip content={t('designer.properties.removeHtmlCode')}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('designer.properties.removeHtmlCode')}
                onClick={() => onChange({ htmlSource: null, htmlFileName: null, htmlTagRefs: null })}
              >
                <Trash2 size={14} />
              </Button>
            </SimpleTooltip>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {linkedHtml ? t('designer.properties.htmlLinkedLegacyHint') : t('designer.properties.htmlCodeHint')}
        </p>
      </div>

      {inlineHtml && <HtmlTagRefsList html={inlineHtml} config={config} tags={tagsQuery.data} onChange={onChange} />}

      <p className="text-xs text-muted-foreground">
        {t('scripts.codePanel.scriptsMoved')}{' '}
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 text-xs"
          disabled={!onOpenCode}
          onClick={() => onOpenCode?.()}
        >
          {t('designer.properties.openCodeManager')}
        </Button>
      </p>
      {htmlEditorOpen && projectId && (
        <CodeEditorDialog
          key={widget.id}
          projectId={projectId}
          kind="HTML"
          inline={{
            name: linkedHtml ? linkedHtml.name : htmlName,
            source: inlineHtml || linkedHtml?.source || '',
          }}
          onInlineSave={({ name, source }) => {
            // Tags named in the code are resolved now; kept as they were while the tags are not loaded.
            const refs = tagsQuery.data ? resolveHtmlTagRefs(scanHtmlTagNames(source), tagsQuery.data) : undefined
            onChange({
              htmlSource: source,
              htmlFileName: name,
              ...(config.htmlAssetId ? { htmlAssetId: null } : {}),
              ...(refs ? { htmlTagRefs: refs.length ? refs : null } : {}),
            })
          }}
          onClose={() => setHtmlEditorOpen(false)}
        />
      )}
    </section>
  )
}
