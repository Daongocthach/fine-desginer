import { useTranslation } from 'react-i18next'
import { TextTemplateField } from '../../text-template/TextTemplateField'
import { InspectorFlatSection } from '../../InspectorSection'
import { SelectControl } from '../InspectorControls'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { GeometrySection } from './GeometrySection'
import { TextStyleSections } from './TextStyleSections'
import type { TypeDesignProps } from './widget-design.types'

export const STATIC_TEXT_SOURCE = 'static'

/** TEXT keeps its existing flat sections and property update handlers. */
export function TextDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const rawSource = config.textSource
  const isStatic = rawSource !== 'viewer' && rawSource !== 'viewerRole' && rawSource !== 'authMessage'
  const textSource = isStatic ? STATIC_TEXT_SOURCE : rawSource

  return (
    <>
      <InspectorFlatSection hideTitle title={t('designer.inspector.groups.content')}>
        <SelectControl
          label={t('designer.inspector.fields.textSource')}
          value={textSource}
          options={[
            { value: STATIC_TEXT_SOURCE, label: t('designer.inspector.textSource.static') },
            { value: 'viewer', label: t('designer.inspector.textSource.viewer') },
            { value: 'viewerRole', label: t('designer.inspector.textSource.viewerRole') },
            { value: 'authMessage', label: t('designer.inspector.textSource.authMessage') },
          ]}
          onChange={(source) => onConfigChange({ textSource: source === STATIC_TEXT_SOURCE ? undefined : source })}
        />
        {isStatic && <TextTemplateField widget={widget} projectId={projectId} />}
      </InspectorFlatSection>
      <TextStyleSections config={widget.config} onConfigChange={onConfigChange} />
      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
    </>
  )
}
