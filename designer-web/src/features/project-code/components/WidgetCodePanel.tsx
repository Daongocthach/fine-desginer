import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Trash2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectCode } from '../hooks/useProjectCode'
import { inlineHtmlNameOf, inlineHtmlOf } from '../utils/inline-html.utils'
import { scriptFunctions } from '../utils/script-functions.utils'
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
  const script = query.data?.find((item) => item.id === config.scriptAssetId)
  const functionName = typeof config.scriptFunction === 'string' ? config.scriptFunction : ''
  const scriptId = typeof config.scriptAssetId === 'string' ? config.scriptAssetId : ''
  const scriptMissing =
    !!scriptId && !!query.data && !query.data.some((item) => item.id === scriptId && item.kind === 'SCRIPT')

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

      <div className="space-y-1.5">
        <Select
          value={scriptId || '__none'}
          disabled={!query.data}
          onValueChange={(value) =>
            onChange({ scriptAssetId: value === '__none' ? null : value, scriptFunction: '', scriptEvent: 'onClick' })
          }
        >
          <SelectTrigger
            id="widget-scriptAssetId"
            label={t('designer.properties.script')}
            error={scriptMissing ? t('designer.properties.codeMissingError') : undefined}
            className="h-8 text-xs"
          >
            <SelectValue placeholder={t('designer.properties.selectCodePlaceholder')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            <SelectItem value="__none">{t('designer.properties.notLinked')}</SelectItem>
            {scriptMissing && <SelectItem value={scriptId}>{t('designer.properties.codeNotFound')}</SelectItem>}
            {query.data
              ?.filter((item) => item.kind === 'SCRIPT')
              .map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="link" disabled={!onOpenCode} onClick={() => onOpenCode?.(scriptId || undefined)}>
          {scriptId ? t('designer.properties.openLinkedCode') : t('designer.properties.openCodeManager')}
        </Button>
      </div>
      {script && (
        <>
          <Input
            id="widget-script-function"
            label={t('designer.properties.executionFunction')}
            list="widget-script-functions"
            value={functionName}
            placeholder="main"
            onChange={(e) => onChange({ scriptFunction: e.target.value })}
            className="h-8 font-mono text-xs"
          />
          <datalist id="widget-script-functions">
            {scriptFunctions(script.source).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <Select
            value={typeof config.scriptEvent === 'string' ? config.scriptEvent : 'onClick'}
            onValueChange={(value) => onChange({ scriptEvent: value })}
          >
            <SelectTrigger
              id="widget-script-event"
              label={t('designer.properties.event')}
              hint={t('designer.properties.scriptHint')}
              className="h-8 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {['onLoad', 'onClick', 'onChange'].map((event) => (
                <SelectItem key={event} value={event}>
                  {event}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}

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
