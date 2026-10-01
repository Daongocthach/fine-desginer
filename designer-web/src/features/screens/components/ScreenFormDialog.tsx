import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Compass, Monitor } from 'lucide-react'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { ColorInput } from '@/common/components/ui/color-input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { Textarea } from '@/common/components/ui/textarea'
import { getErrorMessage } from '@/services/api'
import { RESOLUTION_OPTIONS, SCREEN_DESCRIPTION_MAX_LENGTH, SCREEN_NAME_MAX_LENGTH } from '../constants'
import { screenSchema, type ScreenFormValues } from '../schemas'
import type { Screen, ScreenPayload } from '../types'
import { DEFAULT_SCREEN_BACKGROUND, toScreenFormValues, toScreenPayload } from '../utils/screen.mapper'

const RESOLUTION_CATEGORIES = ['desktop', 'tablet', 'mobile'] as const

interface ScreenFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  /** Screen being edited; null to create one. */
  screenToEdit: Screen | null
  /** Persists the screen; rejects with a displayable error. */
  onSave: (payload: ScreenPayload, screenId?: string) => Promise<void>
  /** Size of a new screen (the project's default resolution). */
  screenWidth: number
  screenHeight: number
}

export function ScreenFormDialog({ open, onOpenChange, screenToEdit, ...props }: ScreenFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-[#09101d] dark:text-slate-100">
        {open && (
          <ScreenForm
            key={screenToEdit?.id || 'new-screen'}
            screenToEdit={screenToEdit}
            onClose={() => onOpenChange(false)}
            {...props}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ScreenForm({
  projectId,
  screenToEdit,
  onSave,
  onClose,
  screenWidth,
  screenHeight,
}: Omit<ScreenFormDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const isEdit = Boolean(screenToEdit?.id)
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ScreenFormValues>({
    resolver: zodResolver(screenSchema),
    defaultValues: toScreenFormValues(screenToEdit, { width: screenWidth, height: screenHeight }),
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await onSave(toScreenPayload(values, projectId, screenToEdit), screenToEdit?.id)
      onClose()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('screens.form.saveError')) })
    }
  })

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
          {isEdit ? t('screens.form.editTitle') : t('screens.form.createTitle')}
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
          {t('screens.form.description')}
        </DialogDescription>
      </DialogHeader>

      <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />

      <Input
        label={t('screens.form.name')}
        placeholder={t('screens.form.namePlaceholder')}
        required
        maxLength={SCREEN_NAME_MAX_LENGTH}
        error={fieldError(errors.name)}
        {...register('name')}
      />

      <Controller
        control={control}
        name="resolutionName"
        render={({ field: { value, onChange, ref } }) => (
          <Select
            value={value}
            onValueChange={(next) => {
              onChange(next)
              const preset = RESOLUTION_OPTIONS.find((option) => option.label === next)
              if (preset) {
                setValue('width', preset.width)
                setValue('height', preset.height)
              }
            }}
          >
            <SelectTrigger
              ref={ref}
              label={
                <span className="inline-flex items-center gap-1.5">
                  <Monitor size={13} aria-hidden="true" />
                  {t('screens.form.resolution')}
                </span>
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESOLUTION_CATEGORIES.map((category, index) => (
                <SelectGroup key={category}>
                  {index > 0 && <SelectSeparator />}
                  <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t(`screens.form.resolutionGroups.${category}`)}
                  </SelectLabel>
                  {RESOLUTION_OPTIONS.filter((option) => option.category === category).map((option) => (
                    <SelectItem key={option.label} value={option.label}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        )}
      />

      <Textarea
        label={t('screens.form.descriptionLabel')}
        placeholder={t('screens.form.descriptionPlaceholder')}
        rows={2}
        maxLength={SCREEN_DESCRIPTION_MAX_LENGTH}
        className="resize-none"
        error={fieldError(errors.description)}
        {...register('description')}
      />

      <Controller
        control={control}
        name="background"
        render={({ field: { value, onChange, ref }, fieldState }) => (
          <ColorInput
            ref={ref}
            label={t('screens.form.background')}
            value={value ?? DEFAULT_SCREEN_BACKGROUND}
            onValueChange={onChange}
            placeholder={DEFAULT_SCREEN_BACKGROUND}
            pickerAriaLabel={t('screens.form.backgroundPicker')}
            error={fieldError(fieldState.error)}
          />
        )}
      />

      <Controller
        control={control}
        name="showInNavigation"
        render={({ field: { value, onChange, ref } }) => (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3">
            <Checkbox
              ref={ref}
              checked={value}
              onCheckedChange={(checked) => onChange(checked === true)}
              className="mt-0.5"
            />
            <span className="space-y-0.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Compass size={13} className="text-emerald-500 dark:text-emerald-400" aria-hidden="true" />{' '}
                {t('screens.form.navigationTarget')}
              </span>
              <span className="block text-[11px] leading-relaxed text-muted-foreground">
                {t('screens.form.navigationTargetHint')}
              </span>
            </span>
          </label>
        )}
      />

      <DialogFooter className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting} className="h-8 text-xs">
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting} className="h-8 text-xs font-semibold">
          {isSubmitting ? t('common.saving') : isEdit ? t('common.update') : t('screens.form.submitCreate')}
        </Button>
      </DialogFooter>
    </form>
  )
}
