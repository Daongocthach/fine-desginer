import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { copyText } from '../../utils/clipboard'

interface CopyableCodeProps {
  label: string
  value: string
  className?: string
}

/** Command or config snippet with a copy button. */
export function CopyableCode({ label, value, className }: CopyableCodeProps) {
  const { t } = useTranslation()

  const copy = async () => {
    if (await copyText(value)) toast.success(t('settings.accessTokens.copied'))
    else toast.error(t('settings.accessTokens.copyFailed'))
  }

  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => void copy()}>
          <Copy size={14} aria-hidden="true" /> {t('settings.accessTokens.copy')}
        </Button>
      </div>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs leading-5 text-foreground">
        {value}
      </pre>
    </div>
  )
}
