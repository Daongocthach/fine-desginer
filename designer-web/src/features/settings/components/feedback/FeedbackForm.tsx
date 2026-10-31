import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Copy, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SuccessNotice } from '@/common/components/feedback'
import { FormSelect, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Label } from '@/common/components/ui/label'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
import { APP_NAME, APP_VERSION, SUPPORT_EMAIL } from '@/constants/app.constants'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { useDeviceReport } from '../../hooks/useDeviceInfo'
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_SUBJECT_MAX_LENGTH,
  feedbackSchema,
  type FeedbackFormValues,
} from '../../schemas/feedback.schema'
import { copyText } from '../../utils/clipboard'
import { buildFeedbackBody, buildFeedbackSubject, buildMailtoUrl } from '../../utils/feedback.utils'

const DEFAULT_VALUES: FeedbackFormValues = { category: 'bug', subject: '', message: '', includeDeviceInfo: true }

/**
 * Composes feedback as an email to the support address. There is no feedback
 * API yet, so the user's mail app sends it; the text can also be copied.
 */
export function FeedbackForm() {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const user = useAuthStore(selectCurrentUser)
  const { preview, createReport } = useDeviceReport()
  const [mailOpened, setMailOpened] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackSchema),
    defaultValues: DEFAULT_VALUES,
  })
  const message = useWatch({ control, name: 'message' })

  const categoryOptions = FEEDBACK_CATEGORIES.map((value) => ({
    value,
    label: t(`settings.feedback.categories.${value}`),
  }))
  const sender = !user
    ? '—'
    : user.displayName && user.displayName !== user.username
      ? `${user.displayName} (${user.username})`
      : user.username

  const compose = (values: FeedbackFormValues) => {
    const categoryLabel = t(`settings.feedback.categories.${values.category}`)
    return {
      subject: buildFeedbackSubject(APP_NAME, categoryLabel, values.subject),
      body: buildFeedbackBody({
        message: values.message,
        details: [
          [t('settings.feedback.mail.category'), categoryLabel],
          [t('settings.feedback.mail.sender'), sender],
          [t('settings.feedback.mail.appVersion'), APP_VERSION],
        ],
        deviceReport: values.includeDeviceInfo ? createReport() : undefined,
      }),
    }
  }

  const sendEmail = handleSubmit((values) => {
    const { subject, body } = compose(values)
    window.location.assign(buildMailtoUrl(SUPPORT_EMAIL, subject, body))
    setMailOpened(true)
  })

  const copyContent = handleSubmit(async (values) => {
    const { subject, body } = compose(values)
    const recipient = SUPPORT_EMAIL ? `${t('settings.feedback.mail.to')}: ${SUPPORT_EMAIL}\n` : ''
    const copied = await copyText(`${recipient}${t('settings.feedback.mail.subject')}: ${subject}\n\n${body}`)
    if (copied) toast.success(t('settings.feedback.copied'))
    else toast.error(t('settings.feedback.copyFailed'))
  })

  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <form onSubmit={(event) => void sendEmail(event)} noValidate className="space-y-5">
        {mailOpened && (
          <SuccessNotice
            message={
              SUPPORT_EMAIL
                ? t('settings.feedback.opened', { email: SUPPORT_EMAIL })
                : t('settings.feedback.openedNoRecipient')
            }
          />
        )}

        <div className="grid gap-5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <FormSelect
            control={control}
            name="category"
            label={t('settings.feedback.category')}
            required
            options={categoryOptions}
            placeholder={t('settings.feedback.categoryPlaceholder')}
          />
          <Input
            label={t('settings.feedback.subject')}
            required
            maxLength={FEEDBACK_SUBJECT_MAX_LENGTH}
            placeholder={t('settings.feedback.subjectPlaceholder')}
            error={fieldError(errors.subject)}
            {...register('subject')}
          />
        </div>

        <Textarea
          label={t('settings.feedback.message')}
          required
          rows={7}
          maxLength={FEEDBACK_MESSAGE_MAX_LENGTH}
          placeholder={t('settings.feedback.messagePlaceholder')}
          hint={t('settings.feedback.messageCount', { length: message.length, max: FEEDBACK_MESSAGE_MAX_LENGTH })}
          error={fieldError(errors.message)}
          className="resize-y"
          {...register('message')}
        />

        <Controller
          control={control}
          name="includeDeviceInfo"
          render={({ field: { value, onChange, ref } }) => (
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <Label className="flex cursor-pointer items-start gap-3 text-[length:inherit] font-normal text-inherit">
                <Checkbox
                  ref={ref}
                  checked={value}
                  onCheckedChange={(checked) => onChange(checked === true)}
                  className="mt-0.5"
                />
                <span className="min-w-0 space-y-0.5">
                  <span className="block text-sm font-medium text-foreground">
                    {t('settings.feedback.attachDevice')}
                  </span>
                  <span className="block text-xs leading-5 text-muted-foreground">
                    {t('settings.feedback.attachDeviceHint')}
                  </span>
                </span>
              </Label>
              {value && (
                <details className="mt-2 pl-7">
                  <summary className="w-fit cursor-pointer rounded text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {t('settings.feedback.previewDevice')}
                  </summary>
                  <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-field p-3 font-mono text-2xs leading-5 text-muted-foreground">
                    {preview}
                  </pre>
                </details>
              )}
            </div>
          )}
        />

        <p className="text-xs text-muted-foreground">{t('settings.feedback.sender', { name: sender })}</p>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => void copyContent()}>
            <Copy size={16} aria-hidden="true" /> {t('settings.feedback.copy')}
          </Button>
          <Button type="submit">
            <Mail size={16} aria-hidden="true" /> {t('settings.feedback.submit')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
