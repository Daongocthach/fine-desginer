import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { createLanguageSchema, type LanguageFormValues } from '../../schemas'

interface CustomLanguageFormProps {
  /** Lower-case locales already used by the project. */
  existingLocales: ReadonlySet<string>
  pending: boolean
  /** Resolves true when the language was added. */
  onSubmit: (locale: string, displayName: string) => Promise<boolean>
  onBack: () => void
}

/** Adds a language that is not in the world language list. */
export function CustomLanguageForm({ existingLocales, pending, onSubmit, onBack }: CustomLanguageFormProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const schema = useMemo(() => createLanguageSchema(existingLocales), [existingLocales])
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LanguageFormValues>({ resolver: zodResolver(schema), defaultValues: { locale: '', displayName: '' } })
  const busy = pending || isSubmitting

  const submit = handleSubmit(async ({ locale, displayName }) => {
    if (await onSubmit(locale, displayName)) reset()
  })

  return (
    <form className="space-y-2.5 p-1" onSubmit={(event) => void submit(event)} noValidate>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">{t('localization.customTitle')}</span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onBack}
          className="h-6 rounded-md px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {t('common.back')}
        </Button>
      </div>
      <div className="space-y-2.5">
        <Input
          label={t('localization.localeLabel')}
          placeholder={t('localization.localePlaceholder')}
          className="h-8 text-xs font-mono"
          autoFocus
          error={fieldError(errors.locale)}
          {...register('locale')}
        />
        <Input
          enableSymbols
          label={t('localization.displayNameLabel')}
          placeholder={t('localization.displayNamePlaceholder')}
          className="h-8 text-xs"
          error={fieldError(errors.displayName)}
          {...register('displayName')}
        />
      </div>
      <Button type="submit" size="sm" className="h-9 w-full text-xs font-semibold shadow-xs" disabled={busy}>
        {busy ? (
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
        ) : (
          <Plus size={14} aria-hidden="true" />
        )}
        <span>{t('localization.saveLanguage')}</span>
      </Button>
    </form>
  )
}
