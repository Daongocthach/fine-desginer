import { AdvancedGeometryFields, Section, WriteConfirmFields } from './DesignFields'
import { TextStyleSections } from './TextStyleSections'
import { FontFamilySelect } from '../figma-design/FontSelects'
import { GeometrySection } from './GeometrySection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { BUTTON_STYLE_PRESETS } from '../../../constants/style-presets.constants'
import { WidgetActionsPanel } from '../../WidgetActionsPanel'
import { IconControl } from '../IconControl'
import { ColorControl, SegmentedControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { StylePresets } from '../StylePresets'
import type { TypeDesignProps, WidgetDesignPanelProps } from './widget-design.types'

export function ButtonDesign({ widget, widgets, onConfigChange, onChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const variant = configString(config, 'variant', 'primary')
  return (
    <>
      <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
        <TextControl
          enableSymbols
          label={t('designer.properties.text')}
          value={configString(config, 'text')}
          onChange={(text) => onConfigChange({ text })}
        />
        <IconControl
          label={t('designer.properties.icon')}
          value={configString(config, 'icon')}
          onChange={(icon) => onConfigChange({ icon })}
        />
        {configString(config, 'icon') && (
          <SegmentedControl
            label={t('designer.inspector.fields.iconPosition')}
            value={configString(config, 'iconPosition', 'left')}
            options={[
              { value: 'left', label: t('designer.inspector.positions.left') },
              { value: 'right', label: t('designer.inspector.positions.right') },
            ]}
            onChange={(iconPosition) => onConfigChange({ iconPosition })}
          />
        )}
      </Section>
      <ButtonActionSection
        widget={widget}
        widgets={widgets}
        projectId={projectId}
        onChange={onChange}
        onConfigChange={onConfigChange}
      />

      <TextStyleSections
        config={config}
        onConfigChange={onConfigChange}
        colorKey="textColor"
        colorFallback="#ffffff"
        sizeFallback={14}
        paragraph={false}
        overflow={false}
        decoration={false}
      />
      <Section flat id="paragraph" title={t('designer.inspector.groups.textParagraph')}>
        <SegmentedControl
          label={t('designer.properties.textAlign')}
          value={configString(config, 'align', 'center')}
          options={[
            { value: 'left', label: t('designer.properties.alignLeft') },
            { value: 'center', label: t('designer.properties.alignCenter') },
            { value: 'right', label: t('designer.properties.alignRight') },
          ]}
          onChange={(align) => onConfigChange({ align })}
        />
      </Section>
      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: variant === 'secondary' ? '#1e293b' : HMI_COLORS.accent }}
        radius={{ fallback: 6 }}
      >
        <ToggleControl
          label={t('designer.inspector.fields.italic')}
          value={config.fontStyle === 'italic'}
          onChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
        />
        <FontFamilySelect
          value={configString(config, 'fontFamily')}
          onChange={(fontFamily) => onConfigChange({ fontFamily: fontFamily || undefined })}
        />
        <StylePresets presets={BUTTON_STYLE_PRESETS} onConfigChange={onConfigChange} />
        <>
          <SelectControl
            label={t('designer.properties.variant')}
            value={variant}
            options={[
              { value: 'primary', label: t('designer.properties.variantPrimary') },
              { value: 'secondary', label: t('designer.properties.variantSecondary') },
            ]}
            onChange={(next) => onConfigChange({ variant: next })}
          />
          <ColorControl
            label={t('designer.inspector.fields.hoverFill')}
            value={configString(config, 'hoverBackground', '#1d4ed8')}
            onChange={(hoverBackground) => onConfigChange({ hoverBackground })}
          />
          <ColorControl
            label={t('designer.inspector.fields.pressedFill')}
            value={configString(config, 'pressedBackground', '#1e40af')}
            onChange={(pressedBackground) => onConfigChange({ pressedBackground })}
          />
          <ColorControl
            label={t('designer.inspector.fields.disabledFill')}
            value={configString(config, 'disabledBackground', HMI_COLORS.neutral)}
            onChange={(disabledBackground) => onConfigChange({ disabledBackground })}
          />
        </>
        <ToggleControl
          label={t('designer.properties.disabled')}
          value={config.disabled === true}
          onChange={(disabled) => onConfigChange({ disabled })}
        />
        {config.behavior !== 'momentary' && <WriteConfirmFields config={config} onConfigChange={onConfigChange} />}
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}

/** Click behaviour and actions of a button (part of its Content group). */
function ButtonActionSection({
  widget,
  widgets,
  projectId,
  onChange,
  onConfigChange,
}: Pick<WidgetDesignPanelProps, 'widget' | 'widgets' | 'projectId' | 'onChange' | 'onConfigChange'>) {
  const { t } = useTranslation()
  const config = widget.config
  return (
    <>
      <Section flat id="action" title={t('designer.inspector.groups.action')}>
        <SelectControl
          label={t('designer.inspector.fields.behavior')}
          value={configString(config, 'behavior', 'click')}
          options={[
            { value: 'click', label: t('designer.inspector.fields.behaviorClick') },
            { value: 'momentary', label: t('designer.inspector.fields.behaviorMomentary') },
          ]}
          onChange={(behavior) => onConfigChange({ behavior })}
        />
        {config.behavior === 'momentary' && (
          <>
            <TextControl
              label={t('designer.inspector.fields.pressValue')}
              value={config.pressValue !== undefined ? String(config.pressValue) : 'true'}
              onChange={(val) => {
                const trimmed = val.trim()
                const num = Number(trimmed)
                const parsed =
                  trimmed === 'true' ? true : trimmed === 'false' ? false : Number.isFinite(num) ? num : trimmed
                onConfigChange({ pressValue: parsed })
              }}
            />
            <TextControl
              label={t('designer.inspector.fields.releaseValue')}
              value={config.releaseValue !== undefined ? String(config.releaseValue) : 'false'}
              onChange={(val) => {
                const trimmed = val.trim()
                const num = Number(trimmed)
                const parsed =
                  trimmed === 'true' ? true : trimmed === 'false' ? false : Number.isFinite(num) ? num : trimmed
                onConfigChange({ releaseValue: parsed })
              }}
            />
          </>
        )}
        <ButtonHighlightFields config={config} onConfigChange={onConfigChange} />
        <WidgetActionsPanel
          projectId={projectId}
          widget={widget}
          widgets={widgets}
          showTitle={false}
          onChange={(actions) => onChange({ actions })}
        />
      </Section>
    </>
  )
}

/** Optional active highlight (follows the click action's target screen) and badge of a button. */
function ButtonHighlightFields({
  config,
  onConfigChange,
}: Pick<WidgetDesignPanelProps, 'onConfigChange'> & { config: WidgetDesignPanelProps['widget']['config'] }) {
  const { t } = useTranslation()
  const highlight = config.highlightActive === true
  return (
    <>
      <ToggleControl
        label={t('designer.inspector.fields.highlightActive')}
        value={highlight}
        onChange={(highlightActive) => onConfigChange({ highlightActive })}
      />
      {highlight && (
        <>
          <ColorControl
            label={t('designer.inspector.fields.activeFill')}
            value={configString(config, 'activeBackground', HMI_COLORS.accent)}
            onChange={(activeBackground) => onConfigChange({ activeBackground })}
          />
          <ColorControl
            label={t('designer.inspector.fields.activeTextColor')}
            value={configString(config, 'activeTextColor', '#ffffff')}
            onChange={(activeTextColor) => onConfigChange({ activeTextColor })}
          />
        </>
      )}
      <TextControl
        label={t('designer.inspector.fields.badgeValue')}
        value={config.badge === undefined ? '' : String(config.badge)}
        onChange={(badge) => onConfigChange({ badge: badge === '' ? undefined : badge })}
      />
      <ToggleControl
        label={t('designer.inspector.fields.hideZeroBadge')}
        value={config.hideZeroBadge !== false}
        onChange={(hideZeroBadge) => onConfigChange({ hideZeroBadge })}
      />
    </>
  )
}
