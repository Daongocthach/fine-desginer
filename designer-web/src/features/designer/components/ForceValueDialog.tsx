import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'

interface ForceValueDialogProps {
  open: boolean
  tagName: string
  /** Current forced value, shown as the initial text. */
  initialValue: string
  onOpenChange: (open: boolean) => void
  /** `undefined` clears the forced value; any other string is stored as typed. */
  onSubmit: (value: string | undefined) => void
}

/** Simulator-only dialog that forces a tag value (replaces the native `prompt()`). */
export function ForceValueDialog({ open, tagName, initialValue, onOpenChange, onSubmit }: ForceValueDialogProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initialValue)
  const [wasOpen, setWasOpen] = useState(open)

  // Start from the current forced value each time the dialog opens.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDraft(initialValue)
  }

  const submit = () => {
    const trimmed = draft.trim()
    onSubmit(trimmed ? trimmed : undefined)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('designer.binding.forceValue')}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          {tagName} · {t('designer.binding.forceValueHint')}
        </p>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <Input
            autoFocus
            aria-label={t('designer.binding.forceValueInputLabel')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="h-9 text-xs"
          />
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onSubmit(undefined)
                onOpenChange(false)
              }}
            >
              {t('designer.binding.forceValueClear')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm">
              {t('designer.binding.forceValueApply')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
