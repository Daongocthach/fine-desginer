import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'

export interface ScreenGroupNameDialogProps {
  open: boolean
  title: string
  initialName?: string
  pending?: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (name: string) => void
}

/** Asks for the name of a screen group: used both to create and to rename one. */
export function ScreenGroupNameDialog(props: ScreenGroupNameDialogProps) {
  const { open, title, onOpenChange } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so each opening starts from the group's current name. */}
        {open && <GroupNameForm {...props} title={title} />}
      </DialogContent>
    </Dialog>
  )
}

function GroupNameForm({ title, initialName = '', pending = false, onOpenChange, onSubmit }: ScreenGroupNameDialogProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(initialName)
  const trimmed = name.trim()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (trimmed && !pending) onSubmit(trimmed)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <Input
        autoFocus
        value={name}
        maxLength={200}
        onChange={(event) => setName(event.target.value)}
        placeholder={t('designer.screensTab.groupNamePlaceholder')}
        aria-label={t('designer.screensTab.groupName')}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!trimmed || pending}>
          {t('designer.screensTab.saveGroup')}
        </Button>
      </DialogFooter>
    </form>
  )
}
