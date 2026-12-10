import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog } from '@/common/components/ui/dialog'
import { FormDialogContent } from '@/common/components/ui/form-dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { MAX_PART_NAME_LENGTH } from '@/features/widgets/utils/model-3d.utils'

/** Display name of a part (CAD files often name parts with codes); empty restores the file's name. */
export function Model3DRenameDialog({
  part,
  onSave,
  onClose,
}: {
  /** Part being renamed; `null` closes the dialog. */
  part: { key: string; fileName: string; name: string } | null
  onSave: (key: string, name: string) => void
  onClose: () => void
}) {
  return (
    <Dialog open={Boolean(part)} onOpenChange={(open) => !open && onClose()}>
      {part && <RenameForm key={part.key} part={part} onSave={onSave} onClose={onClose} />}
    </Dialog>
  )
}

function RenameForm({
  part,
  onSave,
  onClose,
}: {
  part: { key: string; fileName: string; name: string }
  onSave: (key: string, name: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(part.name === part.fileName ? '' : part.name)
  return (
    <FormDialogContent
      size="sm"
      title={t('designer.model3d.editor.rename.title')}
      description={t('designer.model3d.editor.rename.description', { name: part.fileName })}
      onSubmit={(event) => {
        event.preventDefault()
        onSave(part.key, name)
        onClose()
      }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('designer.model3d.editor.rename.save')}</Button>
        </>
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor="model3d-part-name">{t('designer.model3d.editor.rename.label')}</Label>
        <Input
          id="model3d-part-name"
          autoFocus
          value={name}
          maxLength={MAX_PART_NAME_LENGTH}
          placeholder={part.fileName}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
    </FormDialogContent>
  )
}
