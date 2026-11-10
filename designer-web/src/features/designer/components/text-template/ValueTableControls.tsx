import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, TextTemplateConfig } from '@/features/widgets/types'
import { buildFallbackSource, buildValueMapSource, parseValueMapSource } from '@/features/widgets/utils/text-template/text-template.value-map.utils'
import { TEXT_TEMPLATE_MISSING_TEXT } from '@/features/widgets/utils/text-template/text-template.constants'
import { useDesignerActions } from '../../stores/designer.store'
import { useTemplateTags } from './text-template-field.hooks'
import { ValueTableEditor } from './ValueTableEditor'

/** Value table in use: the table editor plus a way back to free text. */
export function ValueTableMode({ widget, projectId, template }: { widget: DesignerWidget; projectId?: string; template: TextTemplateConfig }) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const { tags } = useTemplateTags(projectId)
  const parsed = parseValueMapSource(template.source)!
  const tagId = template.variables.find((variable) => variable.alias === parsed.alias)?.tagId
  const tagName = tags.find((tag) => tag.id === tagId)?.name ?? t('designer.textTemplate.valueTable.noTag')
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ValueTableEditor widget={widget} template={template} tagName={tagName} />
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="self-start"
        onClick={() =>
          actions.updateWidgetConfig(
            widget.id!,
            { textTemplate: { ...template, source: buildFallbackSource(parsed.alias, parsed.fallback) } },
            { historyGroup: `config:${widget.id}:valueTable` },
          )
        }
      >
        {t('designer.textTemplate.valueTable.toText')}
      </Button>
    </div>
  )
}

/** Free-text template with one linked tag: offers the value table. */
export function ValueTableSwitch({ widget, template }: { widget: DesignerWidget; template: TextTemplateConfig }) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const alias = template.variables[0].alias
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      className="self-start"
      onClick={() =>
        actions.updateWidgetConfig(
          widget.id!,
          { textTemplate: { ...template, source: buildValueMapSource(alias, [], TEXT_TEMPLATE_MISSING_TEXT) } },
          { historyGroup: `config:${widget.id}:valueTable` },
        )
      }
    >
      {t('designer.textTemplate.valueTable.toTable')}
    </Button>
  )
}
