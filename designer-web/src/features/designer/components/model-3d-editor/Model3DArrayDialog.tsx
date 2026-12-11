import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog } from '@/common/components/ui/dialog'
import { FormDialogContent } from '@/common/components/ui/form-dialog'
import { NumberInput } from '@/common/components/ui/number-input'
import type { Model3DVector } from '@/features/widgets/types'

/** Most copies one row makes. */
const MAX_COUNT = 50

interface ArrayTarget {
  id: string
  name: string
  /** Spacing the dialog starts with (X, Y unused, Z). */
  spacing: Model3DVector
}

/** Repeats a scene object in a row: how many in all, and the step along X and Z. */
export function Model3DArrayDialog({
  target,
  onApply,
  onClose,
}: {
  /** Object being repeated; `null` closes the dialog. */
  target: ArrayTarget | null
  onApply: (id: string, count: number, spacing: [number, number]) => void
  onClose: () => void
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      {target && <ArrayForm key={target.id} target={target} onApply={onApply} onClose={onClose} />}
    </Dialog>
  )
}

function ArrayForm({
  target,
  onApply,
  onClose,
}: {
  target: ArrayTarget
  onApply: (id: string, count: number, spacing: [number, number]) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [count, setCount] = useState(3)
  const [stepX, setStepX] = useState(target.spacing[0])
  const [stepZ, setStepZ] = useState(target.spacing[2])
  return (
    <FormDialogContent
      size="sm"
      title={t('designer.model3d.editor.arrayDialog.title')}
      description={t('designer.model3d.editor.arrayDialog.description', { name: target.name })}
      onSubmit={(event) => {
        event.preventDefault()
        onApply(target.id, count, [stepX, stepZ])
        onClose()
      }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('designer.model3d.editor.arrayDialog.apply')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <NumberInput
          label={t('designer.model3d.editor.arrayDialog.count')}
          value={count}
          min={2}
          max={MAX_COUNT}
          step={1}
          autoFocus
          onValueChange={(value) => setCount(Math.round(value))}
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label={t('designer.model3d.editor.arrayDialog.stepX')}
            value={stepX}
            step={0.1}
            unit="m"
            onValueChange={setStepX}
          />
          <NumberInput
            label={t('designer.model3d.editor.arrayDialog.stepZ')}
            value={stepZ}
            step={0.1}
            unit="m"
            onValueChange={setStepZ}
          />
        </div>
      </div>
    </FormDialogContent>
  )
}
