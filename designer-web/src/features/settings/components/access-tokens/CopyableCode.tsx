import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { copyText } from '../../utils/clipboard'

interface CopyableCodeProps {
  label: string
  value: string
  className?: string
  highlighted?: boolean
}

/** Terminal-style command or config snippet with an animated copy button. */
export function CopyableCode({ label, value, className, highlighted = false }: CopyableCodeProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (await copyText(value)) {
      setCopied(true)
      toast.success(t('settings.accessTokens.copied'))
      window.setTimeout(() => setCopied(false), 1800)
    } else {
      toast.error(t('settings.accessTokens.copyFailed'))
    }
  }

  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-xl border bg-muted/35 transition-colors',
        highlighted ? 'border-primary/40 ring-1 ring-primary/15' : 'border-border',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/50 px-3 py-1.5">
        <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn('h-7 gap-1.5 px-2 text-xs', copied && 'text-emerald-600 dark:text-emerald-400')}
          onClick={() => void copy()}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          {copied ? t('settings.accessTokens.copied') : t('settings.accessTokens.copy')}
        </Button>
      </div>
      <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all px-3.5 py-3 font-mono text-xs leading-5 text-foreground">
        {value}
      </pre>
    </div>
  )
}
