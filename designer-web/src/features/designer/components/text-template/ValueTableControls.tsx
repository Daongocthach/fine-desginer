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
  const { tags, loading } = useTemplateTags(projectId)
  const parsed = parseValueMapSource(template.source)!
  const tagId = template.variables.find((variable) => variable.alias === parsed.alias)?.tagId
  const tagMissing = !loading && !tags.some((tag) => tag.id === tagId)
  return (
    <ValueTableEditor
      widget={widget}
      template={template}
      tagMissing={tagMissing}
      action={
        <Button
          type="button"
          variant="link"
          size="xs"
          className="h-6 px-0 text-2xs"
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
      }
    />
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
      variant="link"
      size="xs"
      className="mr-1 h-6 px-0 text-2xs"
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
