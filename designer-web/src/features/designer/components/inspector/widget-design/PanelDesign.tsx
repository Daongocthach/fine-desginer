import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { DesignGroup } from '../DesignGroup'
import { IconControl } from '../IconControl'
import { TextControl } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'
import { StandardEffectsGroup, StandardLayoutGroup, StandardStyleGroup } from '../StandardGroups'
import type { TypeDesignProps } from './widget-design.types'

export function PanelDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const isCard = widget.type.toUpperCase() === 'PANEL'
  const config = widget.config
  return (
    <>
      {isCard && (
        <DesignGroup kind="content">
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
        </DesignGroup>
      )}
      <StandardLayoutGroup
        widget={widget}
        widgets={widgets}
        onChange={onChange}
        onConfigChange={onConfigChange}
        autoLayout
      />
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}
