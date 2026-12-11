import { Box, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { Badge } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useModelUploadStore } from '@/features/widgets/stores/model-upload.store'
import type { DesignerWidget, Model3DQuality, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  model3DSettings,
  modelConfigPatch,
  withoutPartBindings,
  MODEL_FILE_ACCEPT,
} from '@/features/widgets/utils/model-3d.utils'
import { useModelPreviewFile } from '../../hooks/useModelPreviewFile'
import { canPreviewModelFile, modelFileProblem, uploadWidgetModel } from '../../utils/designer-model.utils'
import { InspectorHint, SelectControl, ToggleControl } from './InspectorControls'
import { Model3DPlacementControls } from './Model3DPlacementControls'
import { OpenModel3DEditorButton } from './OpenModel3DEditorButton'
import { Model3DPreviewDialog } from './Model3DPreviewDialog'
import { AdvancedStyleSection } from './widget-design/AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './widget-design/DesignFields'
import { GeometrySection } from './widget-design/GeometrySection'
import { InspectorButton } from './InspectorButtons'

export interface Model3DDesignProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  widgets: DesignerWidget[]
}

/**
 * Design tab of a MODEL_3D widget: upload (GLB/STL/OBJ previewed first, CAD
 * files converted by the server), model orientation, ground and display options. Parts, joints,
 * scene objects and their tags are edited in the full-screen 3D editor (`Model3DFullEditor`).
 */
export function Model3DDesign({ widget, projectId, onChange, onConfigChange, widgets }: Model3DDesignProps) {
  const { t } = useTranslation()
  const settings = model3DSettings(widget.config)
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useModelUploadStore((state) => state.widgetUploads[widget.id])
  const setWidgetUpload = useModelUploadStore((state) => state.setWidgetUpload)
  const uploading = Boolean(upload && !upload.error)
  const [quality, setQuality] = useState<Model3DQuality>('medium')
  const [fileError, setFileError] = useState('')
  const modelPreview = useModelPreviewFile()
  const error = fileError || upload?.error || ''

  // Part bindings name parts of the current model; another model has other parts.
  const dropPartBindings = () => {
    const kept = withoutPartBindings(widget.bindings)
    if (kept.length !== (widget.bindings ?? []).length) onChange({ bindings: kept })
  }

  const pickFile = (file?: File) => {
    if (inputRef.current) inputRef.current.value = ''
    if (!file || !projectId) return
    const problem = modelFileProblem(file)
    setFileError(problem ? t(problem) : '')
    if (upload?.error) setWidgetUpload(widget.id, undefined)
    if (problem) return
    if (canPreviewModelFile(file)) modelPreview.open(file)
    else uploadFile(file)
  }

  const uploadFile = (file: File) => {
    if (!projectId) return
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

  return (
    <>
      <Section flat id="model3dFile" title={t('designer.model3d.sectionModel')}>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-2 py-1.5">
          <Box size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <SimpleTooltip content={settings.modelName}>
            <span className="min-w-0 flex-1 truncate text-xs text-foreground">
              {settings.modelUrl ? settings.modelName || settings.modelUrl : t('designer.model3d.noModel')}
            </span>
          </SimpleTooltip>
          {settings.modelUrl && <Badge variant="offline">{settings.modelFormat.toUpperCase()}</Badge>}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={MODEL_FILE_ACCEPT}
          className="hidden"
          onChange={(event) => pickFile(event.target.files?.[0])}
        />
        <SelectControl
          label={t('designer.model3d.quality')}
          value={quality}
          options={qualityOptions}
          onChange={setQuality}
        />
        <InspectorButton
          type="button"
          className="w-full"
          disabled={uploading || !projectId}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? <Spinner className="size-3.25" /> : <Upload size={13} />}
          {upload && uploading
            ? upload.progress !== undefined && upload.progress < 1
              ? t('designer.model3d.uploadingProgress', { percent: Math.round(upload.progress * 100) })
              : t(upload.cad ? 'designer.model3d.converting' : 'designer.model3d.uploading')
            : t(settings.modelUrl ? 'designer.model3d.replace' : 'designer.model3d.upload')}
        </InspectorButton>
        {uploading && upload?.cancel && (
          <InspectorButton type="button" className="w-full" onClick={upload.cancel}>
            {t('common.cancel')}
          </InspectorButton>
        )}
        {settings.modelUrl && (
          <InspectorButton
            type="button"
            className="w-full text-muted-foreground"
            onClick={() => {
              onConfigChange({
                modelUrl: '',
                modelName: undefined,
                modelFormat: undefined,
                camera: undefined,
                parts: undefined,
                partNames: undefined,
              })
              dropPartBindings()
            }}
          >
            <Trash2 size={13} />
            {t('designer.model3d.remove')}
          </InspectorButton>
        )}
        <FormErrorAlert message={error} />
        <OpenModel3DEditorButton widgetId={widget.id} />
      </Section>

      <Section flat id="model3dDisplay" title={t('designer.model3d.sectionDisplay')}>
        <Model3DPlacementControls settings={settings} onConfigChange={onConfigChange} />
        <ToggleControl
          label={t('designer.model3d.showGrid')}
          value={settings.showGrid}
          onChange={(showGrid) => onConfigChange({ showGrid })}
        />
        <ToggleControl
          label={t('designer.model3d.allowOrbit')}
          value={settings.allowOrbit}
          onChange={(allowOrbit) => onConfigChange({ allowOrbit })}
        />
        <ToggleControl
          label={t('designer.model3d.runtimeHighQuality')}
          value={settings.runtimeHighQuality}
          onChange={(runtimeHighQuality) => onConfigChange({ runtimeHighQuality })}
        />
        <InspectorHint>{t('designer.model3d.runtimeHighQualityHint')}</InspectorHint>
        {settings.camera && (
          <div className="flex items-center justify-between gap-2">
            <InspectorHint>{t('designer.model3d.cameraSaved')}</InspectorHint>
            <InspectorButton type="button" onClick={() => onConfigChange({ camera: undefined })}>
              {t('designer.model3d.resetCamera')}
            </InspectorButton>
          </div>
        )}
      </Section>

      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />

      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: 'transparent' }}
        radius={{ fallback: 0 }}
      >
        <ToggleControl
          label={t('designer.model3d.wireframe')}
          value={settings.wireframe}
          onChange={(wireframe) => onConfigChange({ wireframe })}
        />
        <ToggleControl
          label={t('designer.model3d.autoRotate')}
          value={settings.autoRotate}
          onChange={(autoRotate) => onConfigChange({ autoRotate })}
        />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>

      <Model3DPreviewDialog
        preview={modelPreview.preview}
        onCancel={modelPreview.close}
        onConfirm={(file) => {
          modelPreview.close()
          uploadFile(file)
        }}
      />
    </>
  )
}
