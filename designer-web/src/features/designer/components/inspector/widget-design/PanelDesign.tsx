import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { AutoLayoutSection } from '../FigmaDesignSections'
import { IconControl } from '../IconControl'
import { TextControl } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import type { TypeDesignProps } from './widget-design.types'

export function PanelDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const isCard = widget.type.toUpperCase() === 'PANEL'
  const config = widget.config
  return (
    <>
      {isCard && (
        <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.title')}
            value={configString(config, 'title')}
            onChange={(title) => onConfigChange({ title })}
          />
          <IconControl
            label={t('designer.properties.titleIcon')}
            value={configString(config, 'titleIcon')}
            onChange={(titleIcon) => onConfigChange({ titleIcon })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.description')}
            value={configString(config, 'description')}
            onChange={(description) => onConfigChange({ description })}
          />
        </Section>
      )}
      <GeometrySection
        widget={widget}
        widgets={widgets}
        onChange={onChange}
        extra={
          <AutoLayoutSection widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
        }
      />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange}>
        {isCard && (
          <>
            <TextControl
              enableSymbols
              label={t('designer.properties.headerExtra')}
              value={configString(config, 'headerExtra')}
              onChange={(headerExtra) => onConfigChange({ headerExtra })}
            />
            <TextControl
              enableSymbols
              label={t('designer.properties.viewAllLabel')}
              value={
                typeof config.viewAll === 'object' && config.viewAll !== null
                  ? (config.viewAll as { label?: string }).label || ''
                  : ''
              }
              onChange={(label) => onConfigChange({ viewAll: label ? { label } : undefined })}
            />
            <ScreenTargetSelect
              label={t('designer.properties.viewAllTarget')}
              value={configString(config, 'viewAllScreenId')}
              onChange={(viewAllScreenId) => onConfigChange({ viewAllScreenId })}
              projectId={projectId}
            />
          </>
        )}
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
