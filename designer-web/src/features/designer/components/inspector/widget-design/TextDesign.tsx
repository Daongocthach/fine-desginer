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
        {widget.config.textSource === 'authMessage' && (
          <p className="text-2xs leading-relaxed text-muted-foreground">
            {t('designer.properties.textSourceAuthMessageHint')}
          </p>
        )}
        {widget.config.textSource !== 'viewer' && widget.config.textSource !== 'authMessage' && (
          <TextTemplateField widget={widget} projectId={projectId} />
        )}
      </DesignGroup>
      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        presets={<StylePresets presets={TEXT_STYLE_PRESETS} onConfigChange={onConfigChange} />}
        typography={<TypographySection config={widget.config} onConfigChange={onConfigChange} />}
      />
      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}
