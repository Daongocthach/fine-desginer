import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { resolveTextStyle } from '@/features/widgets/utils/text-style.utils'
import { usePositionSection } from '../../../hooks/usePositionSection'
import { useRatioLockedSize } from '../../../hooks/useRatioLockedSize'
import { FigmaNumberField } from '../../FigmaField'
import { TextTemplateField } from '../../text-template/TextTemplateField'
import { InspectorSection } from '../../InspectorSection'
import { TextInspectorSection } from './TextInspectorSection'
import './text-inspector.css'
import { AppearanceFields, FillField, ShadowField, StrokeFields } from '../FigmaDesignSections'
import { ColorControl, FontSizeControl } from '../InspectorControls'
import { InspectorStackedLabels } from '../inspector-label-layout'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { FontWeightSelect } from '../figma-design/FontSelects'
import { textDecorationValue } from '../figma-design/figma-design.utils'
import { TextDecorationToggles } from '../figma-design/TextDecorationToggles'
import { TextAlignRow, TextOverflowSelect, TextSpacingPair } from '../figma-design/TextFields'
import type { TypeDesignProps } from './widget-design.types'

/** Text inspector sections share the existing property update handlers. */
export function TextDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const style = resolveTextStyle(config)
  return (
    <InspectorStackedLabels.Provider value>
      <div className="text-property-inspector">
        <TextInspectorSection content title={t('designer.inspector.groups.content')}>
          <TextTemplateField widget={widget} projectId={projectId} />
        </TextInspectorSection>
        <TextInspectorSection title={t('designer.properties.typography')}>
          <div className={INSPECTOR_PAIR_CLASS}>
            <FontSizeControl
              label={t('designer.properties.fontSize')}
              value={style.fontSize}
              min={1}
              max={400}
              onChange={(fontSize) => onConfigChange({ fontSize })}
            />
            <FontWeightSelect value={style.fontWeight} onChange={(fontWeight) => onConfigChange({ fontWeight })} />
          </div>
          <ColorControl
            alpha
            label={t('designer.properties.textColor')}
            value={style.color}
            fallback="#0F172A"
            onChange={(color) => onConfigChange({ color })}
            onClear={() => onConfigChange({ color: undefined })}
          />
          <TextDecorationToggles
            bold={style.fontWeight >= 700}
            onBoldChange={(bold) => onConfigChange({ fontWeight: bold ? 700 : 400 })}
            italic={style.italic}
            onItalicChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
            underline={style.underline}
            onUnderlineChange={(underline) =>
              onConfigChange({ textDecoration: textDecorationValue(underline, style.strikethrough), underline })
            }
            strikethrough={style.strikethrough}
            onStrikethroughChange={(strikethrough) =>
              onConfigChange({ textDecoration: textDecorationValue(style.underline, strikethrough), strikethrough })
            }
          />
        </TextInspectorSection>
        <TextInspectorSection title={t('designer.inspector.groups.textParagraph')}>
          <TextAlignRow style={style} onConfigChange={onConfigChange} separateLabels />
          <TextSpacingPair style={style} onConfigChange={onConfigChange} />
          <TextOverflowSelect style={style} onConfigChange={onConfigChange} />
        </TextInspectorSection>
        <TextInspectorSection title={t('designer.inspector.groups.textGeometry')}>
          <TextGeometryFields widget={widget} widgets={widgets} onChange={onChange} />
        </TextInspectorSection>
        <InspectorSection id="design.advancedGroup" title={t('designer.inspector.groups.advanced')} defaultOpen={false}>
          <ShadowField widget={widget} onConfigChange={onConfigChange} />
          <AppearanceFields widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
          <FillField widget={widget} onConfigChange={onConfigChange} />
          <StrokeFields widget={widget} onConfigChange={onConfigChange} />
        </InspectorSection>
      </div>
    </InspectorStackedLabels.Provider>
  )
}

/** W/H then X/Y, each pair under one label. X/Y are read-only while locked or placed by auto layout. */
function TextGeometryFields({
  widget,
  widgets,
  onChange,
}: {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
}) {
  const { t } = useTranslation()
  const { fixed } = usePositionSection(widget, widgets, onChange)
  const { setWidth, setHeight } = useRatioLockedSize(widget, onChange)
  return (
    <>
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.dimensions')}</span>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="W"
            ariaLabel={t('designer.properties.width')}
            value={widget.width}
            min={1}
            unit="px"
            onChange={setWidth}
          />
          <FigmaNumberField
            prefix="H"
            ariaLabel={t('designer.properties.height')}
            value={widget.height}
            min={1}
            unit="px"
            onChange={setHeight}
          />
        </div>
      </div>
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.groups.position')}</span>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="X"
            ariaLabel={t('designer.properties.positionX')}
            value={widget.x}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(x) => onChange({ x })}
          />
          <FigmaNumberField
            prefix="Y"
            ariaLabel={t('designer.properties.positionY')}
            value={widget.y}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(y) => onChange({ y })}
          />
        </div>
      </div>
    </>
  )
}
