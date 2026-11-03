import { useTranslation } from 'react-i18next'
import { TextTemplateField } from '../../text-template/TextTemplateField'
import { InspectorFlatSection } from '../../InspectorSection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { GeometrySection } from './GeometrySection'
import { TextStyleSections } from './TextStyleSections'
import type { TypeDesignProps } from './widget-design.types'

/** TEXT keeps its existing flat sections and property update handlers. */
export function TextDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  return (
    <>
      <InspectorFlatSection hideTitle title={t('designer.inspector.groups.content')}>
        <TextTemplateField widget={widget} projectId={projectId} />
      </InspectorFlatSection>
      <TextStyleSections config={widget.config} onConfigChange={onConfigChange} />
      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
    </>
  )
}
