import { AdvancedGeometryFields, OptionalNumberControl, Section, WriteConfirmFields } from './DesignFields'
import { TextStyleSections } from './TextStyleSections'
import { FontFamilySelect } from '../figma-design/FontSelects'
import { GeometrySection } from './GeometrySection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { useTranslation } from 'react-i18next'
import { DEFAULT_VALUE_DECIMALS } from '@/features/widgets/utils/widget-values.utils'
import { configNumber, configString, inputValueFor, readOptions } from '../../../utils/inspector.utils'
import {
  extendedInputType,
  isDateInputType,
  nativeDateType,
  DEFAULT_MULTILINE_ROWS,
  MAX_MULTILINE_ROWS,
} from '@/features/widgets/utils/input-extended.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { InlineTagBinding } from '../InlineTagBinding'
import { ColorControl, NumberControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { OptionListEditor } from '../OptionListEditor'
import type { TypeDesignProps } from './widget-design.types'

/** INPUT (text or number entry) and SELECT share content, data and field appearance. */
export function InputDesign({ widget, onConfigChange, onChange, projectId, widgets }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const type = widget.type.toUpperCase()
  const isNumber = type === 'INPUT' && config.inputType === 'number'
  const isPassword = type === 'INPUT' && config.inputType === 'password'
  const extended = type === 'INPUT' ? extendedInputType(config) : null
  const inputTypeValue = extended ?? (isPassword ? 'password' : isNumber ? 'number' : 'text')
  const isText = type === 'INPUT' && !isNumber
  const dateType = isDateInputType(extended) ? extended : null
  const isMultiline = extended === 'multiline'
  const isSearch = extended === 'search'
  const bindingsChange = useBindingsChange(onChange)
  const options = readOptions(config.options)
  return (
    <>
      <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
        {type === 'INPUT' && (
          <SelectControl
            label={t('designer.inspector.fields.inputType')}
            value={inputTypeValue}
            options={[
              { value: 'text', label: t('designer.inspector.inputType.text') },
              { value: 'password', label: t('designer.inspector.inputType.password') },
              { value: 'number', label: t('designer.inspector.inputType.number') },
              { value: 'multiline', label: t('designer.inspector.inputType.multiline') },
              { value: 'date', label: t('designer.inspector.inputType.date') },
              { value: 'month', label: t('designer.inspector.inputType.month') },
              { value: 'time', label: t('designer.inspector.inputType.time') },
              { value: 'datetime', label: t('designer.inspector.inputType.datetime') },
              { value: 'search', label: t('designer.inspector.inputType.search') },
            ]}
            // The static value keeps its meaning when it fits the new type; limits of the old type do not.
            onChange={(inputType) =>
              onConfigChange({
                inputType,
                value: isDateInputType(inputType) ? '' : inputValueFor(inputType, config.value),
                min: undefined,
                max: undefined,
              })
            }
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
        ) : (
          <TextControl
            label={t('designer.properties.value')}
            type={dateType ? nativeDateType(dateType) : undefined}
            value={configString(config, 'value')}
            onChange={(value) => onConfigChange({ value })}
          />
        )}
        {!dateType && (
          <TextControl
            enableSymbols
            label={t('designer.properties.transPropPlaceholder')}
            value={configString(config, 'placeholder')}
            onChange={(placeholder) => onConfigChange({ placeholder })}
          />
        )}
        {isText && (
          <TextControl
            enableSymbols
            label={t('designer.properties.label')}
            value={configString(config, 'label')}
            onChange={(label) => onConfigChange({ label })}
          />
        )}
      </Section>
      {isMultiline && (
        <Section flat id="multiline" title={t('designer.inspector.groups.content')}>
          <NumberControl
            label={t('designer.inspector.fields.textRows')}
            value={configNumber(config, 'rows', DEFAULT_MULTILINE_ROWS)}
            min={1}
            max={MAX_MULTILINE_ROWS}
            onChange={(rows) => onConfigChange({ rows })}
          />
        </Section>
      )}
      {dateType && (
        <Section flat id="dateLimits" title={t('designer.inspector.groups.content')}>
          <TextControl
            label={t('designer.inspector.fields.minDate')}
            type={nativeDateType(dateType)}
            value={configString(config, 'min')}
            onChange={(min) => onConfigChange({ min: min || undefined })}
          />
          <TextControl
            label={t('designer.inspector.fields.maxDate')}
            type={nativeDateType(dateType)}
            value={configString(config, 'max')}
            onChange={(max) => onConfigChange({ max: max || undefined })}
          />
        </Section>
      )}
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
        <InlineTagBinding
          widget={widget}
          property="value"
          label={t('designer.properties.bindingTag')}
          projectId={projectId}
          showMode
          onBindingsChange={bindingsChange}
        />
        {isText && !dateType && (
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
        {isText && !isSearch ? (
          <NumberControl
            label={t('designer.inspector.fields.padding')}
            value={configNumber(config, 'padding', 12)}
            min={0}
            max={48}
            unit="px"
            onChange={(padding) => onConfigChange({ padding })}
          />
        ) : undefined}
        {type === 'SELECT' && (
          <>
            <ColorControl
              label={t('designer.inspector.fields.menuBackground')}
              value={configString(config, 'menuBackground') || undefined}
              fallback="#ffffff"
              onChange={(menuBackground) => onConfigChange({ menuBackground })}
              onClear={() => onConfigChange({ menuBackground: undefined })}
            />
            <ColorControl
              label={t('designer.inspector.fields.menuTextColor')}
              value={configString(config, 'menuTextColor') || undefined}
              fallback="#0f172a"
              onChange={(menuTextColor) => onConfigChange({ menuTextColor })}
              onClear={() => onConfigChange({ menuTextColor: undefined })}
            />
          </>
        )}
        <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
