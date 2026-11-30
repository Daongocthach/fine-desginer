import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Plus, RotateCcw, Unlink, Upload } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import {
  detachStylePatch,
  findWidgetStyle,
  linkStylePatch,
  resetOverridesPatch,
  styleOverrides,
  widgetStyleId,
} from '@/features/widgets/utils/widget-style.utils'
import { useWidgetStyleEditor } from '../../hooks/useWidgetStyleEditor'
import { InspectorSection } from '../InspectorSection'
import { InspectorHint, SelectControl } from './InspectorControls'

const NO_STYLE = '__none'

interface WidgetStyleSectionProps {
  /** The widget as saved (own config, not the style values under it). */
  widget: DesignerWidget
  projectId?: string
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
}

/**
 * Named style of the widget: pick one of the project's styles for this widget
 * type, make one from the widget, push the widget's overrides into its style,
 * reset them, or detach the widget (it keeps the look it shows).
 */
export function WidgetStyleSection({ widget, projectId, onConfigChange }: WidgetStyleSectionProps) {
  const { t } = useTranslation()
  const editor = useWidgetStyleEditor(projectId)
  const config = widget.config
  const style = findWidgetStyle(widget, editor.styles)
  const missing = Boolean(widgetStyleId(config)) && !style
  const overrides = style ? styleOverrides(config, style) : []
  const options = [
    { value: NO_STYLE, label: t('designer.widgetStyles.none') },
    ...editor.stylesOfType(widget.type).map((item) => ({ value: item.id, label: item.name })),
  ]

  const select = (id: string) => {
    if (id === NO_STYLE) {
      onConfigChange(detachStylePatch(config, style))
      return
    }
    const next = editor.styles.find((item) => item.id === id)
    if (next) onConfigChange(linkStylePatch(config, next))
  }

  return (
    <InspectorSection id="design.widgetStyle" title={t('designer.widgetStyles.title')}>
      <div className="space-y-2">
        <SelectControl
          label={t('designer.widgetStyles.style')}
          value={style?.id ?? NO_STYLE}
          options={options}
          onChange={select}
          disabled={!projectId || editor.saving}
        />
        {missing && <InspectorHint>{t('designer.widgetStyles.missing')}</InspectorHint>}
        {style && (
          <InspectorHint>
            {overrides.length
              ? t('designer.widgetStyles.overrides', { count: overrides.length })
              : t('designer.widgetStyles.inSync')}
          </InspectorHint>
        )}
        <div className="flex flex-wrap gap-1.5">
          {style ? (
            <>
              <SimpleTooltip content={t('designer.widgetStyles.updateHint')}>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={!overrides.length || editor.saving}
                  onClick={async () => {
                    if (await editor.updateFrom(style, config)) onConfigChange(resetOverridesPatch(config, style))
                  }}
                >
                  <Upload aria-hidden />
                  {t('designer.widgetStyles.update')}
                </Button>
              </SimpleTooltip>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={!overrides.length}
                onClick={() => onConfigChange(resetOverridesPatch(config, style))}
              >
                <RotateCcw aria-hidden />
                {t('designer.widgetStyles.reset')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onConfigChange(detachStylePatch(config, style))}
              >
                <Unlink aria-hidden />
                {t('designer.widgetStyles.detach')}
              </Button>
            </>
          ) : (
            <CreateStyleButton
              disabled={!projectId || editor.saving}
              onCreate={async (name) => {
                const created = await editor.create(name, widget.type, config)
                if (created) onConfigChange(linkStylePatch(config, created))
                return Boolean(created)
              }}
            />
          )}
        </div>
      </div>
    </InspectorSection>
  )
}

function CreateStyleButton({
  disabled,
  onCreate,
}: {
  disabled: boolean
  onCreate: (name: string) => Promise<boolean>
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const submit = async () => {
    if (!name.trim()) return
    if (await onCreate(name)) {
      setOpen(false)
      setName('')
    }
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="xs" disabled={disabled}>
          <Plus aria-hidden />
          {t('designer.widgetStyles.create')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 space-y-2 p-3">
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Input
            autoFocus
            label={t('designer.widgetStyles.nameLabel')}
            placeholder={t('designer.widgetStyles.namePlaceholder')}
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            className="h-8 text-xs"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim() || disabled}
            aria-label={t('designer.widgetStyles.save')}
          >
            <Check aria-hidden />
          </Button>
        </form>
        <InspectorHint>{t('designer.widgetStyles.createHint')}</InspectorHint>
      </PopoverContent>
    </Popover>
  )
}
