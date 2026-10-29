import { ImagePlus, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { resolveApiAssetUrl } from '@/services/api'
import { cn } from '@/utils/cn'
import { configString, hasShadowEffect, readImageStates } from '../../../utils/inspector.utils'
import { PRESET_IMAGES } from '../../../constants/preset-images.constants'
import { useImageUpload } from '../../../hooks/useImageUpload'
import { DesignGroup } from '../DesignGroup'
import { ImageStateListEditor } from '../ImageStateListEditor'
import { InlineTagBinding } from '../InlineTagBinding'
import { SegmentedControl, SelectControl, TextControl } from '../InspectorControls'
import { AdvancedSection, StandardStyleGroup } from '../StandardGroups'
import { Section } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

export function ImageDesign({
  widget,
  onConfigChange,
  onChange,
  onImageUpload,
  projectId,
  layout,
  effects,
}: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const { inputRef, uploading, error, upload } = useImageUpload(onImageUpload)
  const src = configString(config, 'src')
  const dynamicSource = (widget.bindings ?? []).some((binding) => binding.property === 'src' && binding.tagId)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="image" title={t('designer.inspector.groups.image')}>
          {src && (
            <img
              src={resolveApiAssetUrl(src)}
              alt={t('designer.properties.imagePreviewAlt')}
              className="h-24 w-full rounded-lg border border-border/60 bg-muted/40 object-contain"
            />
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          {onImageUpload && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="w-full gap-1.5"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              {uploading ? t('designer.properties.uploadingImage') : t('designer.properties.uploadImageFromDevice')}
            </Button>
          )}
          <div className="space-y-1.5">
            <label className="text-2xs font-medium text-primary/80">{t('designer.properties.presetImages')}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESET_IMAGES.map((preset) => {
                const selected = src === preset.url
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    variant="outline"
                    title={preset.name}
                    aria-pressed={selected}
                    onClick={() => onConfigChange({ src: preset.url })}
                    className={cn(
                      'h-auto justify-start gap-2 p-1.5 text-left text-xs font-normal shadow-none active:scale-100',
                      selected &&
                        'border-primary bg-primary/10 font-medium text-primary hover:bg-primary/15 hover:text-primary',
                    )}
                  >
                    <img
                      src={resolveApiAssetUrl(preset.url)}
                      alt={preset.name}
                      className="h-6 w-6 shrink-0 rounded-md object-contain bg-muted/40 p-0.5"
                    />
                    <span className="truncate text-2xs">{preset.name}</span>
                  </Button>
                )
              })}
            </div>
          </div>
          {error && (
            <p role="alert" className="text-2xs text-destructive">
              {error}
            </p>
          )}
          <TextControl
            label={t('designer.inspector.fields.url')}
            value={src}
            placeholder="https://…"
            commitOnBlur
            onChange={(value) => onConfigChange({ src: value })}
          />
          <SegmentedControl
            label={t('designer.properties.objectFit')}
            value={configString(config, 'objectFit', 'contain')}
            options={[
              { value: 'fill', label: t('designer.inspector.fit.fill') },
              { value: 'contain', label: t('designer.inspector.fit.contain') },
              { value: 'cover', label: t('designer.inspector.fit.cover') },
              { value: 'none', label: t('designer.inspector.fit.none') },
            ]}
            onChange={(objectFit) => onConfigChange({ objectFit })}
          />
          <SelectControl
            label={t('designer.inspector.fields.position')}
            value={configString(config, 'objectPosition', 'center')}
            options={(['center', 'top', 'bottom', 'left', 'right'] as const).map((value) => ({
              value,
              label: t(`designer.inspector.positions.${value}`),
            }))}
            onChange={(objectPosition) => onConfigChange({ objectPosition })}
          />
        </Section>
        {/* A state whose value equals the bound (or static) value replaces the image and alt text. */}
        <Section id="states" title={t('designer.inspector.groups.imageStates')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.bindingTag')}
            projectId={projectId}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          <TextControl
            label={t('designer.properties.value')}
            value={config.value === undefined || config.value === null ? '' : String(config.value)}
            onChange={(value) => onConfigChange({ value })}
          />
          <ImageStateListEditor
            states={readImageStates(config.states)}
            onChange={(states) =>
              onConfigChange({ states: states.map(({ alt, ...state }) => (alt ? { ...state, alt } : state)) })
            }
          />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} fill={false} />
      <DesignGroup kind="effects" configured={hasShadowEffect(config) || dynamicSource}>
        {effects}
        <AdvancedSection>
          <InlineTagBinding
            widget={widget}
            property="src"
            label={t('designer.inspector.fields.dynamicImage')}
            projectId={projectId}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
        </AdvancedSection>
      </DesignGroup>
    </>
  )
}
