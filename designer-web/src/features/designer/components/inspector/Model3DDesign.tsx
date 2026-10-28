import { Box, Expand, Loader2, Trash2, Upload } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { useModelUploadStore } from '@/features/widgets/stores/model-upload.store'
import type { DesignerWidget, Model3DQuality, Model3DUpAxis, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  model3DSettings,
  modelConfigPatch,
  withoutPartBindings,
  MODEL_FILE_ACCEPT,
} from '@/features/widgets/utils/model-3d.utils'
import { resolveApiAssetUrl } from '@/services/api'
import { hasShadowEffect } from '../../utils/inspector.utils'
import { modelFileProblem, uploadWidgetModel } from '../../utils/designer-model.utils'
import { InspectorSection } from '../InspectorSection'
import { DesignGroup } from './DesignGroup'
import { InspectorHint, SegmentedControl, SelectControl, ToggleControl } from './InspectorControls'
import { Model3DViewerDialog } from './Model3DViewerDialog'

interface Model3DDesignProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  layout: ReactNode
  appearance: ReactNode
  effects: ReactNode
}

/**
 * Inspector of a MODEL_3D widget: upload (CAD files are converted by the
 * server), the 3D viewer dialog and display options.
 */
export function Model3DDesign({
  widget,
  projectId,
  onChange,
  onConfigChange,
  layout,
  appearance,
  effects,
}: Model3DDesignProps) {
  const { t } = useTranslation()
  const settings = model3DSettings(widget.config)
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useModelUploadStore((state) => state.widgetUploads[widget.id])
  const setWidgetUpload = useModelUploadStore((state) => state.setWidgetUpload)
  const uploading = Boolean(upload && !upload.error)
  const [quality, setQuality] = useState<Model3DQuality>('medium')
  const [fileError, setFileError] = useState('')
  const [viewerOpen, setViewerOpen] = useState(false)
  const error = fileError || upload?.error || ''
  const url = settings.modelUrl ? resolveApiAssetUrl(settings.modelUrl) : undefined
  // Part bindings name parts of the current model; another model has other parts.
  const dropPartBindings = () => {
    const kept = withoutPartBindings(widget.bindings)
    if (kept.length !== (widget.bindings ?? []).length) onChange({ bindings: kept })
  }

  const uploadFile = (file?: File) => {
    if (inputRef.current) inputRef.current.value = ''
    if (!file || !projectId) return
    const problem = modelFileProblem(file)
    setFileError(problem ? t(problem) : '')
    if (upload?.error) setWidgetUpload(widget.id, undefined)
    if (problem) return
    void uploadWidgetModel({
      projectId,
      widgetId: widget.id,
      file,
      quality,
      t,
      // Bound to this widget's id, so the model is placed even after the inspector closed.
      onUploaded: (asset) => {
        onConfigChange(modelConfigPatch(asset))
        dropPartBindings()
      },
    })
  }

  const qualityOptions = [
    { value: 'low' as const, label: t('designer.model3d.qualityLow') },
    { value: 'medium' as const, label: t('designer.model3d.qualityMedium') },
    { value: 'high' as const, label: t('designer.model3d.qualityHigh') },
  ]
  const axisOptions = [
    { value: 'Y' as const, label: 'Y' },
    { value: 'Z' as const, label: 'Z' },
  ]

  return (
    <>
      <DesignGroup kind="content">
        <InspectorSection id="design.model3dFile" title={t('designer.model3d.sectionModel')}>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-2 py-1.5">
            <Box size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-xs text-foreground" title={settings.modelName}>
              {settings.modelUrl ? settings.modelName || settings.modelUrl : t('designer.model3d.noModel')}
            </span>
            {settings.modelUrl && <Badge variant="secondary">{settings.modelFormat.toUpperCase()}</Badge>}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={MODEL_FILE_ACCEPT}
            className="hidden"
            onChange={(event) => uploadFile(event.target.files?.[0])}
          />
          <SelectControl
            label={t('designer.model3d.quality')}
            value={quality}
            options={qualityOptions}
            onChange={setQuality}
          />
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="w-full gap-1.5"
            disabled={uploading || !projectId}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            {upload && uploading
              ? upload.progress !== undefined && upload.progress < 1
                ? t('designer.model3d.uploadingProgress', { percent: Math.round(upload.progress * 100) })
                : t(upload.cad ? 'designer.model3d.converting' : 'designer.model3d.uploading')
              : t(settings.modelUrl ? 'designer.model3d.replace' : 'designer.model3d.upload')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="w-full gap-1.5"
            onClick={() => setViewerOpen(true)}
          >
            <Expand size={13} />
            {t('designer.model3d.openViewer')}
          </Button>
          {settings.modelUrl && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="w-full gap-1.5 text-muted-foreground"
              onClick={() => {
                onConfigChange({
                  modelUrl: '',
                  modelName: undefined,
                  modelFormat: undefined,
                  camera: undefined,
                  parts: undefined,
                })
                dropPartBindings()
              }}
            >
              <Trash2 size={13} />
              {t('designer.model3d.remove')}
            </Button>
          )}
          <FormErrorAlert message={error} />
          <InspectorHint>{t('designer.model3d.formats')}</InspectorHint>
        </InspectorSection>
        <InspectorSection id="design.model3dDisplay" title={t('designer.model3d.sectionDisplay')}>
          <SegmentedControl<Model3DUpAxis>
            label={t('designer.model3d.upAxis')}
            value={settings.upAxis}
            options={axisOptions}
            onChange={(upAxis) => onConfigChange({ upAxis })}
          />
          <ToggleControl
            label={t('designer.model3d.showGrid')}
            value={settings.showGrid}
            onChange={(showGrid) => onConfigChange({ showGrid })}
          />
          <ToggleControl
            label={t('designer.model3d.wireframe')}
            value={settings.wireframe}
            onChange={(wireframe) => onConfigChange({ wireframe })}
          />
          <ToggleControl
            label={t('designer.model3d.allowOrbit')}
            value={settings.allowOrbit}
            onChange={(allowOrbit) => onConfigChange({ allowOrbit })}
          />
          <ToggleControl
            label={t('designer.model3d.autoRotate')}
            value={settings.autoRotate}
            onChange={(autoRotate) => onConfigChange({ autoRotate })}
          />
          {settings.camera && (
            <div className="flex items-center justify-between gap-2">
              <InspectorHint>{t('designer.model3d.cameraSaved')}</InspectorHint>
              <Button type="button" variant="ghost" size="xs" onClick={() => onConfigChange({ camera: undefined })}>
                {t('designer.model3d.resetCamera')}
              </Button>
            </div>
          )}
        </InspectorSection>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      {appearance}
      <DesignGroup kind="effects" configured={hasShadowEffect(widget.config)}>
        {effects}
      </DesignGroup>
      <Model3DViewerDialog
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        url={url}
        settings={settings}
        widget={widget}
        projectId={projectId}
        onConfigChange={onConfigChange}
        onBindingsChange={(bindings) => onChange({ bindings })}
      />
    </>
  )
}
