import { Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
import { getErrorMessage } from '@/services/api'
import { useCreateRole } from '../hooks/useAccessControl'
import {
  normalizeRoleCode,
  ROLE_CODE_MAX_LENGTH,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  roleSchema,
  type RoleFormValues,
} from '../schemas'
import { toCreateRolePayload } from '../utils/role.mapper'

interface RoleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RoleFormDialog({ open, onOpenChange }: RoleFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Mounted only while open, so every opening starts from an empty form. */}
      {open && <RoleForm onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function RoleForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createRole = useCreateRole()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: { code: '', name: '', description: '' },
  })
  const codeField = register('code')

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createRole.mutateAsync(toCreateRolePayload(values))
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('roles.saveError')) })
      return
    }
    toast.success(t('roles.roleCreated'))
    onClose()
  })

  return (
    <DialogContent>
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <DialogHeader>
          <DialogTitle>{t('roles.roleDialog.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('roles.roleDialog.description')}</DialogDescription>
        </DialogHeader>
        <Input
          label={t('roles.fields.code')}
          required
          maxLength={ROLE_CODE_MAX_LENGTH}
          placeholder="SUPERVISOR"
          error={fieldError(errors.code)}
          {...codeField}
          onChange={(event) => {
            // Show the code the server will store while the user types.
            event.target.value = normalizeRoleCode(event.target.value)
            void codeField.onChange(event)
          }}
        />
        <Input
          label={t('roles.fields.name')}
          required
          maxLength={ROLE_NAME_MAX_LENGTH}
          error={fieldError(errors.name)}
          {...register('name')}
        />
        <Textarea
          enableSymbols
          label={t('roles.fields.description')}
          maxLength={ROLE_DESCRIPTION_MAX_LENGTH}
          error={fieldError(errors.description)}
          {...register('description')}
        />
        <FormErrorAlert message={errors.root?.server?.message} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            <Plus size={16} aria-hidden="true" />
            {isSubmitting ? t('roles.saving') : t('roles.create')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
