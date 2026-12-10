import { useId, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Check, ChevronsUpDown, Plus, UserPlus } from 'lucide-react'
import { z } from 'zod'
import { useFieldError } from '@/common/components/form'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { Label } from '@/common/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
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

/** Single-row invite bar that picks an active user and adds them with the chosen permission. */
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
    defaultValues: { userId: '', permission: maxPermission, canManageMembers: false },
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
  const userError = fieldError(formState.errors.userId)
  const selectedName = selected ? selected.displayName || selected.username : ''
  const selectedInitials = selected ? getInitials(selectedName) : ''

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
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-2.5" noValidate>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id={pickerId}
              type="button"
              variant="outline"
              role="combobox"
              aria-label={t('projectMembers.userLabel')}
              aria-expanded={open}
              aria-invalid={Boolean(userError)}
              disabled={saving}
              className="min-w-0 flex-1 justify-between bg-field px-3 font-normal"
            >
              <span className="flex min-w-0 items-center gap-2">
                {selected ? (
                  <>
                    <Avatar aria-hidden="true" className="size-5 shrink-0">
                      <AvatarFallback className="text-3xs font-semibold" style={getAvatarStyle(selectedInitials)}>
                        {selectedInitials}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm text-foreground">{selectedName}</span>
                    <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                      @{selected.username}
                    </span>
                  </>
                ) : (
                  <>
                    <UserPlus size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate text-sm text-muted-foreground">
                      {t('projectMembers.userPlaceholder')}
                    </span>
                  </>
                )}
              </span>
              <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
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
                          <Avatar aria-hidden="true" className="size-7">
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

        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="permission"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} disabled={saving}>
                <SelectTrigger aria-label={t('projectMembers.permissionLabel')} className="h-9 w-full text-xs sm:w-40">
                  <SelectValue placeholder={t('projectMembers.permissionPlaceholder')} />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  {permissionOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <Button type="submit" disabled={saving || !selected} className="shrink-0">
            <Plus size={14} aria-hidden="true" />
            <span>{t('projectMembers.add')}</span>
          </Button>
        </div>
      </div>

      {userError && (
        <p role="alert" className="text-xs text-destructive">
          {userError}
        </p>
      )}

      {canGrantMemberManagement && selected && (
        <Controller
          control={control}
          name="canManageMembers"
          render={({ field }) => (
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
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
