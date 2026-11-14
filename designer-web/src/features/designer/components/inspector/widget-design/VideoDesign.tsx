import { useState } from 'react'
import { Clapperboard } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import {
  MAX_VIDEO_UPLOAD_SIZE,
  VIDEO_FITS,
  VIDEO_UPLOAD_ACCEPT,
  videoSettings,
  type VideoFit,
} from '@/features/widgets/utils/video.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { useImageUpload } from '../../../hooks/useImageUpload'
import { InlineTagBinding } from '../InlineTagBinding'
import { InspectorHint, SegmentedControl, TextControl, ToggleControl } from '../InspectorControls'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import type { TypeDesignProps } from './widget-design.types'

/** Inspector of VIDEO: source (upload, URL or bound), playback options and fit. */
export function VideoDesign({ widget, widgets, onChange, onConfigChange, onVideoUpload, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const bindingsChange = useBindingsChange(onChange)
  const settings = videoSettings(widget.config)
  const { inputRef, uploading, error, upload } = useImageUpload(onVideoUpload, 'designer.video.uploadFailed')
  const [tooLarge, setTooLarge] = useState(false)
  const rawSrc = typeof widget.config.src === 'string' ? widget.config.src : ''

  const pick = (file?: File) => {
    setTooLarge(Boolean(file && file.size > MAX_VIDEO_UPLOAD_SIZE))
    if (file && file.size <= MAX_VIDEO_UPLOAD_SIZE) void upload(file)
    else if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <>
      <Section flat hideTitle id="video" title={t('designer.video.section')}>
        <input
          ref={inputRef}
          type="file"
          accept={VIDEO_UPLOAD_ACCEPT}
          className="hidden"
          onChange={(event) => pick(event.target.files?.[0])}
        />
        {onVideoUpload && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="w-full gap-1.5"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? <Spinner className="size-3.25" /> : <Clapperboard size={13} />}
            {uploading ? t('designer.video.uploading') : t('designer.video.upload')}
          </Button>
        )}
        {(error || tooLarge) && (
          <p role="alert" className="text-2xs text-destructive">
            {tooLarge ? t('designer.video.tooLarge', { size: MAX_VIDEO_UPLOAD_SIZE / 1024 / 1024 }) : error}
          </p>
        )}
        <TextControl
          label={t('designer.inspector.fields.url')}
          value={rawSrc}
          placeholder="https://…/video.mp4"
          commitOnBlur
          onChange={(src) => onConfigChange({ src: src.trim() })}
        />
        {rawSrc && !settings.src && <InspectorHint>{t('designer.video.invalidSource')}</InspectorHint>}
        <InspectorHint>{t('designer.video.formatsHint')}</InspectorHint>
        <SegmentedControl<VideoFit>
          label={t('designer.properties.objectFit')}
          value={settings.objectFit}
          options={VIDEO_FITS.map((value) => ({ value, label: t(`designer.inspector.fit.${value}`) }))}
          onChange={(objectFit) => onConfigChange({ objectFit })}
        />
      </Section>

      <Section flat id="videoPlayback" title={t('designer.video.playback')}>
        <ToggleControl
          label={t('designer.video.autoplay')}
          value={settings.autoplay}
          onChange={(autoplay) => onConfigChange({ autoplay })}
        />
        <ToggleControl
          label={t('designer.video.loop')}
          value={settings.loop}
          onChange={(loop) => onConfigChange({ loop })}
        />
        <ToggleControl
          label={t('designer.video.muted')}
          value={settings.muted}
          onChange={(muted) => onConfigChange({ muted })}
        />
        {settings.autoplay && !settings.muted && <InspectorHint>{t('designer.video.autoplaySoundHint')}</InspectorHint>}
        <ToggleControl
          label={t('designer.video.controls')}
          value={settings.controls}
          onChange={(controls) => onConfigChange({ controls })}
        />
      </Section>

      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />

      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange}>
        <TextControl
          label={t('designer.video.poster')}
          value={typeof widget.config.poster === 'string' ? widget.config.poster : ''}
          placeholder="/uploads/…"
          commitOnBlur
          onChange={(poster) => onConfigChange({ poster: poster.trim() })}
        />
        <InlineTagBinding
          widget={widget}
          property="src"
          label={t('designer.video.dynamicSource')}
          projectId={projectId}
          onBindingsChange={bindingsChange}
        />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
