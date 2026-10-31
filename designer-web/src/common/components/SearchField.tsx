import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { cn } from '@/utils/cn'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  inputClassName?: string
  hideLabel?: boolean
}

/** Labelled search input with a clear button, used above lists. */
export function SearchField({
  value,
  onChange,
  placeholder,
  className,
  inputClassName,
  hideLabel = false,
}: SearchFieldProps) {
  const { t } = useTranslation()
  return (
    <div className={cn('relative flex-1 max-w-sm', className)}>
      <Input
        type="text"
        label={hideLabel ? undefined : t('common.searchLabel')}
        aria-label={t('common.searchLabel')}
        startIcon={<Search size={16} className="text-muted-foreground" />}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn('pr-9 h-9 bg-field border-input placeholder:text-muted-foreground text-sm', inputClassName)}
      />
      {value && (
        <SimpleTooltip content={t('common.clearSearch')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onChange('')}
            aria-label={t('common.clearSearch')}
            className={cn(
              'absolute right-1.5 text-muted-foreground hover:text-foreground',
              hideLabel ? 'top-1/2 -translate-y-1/2' : 'bottom-1',
            )}
          >
            <X size={14} />
          </Button>
        </SimpleTooltip>
      )}
    </div>
  )
}
