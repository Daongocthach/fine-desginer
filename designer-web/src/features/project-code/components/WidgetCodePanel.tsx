import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Trash2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { useProjectCode } from '../hooks/useProjectCode'
import { inlineHtmlNameOf, inlineHtmlOf } from '../utils/inline-html.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'

// Monaco is large, so the editor loads only when the HTML file is opened.
const CodeEditorDialog = lazy(() =>
  import('./CodeEditorDialog').then((module) => ({
    default: module.CodeEditorDialog,
  })),
)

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
  const [htmlEditorOpen, setHtmlEditorOpen] = useState(false)
  const config = widget.config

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
      className={embedded ? 'space-y-3' : 'space-y-3 rounded-xl border border-border p-3'}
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
          <Button
            id="widget-html-file"
            type="button"
            variant="outline"
            className="min-w-0 flex-1 justify-start gap-2 font-mono text-xs"
            title={t('designer.properties.editHtmlCode')}
            disabled={!projectId}
            onClick={() => setHtmlEditorOpen(true)}
          >
            <Code2 size={14} className="shrink-0 text-orange-600" aria-hidden="true" />
            <span className="truncate">{linkedHtml ? linkedHtml.name : htmlName}</span>
            {!hasHtml && (
              <Badge variant="outline" size="sm" className="ml-auto font-sans text-[10px]">
                {t('designer.properties.htmlEmpty')}
              </Badge>
            )}
          </Button>
          {inlineHtml && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('designer.properties.removeHtmlCode')}
              title={t('designer.properties.removeHtmlCode')}
              onClick={() => onChange({ htmlSource: null, htmlFileName: null })}
            >
              <Trash2 size={14} />
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {linkedHtml ? t('designer.properties.htmlLinkedLegacyHint') : t('designer.properties.htmlCodeHint')}
        </p>
      </div>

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
        <Suspense fallback={null}>
          <CodeEditorDialog
            key={widget.id}
            projectId={projectId}
            kind="HTML"
            inline={{
              name: linkedHtml ? linkedHtml.name : htmlName,
              source: inlineHtml || linkedHtml?.source || '',
            }}
            onInlineSave={({ name, source }) =>
              onChange({ htmlSource: source, htmlFileName: name, ...(config.htmlAssetId ? { htmlAssetId: null } : {}) })
            }
            onClose={() => setHtmlEditorOpen(false)}
          />
        </Suspense>
      )}
    </section>
  )
}
