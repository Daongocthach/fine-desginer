import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, FileArchive } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { paths } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import { PROJECT_CODE_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH } from '../../constants'
import { useCancelProjectImport, useCommitProjectImport, useInspectProjectImport } from '../../hooks/useProjectImport'
import {
  projectImportSchema,
  UNMAPPED_DATASOURCE,
  type ProjectImportFormValues,
} from '../../schemas/project-import.schema'
import type { ImportWarning, ProjectImportPreview, ProjectImportResult } from '../../types'
import { toProjectImportFormValues, toProjectImportPayload } from '../../utils/project-import.mapper'

/** Imports a project package (ZIP) as a new project: choose file → review and map connections → result. */
export function ImportProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ImportFlow onClose={onClose} />}
    </Dialog>
  )
}

function WarningList({ warnings }: { warnings: ImportWarning[] }) {
  const { t } = useTranslation()
  if (!warnings.length) return null
  return (
    <section
      aria-labelledby="import-warnings"
      className="rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <h3 id="import-warnings" className="mb-1.5 flex items-center gap-1.5 font-semibold">
        <AlertTriangle size={14} aria-hidden="true" />
        {t('projects.import.warningsTitle')}
      </h3>
      <ul className="list-disc space-y-1 pl-5">
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${index}`}>
            {t(`projects.import.warnings.${warning.code}`, { ...warning.params, defaultValue: warning.message })}
          </li>
        ))}
      </ul>
    </section>
  )
}

function ImportFlow({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const inspect = useInspectProjectImport()
  const cancel = useCancelProjectImport()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string>()
  const [preview, setPreview] = useState<ProjectImportPreview | null>(null)
  const [result, setResult] = useState<ProjectImportResult | null>(null)

  const discard = () => {
    if (preview && !result) cancel.mutate(preview.importId)
  }
  const close = () => {
    discard()
    onClose()
  }
  const runInspect = async () => {
    if (!file) return setFileError(t('projects.import.fileRequired'))
    setFileError(undefined)
    try {
      setPreview(await inspect.mutateAsync(file))
    } catch (error) {
      setFileError(getErrorMessage(error, t('projects.import.inspectFailed')))
    }
  }

  if (result) return <ImportResult result={result} onClose={onClose} />
  if (preview)
    return (
      <ImportReview
        preview={preview}
        onBack={() => {
          discard()
          setPreview(null)
        }}
        onCancel={close}
        onDone={setResult}
      />
    )
  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{t('projects.import.title')}</DialogTitle>
        <DialogDescription>{t('projects.import.description')}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void runInspect()
        }}
      >
        <Input
          type="file"
          accept=".zip,application/zip"
          label={t('projects.import.fileLabel')}
          hint={t('projects.import.fileHint')}
          required
          error={fileError}
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null)
            setFileError(undefined)
          }}
        />
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={close} disabled={inspect.isPending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" className="gap-2" disabled={inspect.isPending}>
            <FileArchive size={16} aria-hidden="true" />
            {inspect.isPending ? t('projects.import.inspecting') : t('projects.import.inspect')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function ImportReview({
  preview,
  onBack,
  onCancel,
  onDone,
}: {
  preview: ProjectImportPreview
  onBack: () => void
  onCancel: () => void
  onDone: (result: ProjectImportResult) => void
}) {
  const { t, i18n } = useTranslation()
  const fieldError = useFieldError()
  const commit = useCommitProjectImport()
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProjectImportFormValues>({
    resolver: zodResolver(projectImportSchema),
    defaultValues: toProjectImportFormValues(preview),
  })
  const built = formatDateParts(preview.package.builtAt, i18n.language)
  const { project } = preview

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await commit.mutateAsync({ importId: preview.importId, payload: toProjectImportPayload(values) })
      toast.success(t('projects.toast.imported', { name: result.project.name }))
      onDone(result)
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('projects.import.failed')) })
    }
  })

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t('projects.import.title')}</DialogTitle>
        <DialogDescription>{t('projects.import.description')}</DialogDescription>
      </DialogHeader>
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <section aria-labelledby="import-package" className="rounded-xl border bg-muted/30 p-3 text-sm">
          <h3 id="import-package" className="mb-2 font-semibold">
            {t('projects.import.packageTitle')}
          </h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">{t('projects.import.sourceVersion')}</dt>
            <dd className="font-mono">
              {project.name} · {preview.package.release.version}
            </dd>
            <dt className="text-muted-foreground">{t('projects.import.builtAt')}</dt>
            <dd>
              {built.date} {built.time}
            </dd>
            <dt className="text-muted-foreground">{t('projects.import.runtime')}</dt>
            <dd className="font-mono text-xs">
              {preview.package.runtime.name} {preview.package.runtime.version}
            </dd>
            <dt className="text-muted-foreground">{t('projects.import.counts')}</dt>
            <dd>
              {t('projects.import.countsValue', {
                screens: project.screens,
                components: project.components,
                assets: project.assets,
                tags: project.tags,
                codeAssets: project.codeAssets,
              })}
            </dd>
            <dt className="text-muted-foreground">{t('projects.import.languages')}</dt>
            <dd>{project.languages.join(', ') || '—'}</dd>
          </dl>
        </section>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t('projects.import.nameLabel')}
            required
            maxLength={PROJECT_NAME_MAX_LENGTH}
            error={fieldError(errors.name)}
            {...register('name')}
          />
          <Input
            label={t('projects.import.codeLabel')}
            hint={t('projects.import.codeHint')}
            maxLength={PROJECT_CODE_MAX_LENGTH}
            className="font-mono"
            error={fieldError(errors.code)}
            {...register('code')}
          />
        </div>

        {preview.datasources.length > 0 && (
          <FormField label={t('projects.import.mappingTitle')} hint={t('projects.import.mappingDescription')}>
            <div className="space-y-2">
              {preview.datasources.map((datasource) => (
                <Controller
                  key={datasource.id}
                  control={control}
                  name={`mappings.${datasource.id}`}
                  render={({ field, fieldState }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        label={t('projects.import.mappingLabel', {
                          name: datasource.name,
                          type: datasource.type,
                          count: datasource.tagCount,
                        })}
                        error={fieldError(fieldState.error)}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNMAPPED_DATASOURCE}>{t('projects.import.unconfigured')}</SelectItem>
                        {preview.targets.map((target) => (
                          <SelectItem key={target.id} value={target.id}>
                            {target.name} ({target.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              ))}
              <p className="text-xs text-muted-foreground">{t('projects.import.unconfiguredWarning')}</p>
            </div>
          </FormField>
        )}

        <WarningList warnings={preview.warnings} />
        <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" onClick={onBack} disabled={isSubmitting}>
            {t('projects.import.back')}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('projects.import.importing') : t('projects.import.confirm')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function ImportResult({ result, onClose }: { result: ProjectImportResult; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle2 size={18} className="text-emerald-600" aria-hidden="true" />
          {t('projects.import.resultTitle')}
        </DialogTitle>
        <DialogDescription>{t('projects.import.resultDescription', { name: result.project.name })}</DialogDescription>
      </DialogHeader>
      <WarningList warnings={result.warnings} />
      <DialogFooter className="gap-2 sm:gap-0">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('projects.import.close')}
        </Button>
        <Button
          type="button"
          onClick={() => {
            onClose()
            navigate(paths.project(result.project.id))
          }}
        >
          {t('projects.import.openProject')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
