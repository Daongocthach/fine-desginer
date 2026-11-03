import { AdvancedGeometryFields, OptionalNumberControl, Section, WriteConfirmFields } from './DesignFields'
import { TextStyleSections } from './TextStyleSections'
import { FontFamilySelect } from '../figma-design/FontSelects'
import { GeometrySection } from './GeometrySection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { useTranslation } from 'react-i18next'
import { DEFAULT_VALUE_DECIMALS } from '@/features/widgets/utils/widget-values.utils'
import { AUTH_FIELDS } from '@/features/widgets/constants/runtime-auth.constants'
import { configNumber, configString, inputValueFor, readOptions } from '../../../utils/inspector.utils'
import { NO_AUTH_FIELD } from '../../../constants/widget-design.constants'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { InlineTagBinding } from '../InlineTagBinding'
import { NumberControl, SegmentedControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { OptionListEditor } from '../OptionListEditor'
import type { TypeDesignProps } from './widget-design.types'

/** INPUT (text or number entry) and SELECT share content, data and field appearance. */
export function InputDesign({ widget, onConfigChange, onChange, projectId, widgets }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const type = widget.type.toUpperCase()
  const isAuthField = type === 'INPUT' && typeof config.authField === 'string'
  const isNumber = type === 'INPUT' && config.inputType === 'number' && !isAuthField
  const isText = type === 'INPUT' && !isNumber && !isAuthField
  const bindingsChange = useBindingsChange(onChange)
  const options = readOptions(config.options)
  return (
    <>
      <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
        {type === 'INPUT' && (
          <SelectControl
            label={t('designer.inspector.fields.authField')}
            value={configString(config, 'authField', NO_AUTH_FIELD)}
            options={[
              { value: NO_AUTH_FIELD, label: t('designer.inspector.authField.none') },
              ...AUTH_FIELDS.map((field) => ({ value: field, label: t(`widgets.authFields.${field}`) })),
            ]}
            // A sign-in field is never bound to a tag: it only feeds the screen's account actions.
            onChange={(authField) => onConfigChange({ authField: authField === NO_AUTH_FIELD ? undefined : authField })}
          />
        )}
        {type === 'INPUT' && !isAuthField && (
          <SegmentedControl
            label={t('designer.inspector.fields.inputType')}
            value={isNumber ? 'number' : 'text'}
            options={[
              { value: 'text', label: t('designer.inspector.inputType.text') },
              { value: 'number', label: t('designer.inspector.inputType.number') },
            ]}
            // The static value keeps its meaning when it fits the new type.
            onChange={(inputType) => onConfigChange({ inputType, value: inputValueFor(inputType, config.value) })}
          />
        )}
        {isNumber ? (
          <NumberControl
            label={t('designer.properties.value')}
            value={configNumber(config, 'value', 0)}
            onChange={(value) => onConfigChange({ value })}
          />
        ) : type === 'SELECT' ? (
          <SelectControl
            label={t('designer.properties.value')}
            value={configString(config, 'value', options[0]?.value ?? '')}
            options={options.filter((option) => option.value !== '')}
            onChange={(value) => onConfigChange({ value })}
          />
        ) : isAuthField ? null : (
          <TextControl
            label={t('designer.properties.value')}
            value={configString(config, 'value')}
            onChange={(value) => onConfigChange({ value })}
          />
        )}
        <TextControl
          enableSymbols
          label={t('designer.properties.transPropPlaceholder')}
          value={configString(config, 'placeholder')}
          onChange={(placeholder) => onConfigChange({ placeholder })}
        />
        {(isText || isAuthField) && (
          <TextControl
            enableSymbols
            label={t('designer.properties.label')}
            value={configString(config, 'label')}
            onChange={(label) => onConfigChange({ label })}
          />
        )}
      </Section>
      {isNumber && (
        <Section flat id="number" title={t('designer.inspector.groups.number')}>
          <NumberControl
            label={t('designer.inspector.fields.decimals')}
            value={configNumber(config, 'decimals', DEFAULT_VALUE_DECIMALS)}
            min={0}
            max={6}
            onChange={(decimals) => onConfigChange({ decimals })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.unit')}
            value={configString(config, 'unit')}
            onChange={(unit) => onConfigChange({ unit })}
          />
          {/* Empty = no limit; the server rejects writes outside these limits. */}
          <OptionalNumberControl
            label={t('designer.properties.min')}
            value={config.min}
            onChange={(min) => onConfigChange({ min })}
          />
          <OptionalNumberControl
            label={t('designer.properties.max')}
            value={config.max}
            onChange={(max) => onConfigChange({ max })}
          />
          <NumberControl
            label={t('designer.inspector.fields.step')}
            value={configNumber(config, 'step', 1)}
            min={0}
            step={0.1}
            onChange={(step) => onConfigChange({ step: step > 0 ? step : undefined })}
          />
          <SelectControl
            label={t('designer.inspector.fields.keypad')}
            value={config.keypad === 'always' || config.keypad === 'never' ? config.keypad : 'auto'}
            options={[
              { value: 'auto', label: t('designer.inspector.fields.keypadAuto') },
              { value: 'always', label: t('designer.inspector.fields.keypadAlways') },
              { value: 'never', label: t('designer.inspector.fields.keypadNever') },
            ]}
            onChange={(keypad) => onConfigChange({ keypad: keypad === 'auto' ? undefined : keypad })}
          />
        </Section>
      )}
      {type === 'SELECT' && (
        <Section flat id="options" title={t('designer.inspector.groups.options')}>
          <OptionListEditor options={options} onChange={(next) => onConfigChange({ options: next })} />
        </Section>
      )}
      <Section flat id="data" title={t('designer.inspector.groups.designData')}>
        {/* Sign-in fields are not bound to tags and write nothing. */}
        {!isAuthField && (
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.bindingTag')}
            projectId={projectId}
            showMode
            onBindingsChange={bindingsChange}
          />
        )}
        {(isText || isAuthField) && (
          <NumberControl
            label={t('designer.inspector.fields.maxLength')}
            value={configNumber(config, 'maxLength', 0)}
            min={0}
            max={4000}
            onChange={(maxLength) => onConfigChange({ maxLength: maxLength || undefined })}
          />
        )}
      </Section>

      <TextStyleSections
        config={config}
        onConfigChange={onConfigChange}
        colorKey="textColor"
        colorFallback="#0f172a"
        sizeFallback={14}
        paragraph={false}
        overflow={false}
        decoration={false}
      />
      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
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
        {isText ? (
          <NumberControl
            label={t('designer.inspector.fields.padding')}
            value={configNumber(config, 'padding', 12)}
            min={0}
            max={48}
            unit="px"
            onChange={(padding) => onConfigChange({ padding })}
          />
        ) : undefined}
        {!isAuthField && <WriteConfirmFields config={config} onConfigChange={onConfigChange} />}
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
