import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { toast } from '@/common/components/ui/sonner'
import { useProjectTags } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import { useSaveProjectSymbol } from '../hooks/useProjectSymbols'
import { useDesignerStoreApi } from '../stores/designer.store'
import { createSymbolDefinition, deriveSymbolSlots } from '../utils/symbol.utils'

interface SaveSymbolDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: string
}

/** Saves the selection as a reusable component of the project (palette › Components). */
export function SaveSymbolDialog({ open, onOpenChange, projectId }: SaveSymbolDialogProps) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const save = useSaveProjectSymbol(projectId)
  const tagsQuery = useProjectTags(projectId, open)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const trimmed = name.trim()

  const submit = () => {
    const { widgets, selectedIds } = store.getState()
    const selection = createSymbolDefinition(widgets, selectedIds)
    if (!selection || !trimmed) return
    // Bound tags become slots, so the component can be inserted for another device (P101_ → P102_).
    const { slots, slotPrefix } = deriveSymbolSlots(selection, tagsQuery.data ?? [])
    const definition = slots.length ? { ...selection, slots, slotPrefix } : selection
    save.mutate(
      {
        name: trimmed,
        category: category.trim() || undefined,
        description: description.trim() || undefined,
        definition,
      },
      {
        onSuccess: () => {
          toast.success(t('designer.symbols.saved', { name: trimmed }))
          setName('')
          setDescription('')
          onOpenChange(false)
        },
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) save.reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="w-[min(480px,calc(100vw-32px))]">
        <DialogHeader>
          <DialogTitle>{t('designer.symbols.saveTitle')}</DialogTitle>
          <DialogDescription>{t('designer.symbols.saveDescription')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          {save.error && <FormErrorAlert message={getErrorMessage(save.error, t('designer.symbols.saveFailed'))} />}
          <Input
            enableSymbols
            label={t('designer.symbols.name')}
            required
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
          <Input
            enableSymbols
            label={t('designer.symbols.category')}
            hint={t('designer.symbols.categoryHint')}
            maxLength={100}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <Textarea
            enableSymbols
            label={t('designer.symbols.descriptionLabel')}
            maxLength={1000}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <p className="text-[11px] text-muted-foreground">{t('designer.symbols.slotHint')}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!trimmed || save.isPending || !projectId}>
              {save.isPending ? t('designer.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
