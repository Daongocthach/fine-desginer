import { Check, Copy, CornerDownLeft, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  TEXT_TEMPLATE_COPY_FEEDBACK_MS,
  TEXT_TEMPLATE_SAMPLE_IDS,
  type TextTemplateSampleId,
} from '../../constants/text-template.constants'
import { textTemplateSampleSyntax } from '../../utils/text-template-field.utils'

interface TextTemplateHelpProps {
  onInsert: (syntax: string, id: TextTemplateSampleId) => void
}

type CopyState = { id: TextTemplateSampleId; status: 'copied' | 'failed' } | null

/** Syntax help: supported samples with "Insert" (into the editor) and "Copy" (clipboard only). */
export function TextTemplateHelp({ onInsert }: TextTemplateHelpProps) {
  const { t } = useTranslation()
  const [copy, setCopy] = useState<CopyState>(null)
  const timerRef = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  const words = { on: t('designer.textTemplate.samples.boolOn'), off: t('designer.textTemplate.samples.boolOff') }

  async function copySample(id: TextTemplateSampleId, syntax: string) {
    window.clearTimeout(timerRef.current)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(syntax)
      setCopy({ id, status: 'copied' })
    } catch {
      setCopy({ id, status: 'failed' })
    }
    timerRef.current = window.setTimeout(() => setCopy(null), TEXT_TEMPLATE_COPY_FEEDBACK_MS)
  }

  return (
    <div className="flex max-h-[min(28rem,70vh)] flex-col gap-2 overflow-y-auto">
      <p className="text-[13px] font-semibold text-foreground">{t('designer.textTemplate.helpTitle')}</p>
      <ul className="flex flex-col gap-2">
        {TEXT_TEMPLATE_SAMPLE_IDS.map((id) => {
          const syntax = textTemplateSampleSyntax(id, words)
          const state = copy?.id === id ? copy.status : null
          const title = t(`designer.textTemplate.samples.${id}.title`)
          return (
            <li key={id} className="rounded-lg border border-border/70 p-2">
              <p className="font-medium text-foreground">{title}</p>
              <p className="text-[11px] text-muted-foreground">
                {t(`designer.textTemplate.samples.${id}.description`)}
              </p>
              <code className="mt-1 block break-all rounded-md bg-muted px-1.5 py-1 font-mono text-[11px] text-primary">
                {syntax}
              </code>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onInsert(syntax, id)}
                  aria-label={t('designer.textTemplate.insertSample', { name: title })}
                >
                  <CornerDownLeft className="size-3.5" aria-hidden="true" />
                  {t('designer.textTemplate.insert')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => void copySample(id, syntax)}
                  aria-label={t('designer.textTemplate.copySample', { name: title })}
                  className={state === 'failed' ? 'text-destructive hover:text-destructive' : undefined}
                >
                  {state === 'copied' ? (
                    <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
                  ) : state === 'failed' ? (
                    <TriangleAlert className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {state === 'copied'
                    ? t('designer.textTemplate.copied')
                    : state === 'failed'
                      ? t('designer.textTemplate.copyFailed')
                      : t('designer.textTemplate.copy')}
                </Button>
                <span className="sr-only" role="status">
                  {state === 'copied' ? t('designer.textTemplate.copied') : ''}
                </span>
                {state === 'failed' && (
                  <span className="sr-only" role="alert">
                    {t('designer.textTemplate.copyFailedHint')}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="text-[11px] text-muted-foreground">{t('designer.textTemplate.helpKeyboard')}</p>
      <p className="text-[11px] text-muted-foreground">
        {t('designer.textTemplate.helpEscape', { escape: '\\{{', braces: '{{' })}
      </p>
    </div>
  )
}
