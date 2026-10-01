import { useId, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { FormSelect } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { requiredText } from '@/utils/schema.utils'
import { PROJECT_PERMISSIONS } from '../../constants'
import { useAddProjectMember, useMemberCandidates } from '../../hooks/useProjectMembers'

const addMemberSchema = z.object({
  // Same limit and normalization as FindProjectMemberCandidatesDto.
  username: requiredText(100),
  permission: z.enum(PROJECT_PERMISSIONS),
})

type AddMemberFormValues = z.input<typeof addMemberSchema>

/** Looks up a user by username while typing and adds them with the chosen permission. */
export function AddMemberForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const candidateStatusId = useId()
  const addMember = useAddProjectMember(projectId)
  const { control, register, handleSubmit, reset, formState } = useForm<AddMemberFormValues>({
    resolver: zodResolver(addMemberSchema),
    defaultValues: { username: '', permission: 'VIEW' },
  })
  const username = useWatch({ control, name: 'username' }).trim().toLowerCase()
  const candidates = useMemberCandidates(projectId, username)
  const candidate = candidates.data?.[0]
  const saving = formState.isSubmitting || addMember.isPending
  const permissionOptions = useMemo(
    () => PROJECT_PERMISSIONS.map((item) => ({ value: item, label: t(`projectMembers.permissions.${item}`) })),
    [t],
  )

  const onSubmit = handleSubmit(async ({ permission }) => {
    if (!candidate) return
    try {
      await addMember.mutateAsync({ userId: candidate.id, permission })
      reset({ username: '', permission })
      toast.success(t('projectMembers.toast.added'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projectMembers.toast.addFailed')))
    }
  })

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#09101d]"
      noValidate
    >
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_170px_auto]">
        <Input
          label={t('projectMembers.usernameLabel')}
          placeholder={t('projectMembers.usernamePlaceholder')}
          autoComplete="off"
          disabled={saving}
          aria-describedby={username ? candidateStatusId : undefined}
          {...register('username')}
        />
        <FormSelect
          control={control}
          name="permission"
          label={t('projectMembers.permissionLabel')}
          placeholder={t('projectMembers.permissionPlaceholder')}
          options={permissionOptions}
          disabled={saving}
        />
        <Button type="submit" disabled={!candidate || saving} className="gap-1.5 shrink-0">
          <Plus size={16} />
          <span>{t('projectMembers.add')}</span>
        </Button>
      </div>
      {username && (
        <p id={candidateStatusId} aria-live="polite" className="truncate px-1 text-xs text-muted-foreground">
          {candidates.isFetching
            ? t('projectMembers.searchingUsername')
            : candidate
              ? candidate.displayName || candidate.username
              : t('projectMembers.noCandidates')}
        </p>
      )}
    </form>
  )
}
