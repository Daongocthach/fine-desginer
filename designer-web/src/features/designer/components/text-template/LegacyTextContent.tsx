import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRightLeft, Link2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { DesignerWidget } from '@/features/widgets/types'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../../constants/text-template.constants'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import {
  convertLegacyTextBinding,
  legacyTextBinding,
  type LegacyConversionChange,
} from '../../utils/text-template-field.utils'
import { useTemplateTags } from './text-template-field.hooks'

const CHANGE_KEYS: Record<LegacyConversionChange, string> = {
  decimals: 'designer.textTemplate.changes.decimals',
  transform: 'designer.textTemplate.changes.transform',
  rules: 'designer.textTemplate.changes.rules',
  invert: 'designer.textTemplate.changes.invert',
  write: 'designer.textTemplate.changes.write',
}

/** Text widget fed by a legacy `text` binding: unchanged editing plus an explicit conversion. */
export function LegacyTextContent({ widget, projectId }: { widget: DesignerWidget; projectId?: string }) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const documentLocked = useDesignerStore((state) => state.documentLocked)
  const { tags } = useTemplateTags(projectId)
  const binding = legacyTextBinding(widget)!
  const tag = tags.find((item) => item.id === binding.tagId) ?? {
    id: binding.tagId!,
    name: binding.tag?.name ?? 'tag',
  }
  const conversion = convertLegacyTextBinding(binding, tag, widget.config.text)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const focusLegacy = (event: Event) => {
      if ((event as CustomEvent<{ widgetId?: string }>).detail?.widgetId !== widget.id) return
      const target = document.getElementById(`legacy-text-input-${widget.id}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      target?.focus()
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusLegacy)
    return () => window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusLegacy)
  }, [widget.id])

  const convert = () => {
    setConfirming(false)
    actions.endHistoryGroup()
    // Template and binding removal are one undo step; the binding cannot come back by itself.
    actions.applyChanges({
      patches: [
        {
          id: widget.id,
          patch: { bindings: (widget.bindings ?? []).filter((item) => item !== binding) },
          config: { textTemplate: conversion.template },
        },
      ],
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Input
        enableSymbols
        id={`legacy-text-input-${widget.id}`}
        label={t('designer.properties.text')}
        value={typeof widget.config.text === 'string' ? widget.config.text : ''}
        onChange={(event) =>
          actions.updateWidgetConfig(
            widget.id,
            { text: event.target.value },
            { historyGroup: `config:${widget.id}:text` },
          )
        }
        className="h-8 text-xs"
      />
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
        <p className="flex items-start gap-1.5 text-2xs text-muted-foreground">
          <Link2 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{t('designer.textTemplate.legacyTitle', { tag: tag.name })}</span>
        </p>
        <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.legacyDescription')}</p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="self-start"
          disabled={documentLocked}
          onClick={() => (conversion.changes.length > 0 ? setConfirming(true) : convert())}
        >
          {t('designer.textTemplate.convert')}
        </Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.textTemplate.convertTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('designer.textTemplate.convertChanges')}</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
            {conversion.changes.map((change) => (
              <li key={change}>{t(CHANGE_KEYS[change])}</li>
            ))}
          </ul>
          <code className="block break-all rounded-md bg-muted px-2 py-1 font-mono text-xs">
            {conversion.template.source}
          </code>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={convert}>
              <ArrowRightLeft size={16} aria-hidden="true" />
              {t('designer.textTemplate.convertConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
