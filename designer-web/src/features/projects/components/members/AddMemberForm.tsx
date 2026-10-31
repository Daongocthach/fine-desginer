import { useId, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { z } from 'zod'
import { FormSelect, useFieldError } from '@/common/components/form'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { FormField } from '@/common/components/ui/form-field'
import { Label } from '@/common/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { toast } from '@/common/components/ui/sonner'
import { Spinner } from '@/common/components/ui/spinner'
import { useDebouncedValue } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'
import { cn } from '@/utils/cn'
import { validationMessage } from '@/i18n/validation'
import { PROJECT_PERMISSIONS } from '../../constants'
import { useAddProjectMember, useMemberCandidates } from '../../hooks/useProjectMembers'
import type { ProjectMemberCandidate, ProjectPermission } from '../../types'

const addMemberSchema = z.object({
  userId: z.string().min(1, validationMessage('projectMembers.userRequired')),
  permission: z.enum(PROJECT_PERMISSIONS),
  canManageMembers: z.boolean(),
})

type AddMemberFormValues = z.input<typeof addMemberSchema>

interface AddMemberFormProps {
  projectId: string
  /** Highest permission the signed-in user may grant. */
  maxPermission: ProjectPermission
  /** Only project ADMINs may let the new member add others. */
  canGrantMemberManagement: boolean
}

const PERMISSION_RANK: Record<ProjectPermission, number> = { VIEW: 1, EDIT: 2, ADMIN: 3 }

/** Picks an active user from a searchable list and adds them with the chosen permission. */
export function AddMemberForm({ projectId, maxPermission, canGrantMemberManagement }: AddMemberFormProps) {
  const { t } = useTranslation()
  const pickerId = useId()
  const manageId = useId()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<ProjectMemberCandidate | null>(null)
  const debouncedSearch = useDebouncedValue(search.trim().toLowerCase(), 250)
  const candidates = useMemberCandidates(projectId, debouncedSearch)
  const addMember = useAddProjectMember(projectId)
  const { control, handleSubmit, reset, setValue, formState } = useForm<AddMemberFormValues>({
    resolver: zodResolver(addMemberSchema),
    defaultValues: { userId: '', permission: 'VIEW', canManageMembers: false },
  })
  const fieldError = useFieldError()
  const saving = formState.isSubmitting || addMember.isPending
  const permissionOptions = useMemo(
    () =>
      PROJECT_PERMISSIONS.filter((item) => PERMISSION_RANK[item] <= PERMISSION_RANK[maxPermission]).map((item) => ({
        value: item,
        label: t(`projectMembers.permissions.${item}`),
      })),
    [maxPermission, t],
  )
  const users = candidates.data ?? []

  const selectUser = (user: ProjectMemberCandidate) => {
    setSelected(user)
    setValue('userId', user.id, { shouldValidate: true })
    setOpen(false)
  }

  const onSubmit = handleSubmit(async ({ userId, permission, canManageMembers }) => {
    try {
      await addMember.mutateAsync({
        userId,
        permission,
        ...(canGrantMemberManagement && canManageMembers ? { canManageMembers: true } : {}),
      })
      reset({ userId: '', permission, canManageMembers: false })
      setSelected(null)
      setSearch('')
      toast.success(t('projectMembers.toast.added'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projectMembers.toast.addFailed')))
    }
  })

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-3 rounded-xl border border-border bg-muted/50 p-4"
      noValidate
    >
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_170px_auto]">
        <FormField
          label={t('projectMembers.userLabel')}
          htmlFor={pickerId}
          error={fieldError(formState.errors.userId)}
          required
        >
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                id={pickerId}
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={open}
                disabled={saving}
                className="w-full justify-between bg-field font-normal"
              >
                <span className={cn('truncate', !selected && 'text-muted-foreground')}>
                  {selected
                    ? `${selected.displayName || selected.username} (@${selected.username})`
                    : t('projectMembers.userPlaceholder')}
                </span>
                <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-72 p-2">
              <Command shouldFilter={false} label={t('projectMembers.userLabel')} className="gap-2">
                <CommandInput
                  autoFocus
                  value={search}
                  onValueChange={setSearch}
                  placeholder={t('projectMembers.searchPlaceholder')}
                  aria-label={t('projectMembers.searchPlaceholder')}
                />
                <CommandList>
                  {candidates.isPending ? (
                    <div
                      className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground"
                      role="status"
                    >
                      <Spinner className="size-4" />
                      <span>{t('projectMembers.searchingUsername')}</span>
                    </div>
                  ) : candidates.isError ? (
                    <p role="alert" className="px-2 py-6 text-center text-xs text-destructive">
                      {getErrorMessage(candidates.error, t('projectMembers.candidatesError'))}
                    </p>
                  ) : (
                    <>
                      <CommandEmpty>{t('projectMembers.noCandidates')}</CommandEmpty>
                      {users.map((user) => {
                        const name = user.displayName || user.username
                        const initials = getInitials(name)
                        const avatarStyle = getAvatarStyle(initials)
                        const isSelected = selected?.id === user.id
                        return (
                          <CommandItem
                            key={user.id}
                            value={user.id}
                            onSelect={() => selectUser(user)}
                            className="items-center gap-2.5"
                          >
                            <Avatar aria-hidden="true" className="h-7 w-7">
                              <AvatarFallback className="text-3xs font-semibold" style={avatarStyle}>
                                {initials}
                              </AvatarFallback>
                            </Avatar>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{name}</span>
                              <span className="block truncate text-2xs text-muted-foreground">@{user.username}</span>
                            </span>
                            <Check className={cn('text-primary', isSelected ? 'opacity-100' : 'opacity-0')} />
                          </CommandItem>
                        )
                      })}
                    </>
                  )}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </FormField>
        <FormSelect
          control={control}
          name="permission"
          label={t('projectMembers.permissionLabel')}
          placeholder={t('projectMembers.permissionPlaceholder')}
          options={permissionOptions}
          disabled={saving}
        />
        <Button type="submit" disabled={saving} className="shrink-0 gap-1.5">
          <Plus size={16} />
          <span>{t('projectMembers.add')}</span>
        </Button>
      </div>
      {canGrantMemberManagement && (
        <Controller
          control={control}
          name="canManageMembers"
          render={({ field }) => (
            <div className="flex items-center gap-2 px-1">
              <Checkbox
                id={manageId}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                disabled={saving}
              />
              <Label htmlFor={manageId} className="cursor-pointer text-xs font-normal text-muted-foreground">
                {t('projectMembers.canManageMembers')}
              </Label>
            </div>
          )}
        />
      )}
    </form>
  )
}
