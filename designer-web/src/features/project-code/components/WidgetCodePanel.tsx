import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectCode } from '../hooks/useProjectCode'
import { scriptFunctions } from '../utils/script-functions.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'

export function WidgetCodePanel({
  projectId,
  widget,
  onChange,
  onOpenCode,
}: {
  projectId?: string
  widget: DesignerWidget
  onChange: (patch: WidgetConfig) => void
  onOpenCode?: (id?: string) => void
}) {
  const { t } = useTranslation()
  const query = useProjectCode(projectId)
  const config = widget.config
  const script = query.data?.find((item) => item.id === config.scriptAssetId)
  const functionName = typeof config.scriptFunction === 'string' ? config.scriptFunction : ''
  return (
    <section className="space-y-3 rounded-xl border border-border p-3">
      <h3 className="font-semibold">{t('designer.properties.htmlAndScript')}</h3>
      {query.error && (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      )}
      {(['HTML', 'SCRIPT'] as const).map((kind) => {
        const field = kind === 'HTML' ? 'htmlAssetId' : 'scriptAssetId'
        const id = typeof config[field] === 'string' ? (config[field] as string) : ''
        const missing = !!id && !!query.data && !query.data.some((item) => item.id === id && item.kind === kind)
        return (
          <div className="space-y-1.5" key={kind}>
            <Select
              value={id || '__none'}
              disabled={!query.data}
              onValueChange={(value) =>
                onChange({
                  [field]: value === '__none' ? null : value,
                  ...(kind === 'SCRIPT' ? { scriptFunction: '', scriptEvent: 'onClick' } : {}),
                })
              }
            >
              <SelectTrigger
                id={`widget-${field}`}
                label={kind === 'HTML' ? t('designer.properties.htmlTemplate') : t('designer.properties.script')}
                error={missing ? t('designer.properties.codeMissingError') : undefined}
                className="h-8 text-xs"
              >
                <SelectValue placeholder={t('designer.properties.selectCodePlaceholder')} />
              </SelectTrigger>
              <SelectContent className="text-xs">
                <SelectItem value="__none">{t('designer.properties.notLinked')}</SelectItem>
                {missing && <SelectItem value={id}>{t('designer.properties.codeNotFound')}</SelectItem>}
                {query.data
                  ?.filter((item) => item.kind === kind)
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="link" disabled={!onOpenCode} onClick={() => onOpenCode?.(id || undefined)}>
              {id ? t('designer.properties.openLinkedCode') : t('designer.properties.openCodeManager')}
            </Button>
          </div>
        )
      })}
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
    </section>
  )
}
