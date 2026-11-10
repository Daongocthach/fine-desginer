import { useTranslation } from 'react-i18next'
import { Copy } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'

/** The script line that calls this function, with copy. */
export function RestScriptSnippet({ snippet }: { snippet: string }) {
  const { t } = useTranslation()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet)
      toast.success(t('restApi.copied'))
    } catch {
      toast.error(t('errors.generic'))
    }
  }
  return (
    <section className="mt-4 space-y-2 border-t border-border pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">{t('restApi.snippetTitle')}</h3>
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => void copy()}>
          <Copy className="size-3.5" aria-hidden="true" />
          {t('restApi.copy')}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-lg border border-border bg-muted p-2 font-mono text-xs text-foreground">
        {snippet}
      </pre>
    </section>
  )
}
