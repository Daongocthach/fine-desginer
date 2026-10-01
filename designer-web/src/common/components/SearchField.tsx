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
}

/** Labelled search input with a clear button, used above lists. */
export function SearchField({ value, onChange, placeholder, className }: SearchFieldProps) {
  const { t } = useTranslation()
  return (
    <div className={cn('relative flex-1 max-w-sm', className)}>
      <Input
        type="text"
        label={t('common.searchLabel')}
        startIcon={<Search size={16} />}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="pr-9"
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onChange('')}
          aria-label={t('common.clearSearch')}
          title={t('common.clearSearch')}
          className="absolute bottom-1 right-1 text-muted-foreground hover:text-foreground"
        >
          <X size={14} />
        </Button>
      )}
    </div>
  )
}
