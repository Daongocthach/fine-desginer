import { useTranslation } from 'react-i18next'
import { Copy } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { copyText } from '@/features/settings/utils/clipboard'

/** Copies a text to the clipboard, with a toast for the result. */
export function RestCopyButton({ text, className }: { text: string; className?: string }) {
  const { t } = useTranslation()
  const copy = async () => {
    if (await copyText(text)) toast.success(t('restApi.copied'))
    else toast.error(t('errors.generic'))
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={cn('gap-1.5 text-muted-foreground hover:text-foreground', className)}
      onClick={() => void copy()}
    >
      <Copy className="size-3.5" aria-hidden="true" />
      {t('restApi.copy')}
    </Button>
  )
}
