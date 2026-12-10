import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Plus, Trash2 } from 'lucide-react'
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
      className={embedded ? 'space-y-2' : 'space-y-2 rounded-lg border border-border p-3'}
      aria-label={embedded ? t('designer.properties.htmlAndScript') : undefined}
    >
      {!embedded && <h3 className="font-semibold">{t('designer.properties.htmlAndScript')}</h3>}
      {query.error && (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      )}

      <div className="flex items-center gap-1.5">
        <Label htmlFor="widget-html-file" className="w-20 shrink-0 px-0.5 text-xs font-normal text-muted-foreground">
          {t('designer.properties.htmlCode')}
        </Label>
        <SimpleTooltip content={t('designer.properties.editHtmlCode')}>
          <Button
            id="widget-html-file"
            type="button"
            variant="ghost"
            size="xs"
            className={
              hasHtml
                ? 'h-7 min-w-0 flex-1 justify-start gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2 font-mono text-xs font-normal hover:border-primary/60 active:scale-100'
                : 'h-7 min-w-0 flex-1 justify-start gap-1 rounded-md border border-dashed border-border/70 px-2 text-xs font-normal text-muted-foreground hover:border-primary/60 hover:bg-primary/5 hover:text-primary active:scale-100'
            }
            disabled={!projectId}
            onClick={() => setHtmlEditorOpen(true)}
          >
            {hasHtml ? (
              <>
                <Code2 size={13} className="shrink-0 text-warning" aria-hidden="true" />
                <span className="truncate">{linkedHtml ? linkedHtml.name : htmlName}</span>
              </>
            ) : (
              <>
                <Plus size={12} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{t('designer.properties.writeHtmlCode')}</span>
              </>
            )}
          </Button>
        </SimpleTooltip>
        {inlineHtml && (
          <SimpleTooltip content={t('designer.properties.removeHtmlCode')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('designer.properties.removeHtmlCode')}
              className="shrink-0 text-muted-foreground hover:text-destructive"
              onClick={() => onChange({ htmlSource: null, htmlFileName: null, htmlTagRefs: null })}
            >
              <Trash2 size={13} />
            </Button>
          </SimpleTooltip>
        )}
      </div>

      {inlineHtml && <HtmlTagRefsList html={inlineHtml} config={config} tags={tagsQuery.data} onChange={onChange} />}

      <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="min-w-0 truncate">{t('scripts.codePanel.scriptsMoved')}</span>
        <Button
          type="button"
          variant="link"
          size="xs"
          className="h-auto shrink-0 p-0 text-2xs"
          disabled={!onOpenCode}
          onClick={() => onOpenCode?.()}
        >
          {t('designer.properties.openCodeManager')}
        </Button>
      </div>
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
