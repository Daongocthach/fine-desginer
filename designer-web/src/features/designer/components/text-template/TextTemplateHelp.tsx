import {
  Check,
  Code2,
  Copy,
  CornerDownLeft,
  Database,
  Hash,
  Keyboard,
  Layers,
  ShieldAlert,
  Sparkles,
  ToggleRight,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'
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

function getSampleMeta(id: TextTemplateSampleId) {
  switch (id) {
    case 'value':
      return {
        icon: Database,
        badgeClass: 'bg-primary/10 text-primary border-primary/20',
      }
    case 'fixed':
      return {
        icon: Hash,
        badgeClass: 'bg-info/10 text-info border-info/20',
      }
    case 'bool':
      return {
        icon: ToggleRight,
        badgeClass: 'bg-success/10 text-success border-success/20',
      }
    case 'fallback':
      return {
        icon: ShieldAlert,
        badgeClass: 'bg-warning/10 text-warning border-warning/20',
      }
    case 'combined':
      return {
        icon: Layers,
        badgeClass: 'bg-primary/10 text-primary border-primary/20',
      }
    default:
      return {
        icon: Code2,
        badgeClass: 'bg-muted text-muted-foreground border-border/60',
      }
  }
}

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
    <div className="flex max-h-[min(30rem,75vh)] flex-col gap-3 overflow-y-auto pr-0.5">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-border/60 pb-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Sparkles size={15} />
        </div>
        <div>
          <p className="text-xs font-semibold text-foreground">{t('designer.textTemplate.helpTitle')}</p>
          <p className="text-3xs text-muted-foreground">{t('designer.textTemplate.helpSubtitle')}</p>
        </div>
      </div>

      {/* Samples List */}
      <ul className="flex flex-col gap-2.5">
        {TEXT_TEMPLATE_SAMPLE_IDS.map((id) => {
          const syntax = textTemplateSampleSyntax(id, words)
          const state = copy?.id === id ? copy.status : null
          const title = t(`designer.textTemplate.samples.${id}.title`)
          const meta = getSampleMeta(id)
          const MetaIcon = meta.icon
          return (
            <li key={id}>
              <Card className="group relative flex flex-col border-border/70 p-3 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs',
                        meta.badgeClass,
                      )}
                    >
                      <MetaIcon size={13} />
                    </div>
                    <span className="truncate text-xs font-semibold text-foreground">{title}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => onInsert(syntax, id)}
                      aria-label={t('designer.textTemplate.insertSample', { name: title })}
                      className="h-6 gap-1 px-2 text-2xs font-medium border-input hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      <CornerDownLeft size={11} aria-hidden="true" />
                      {t('designer.textTemplate.insert')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => void copySample(id, syntax)}
                      aria-label={t('designer.textTemplate.copySample', { name: title })}
                      className={cn(
                        'h-6 gap-1 px-2 text-2xs font-medium text-muted-foreground hover:text-foreground',
                        state === 'copied' && 'text-success font-semibold',
                        state === 'failed' && 'text-destructive hover:text-destructive',
                      )}
                    >
                      {state === 'copied' ? (
                        <Check className="size-3 text-success" aria-hidden="true" />
                      ) : state === 'failed' ? (
                        <TriangleAlert className="size-3" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3" aria-hidden="true" />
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
                </div>
                <p className="mt-1 text-2xs leading-relaxed text-muted-foreground">
                  {t(`designer.textTemplate.samples.${id}.description`)}
                </p>
                <div className="mt-2 flex items-center justify-between rounded-lg bg-foreground px-2.5 py-1.5 border border-foreground shadow-inner">
                  <code className="block break-all font-mono text-2xs text-background select-all">{syntax}</code>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>

      {/* Helpful shortcuts / hints */}
      <div className="space-y-1.5 rounded-lg border border-border/50 bg-muted/40 p-2.5 text-2xs text-muted-foreground">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <Keyboard size={13} className="text-primary" />
          <span>{t('designer.textTemplate.helpKeyboard')}</span>
        </div>
        <p className="text-3xs leading-relaxed">
          {t('designer.textTemplate.helpEscape', { escape: '\\{{', braces: '{{' })}
        </p>
      </div>
    </div>
  )
}
