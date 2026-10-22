import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { cn } from '@/utils/cn'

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
        startIcon={<Search size={16} className="text-slate-400" />}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn(
          'pr-9 h-9 bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 placeholder:text-slate-400 text-sm shadow-2xs',
          inputClassName,
        )}
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onChange('')}
          aria-label={t('common.clearSearch')}
          title={t('common.clearSearch')}
          className={cn(
            'absolute right-1.5 text-muted-foreground hover:text-foreground',
            hideLabel ? 'top-1/2 -translate-y-1/2' : 'bottom-1',
          )}
        >
          <X size={14} />
        </Button>
      )}
    </div>
  )
}
