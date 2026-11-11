import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { ColorInput } from '@/common/components/ui/color-input'
import { Label } from '@/common/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Textarea } from '@/common/components/ui/textarea'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { SCREEN_DESCRIPTION_MAX_LENGTH, SCREEN_NAME_MAX_LENGTH } from '../constants'
import { screenSchema, type ScreenFormValues } from '../schemas'
import type { Screen, ScreenPayload } from '../types'
import { DEFAULT_SCREEN_BACKGROUND, toScreenFormValues, toScreenPayload } from '../utils/screen.mapper'

/** Theme option of a screen that follows the project settings (no theme of its own). */
const PROJECT_THEME = 'project'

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
      <DialogContent aria-describedby={undefined} className="max-w-lg border-border bg-card p-6 text-foreground">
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
  const isCurrentRoot = Boolean(screenToEdit?.isStartup)
  const {
    control,
    register,
    handleSubmit,
    setError,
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
        <DialogTitle>{isEdit ? t('screens.form.editTitle') : t('screens.form.createTitle')}</DialogTitle>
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
        render={({ field: { value, ref } }) => (
          <Select value={value} disabled>
            <SelectTrigger ref={ref} disabled label={t('screens.form.resolution')}>
              <SelectValue>{value}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={value}>{value}</SelectItem>
            </SelectContent>
          </Select>
        )}
      />

      <Textarea
        enableSymbols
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
        name="theme"
        render={({ field }) => (
          <Select
            value={field.value ?? PROJECT_THEME}
            onValueChange={(value) => field.onChange(value === PROJECT_THEME ? undefined : value)}
          >
            <SelectTrigger label={t('designerHeader.theme')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={PROJECT_THEME}>{t('designerHeader.themeProject')}</SelectItem>
              <SelectItem value="light">{t('designerHeader.themeLight')}</SelectItem>
              <SelectItem value="dark">{t('designerHeader.themeDark')}</SelectItem>
            </SelectContent>
          </Select>
        )}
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

      {!isEdit && (
        <Controller
          control={control}
          name="isPopup"
          render={({ field: { value, onChange, ref } }) => (
            <Label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 text-[length:inherit] font-normal text-inherit">
              <Checkbox ref={ref} checked={Boolean(value)} onCheckedChange={(checked) => onChange(checked === true)} />
              <span className="text-xs font-semibold text-foreground">{t('screens.form.popupScreen')}</span>
            </Label>
          )}
        />
      )}

      <Controller
        control={control}
        name="isStartup"
        render={({ field: { value, onChange, ref } }) => (
          <Label
            className={cn(
              'flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-[length:inherit] font-normal text-inherit',
              isCurrentRoot ? 'cursor-default' : 'cursor-pointer',
            )}
          >
            <Checkbox
              ref={ref}
              checked={value}
              disabled={isCurrentRoot}
              onCheckedChange={(checked) => onChange(checked === true)}
            />
            <span className="text-xs font-semibold text-foreground">{t('screens.form.rootScreen')}</span>
          </Label>
        )}
      />

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('common.saving') : isEdit ? t('common.update') : t('screens.form.submitCreate')}
        </Button>
      </DialogFooter>
    </form>
  )
}
