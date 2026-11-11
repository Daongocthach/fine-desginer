import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectVariables } from '@/features/variables/hooks'
import { cn } from '@/utils/cn'

/** Internal variables of the project. A saved name that no longer exists stays visible as its own line. */
export function RestVariableSelect({
  projectId,
  value,
  disabled,
  placeholder,
  ariaLabel,
  className,
  onChange,
}: {
  projectId: string
  value: string
  disabled: boolean
  placeholder: string
  ariaLabel: string
  className?: string
  onChange: (name: string) => void
}) {
  const { t } = useTranslation()
  const variables = useProjectVariables(projectId)
  const names = (variables.data ?? []).map((item) => item.name)
  const missing = value !== '' && !names.includes(value)
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-label={ariaLabel} className={cn('h-8 min-w-0 font-mono text-xs', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="rounded-xl">
        {names.length === 0 && !missing && (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">{t('restApi.auth.noVariables')}</div>
        )}
        {missing && (
          <SelectItem value={value} className="rounded-lg font-mono text-xs">
            {value}
          </SelectItem>
        )}
        {names.map((name) => (
          <SelectItem key={name} value={name} className="rounded-lg font-mono text-xs">
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
