import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { configString, hasShadowEffect } from '../../../utils/inspector.utils'
import { BUTTON_STYLE_PRESETS } from '../../../constants/style-presets.constants'
import { WidgetActionsPanel } from '../../WidgetActionsPanel'
import { DesignGroup } from '../DesignGroup'
import { IconControl } from '../IconControl'
import { TypographySection } from '../FigmaDesignSections'
import { ColorControl, SegmentedControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { AdvancedSection, StandardStyleGroup } from '../StandardGroups'
import { StylePresets } from '../StylePresets'
import { Section, WriteConfirmFields } from './DesignFields'
import type { TypeDesignProps, WidgetDesignPanelProps } from './widget-design.types'

export function ButtonDesign({
  widget,
  widgets,
  onConfigChange,
  onChange,
  projectId,
  layout,
  effects,
}: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const variant = configString(config, 'variant', 'primary')
  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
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
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        presets={<StylePresets presets={BUTTON_STYLE_PRESETS} onConfigChange={onConfigChange} />}
        typography={
          <TypographySection
            capabilities="basic"
            config={widget.config}
            onConfigChange={onConfigChange}
            colorFallback="#ffffff"
            sizeFallback={14}
            align
          />
        }
        fill={{ unsetColor: variant === 'secondary' ? '#1e293b' : HMI_COLORS.accent }}
        radius={{ fallback: 6 }}
        typeStyle={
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
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config) || config.disabled === true}>
        {effects}
        <AdvancedSection>
          <ToggleControl
            label={t('designer.properties.disabled')}
            value={config.disabled === true}
            onChange={(disabled) => onConfigChange({ disabled })}
          />
        </AdvancedSection>
      </DesignGroup>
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
      <Section id="action" title={t('designer.inspector.groups.action')}>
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
        <WidgetActionsPanel
          projectId={projectId}
          widget={widget}
          widgets={widgets}
          showTitle={false}
          onChange={(actions) => onChange({ actions })}
        />
        {/* A momentary press cannot wait for a dialog, so it has no confirmation. */}
        {config.behavior !== 'momentary' && <WriteConfirmFields config={config} onConfigChange={onConfigChange} />}
      </Section>
    </>
  )
}
