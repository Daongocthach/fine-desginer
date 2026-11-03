import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { TEXT_STYLE_PRESETS } from '../../../constants/style-presets.constants'
import { TextTemplateField } from '../../text-template/TextTemplateField'
import { DesignGroup } from '../DesignGroup'
import { TypographySection } from '../FigmaDesignSections'
import { SelectControl } from '../InspectorControls'
import { StandardEffectsGroup, StandardLayoutGroup, StandardStyleGroup } from '../StandardGroups'
import { StylePresets } from '../StylePresets'
import type { TypeDesignProps } from './widget-design.types'

export function TextDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  return (
    <>
      <DesignGroup kind="content">
        <SelectControl
          label={t('designer.properties.textSource')}
          value={configString(widget.config, 'textSource', 'static')}
          options={[
            { value: 'static', label: t('designer.properties.textSourceStatic') },
            { value: 'viewer', label: t('designer.properties.textSourceViewer') },
            { value: 'authMessage', label: t('designer.properties.textSourceAuthMessage') },
          ]}
          onChange={(textSource) => onConfigChange({ textSource: textSource === 'static' ? undefined : textSource })}
        />
        {widget.config.textSource !== 'viewer' && widget.config.textSource !== 'authMessage' && (
          <TextTemplateField widget={widget} projectId={projectId} />
        )}
      </DesignGroup>
      {/* Typography is what a text is styled with, so it comes right after Content; the frame is rarely styled. */}
      <TypographySection
        config={widget.config}
        onConfigChange={onConfigChange}
        presets={<StylePresets presets={TEXT_STYLE_PRESETS} onConfigChange={onConfigChange} />}
      />
      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardStyleGroup kind="frame" widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}
