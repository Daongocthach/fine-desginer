import { Controller, type Control } from 'react-hook-form'
import { Shield } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import type { AccessRole } from '@/features/access-control/types'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'
import type { UserFormValues } from '../schemas'

/** Role picker: each option shows the role name and its description. */
export function UserRoleField({
  control,
  roles,
  id,
  error,
}: {
  control: Control<UserFormValues>
  roles: readonly AccessRole[]
  id: string
  error?: string
}) {
  const { t } = useTranslation()
  const roleName = (code: string) => {
    const role = roles.find((item) => item.code === code)
    return role ? getRoleLabel(t, role.code, role.name) : undefined
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-pj-body font-medium text-foreground/85">
        {t('users.modal.roleLabel')} <span className="text-destructive">*</span>
      </Label>
      <Controller
        control={control}
        name="role"
        render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger id={id} onBlur={field.onBlur} aria-invalid={error ? true : undefined} className="h-11">
              <div className="flex min-w-0 items-center gap-2">
                <Shield size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                {/* Only the role name in the trigger; the options also show the description. */}
                <SelectValue placeholder={t('users.modal.rolePlaceholder')} className="truncate">
                  {roleName(field.value)}
                </SelectValue>
              </div>
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem
                  key={role.code}
                  value={role.code}
                  textValue={getRoleLabel(t, role.code, role.name)}
                  className="py-2"
                >
                  <span className="flex flex-col py-0.5">
                    <span className="text-pj-body font-medium text-foreground">
                      {getRoleLabel(t, role.code, role.name)}
                    </span>
                    {role.description && <span className="text-xs text-muted-foreground">{role.description}</span>}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      {error && (
        <p role="alert" className="text-2xs font-medium leading-4 text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

const STATUS_OPTIONS = [
  { value: 'ACTIVE', labelKey: 'users.active', dot: 'bg-success' },
  { value: 'INACTIVE', labelKey: 'users.inactive', dot: 'bg-muted-foreground' },
] as const

/** Active / locked segmented control with a note on what locking does. */
export function UserStatusField({ control, fullWidth = false }: { control: Control<UserFormValues>; fullWidth?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1.5">
      <span className="block text-pj-body font-medium text-foreground/85">{t('users.modal.statusLabel')}</span>
      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <ToggleGroup
            type="single"
            value={field.value}
            onValueChange={(next) => next && field.onChange(next)}
            aria-label={t('users.modal.statusLabel')}
            className={cn('gap-1 rounded-lg bg-muted p-1', fullWidth ? 'grid w-full grid-cols-2' : 'inline-flex')}
          >
            {STATUS_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className={cn(
                  'h-auto gap-2 rounded-md px-3 py-1.5 text-pj-body font-medium text-muted-foreground hover:text-foreground',
                  'data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs',
                )}
              >
                <span aria-hidden="true" className={cn('size-2 rounded-full', option.dot)} />
                {t(option.labelKey)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      />
      <p className="text-xs text-muted-foreground">{t('users.modal.statusHint')}</p>
    </div>
  )
}
