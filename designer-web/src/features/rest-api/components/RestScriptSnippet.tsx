import { useTranslation } from 'react-i18next'
import { RestCopyButton } from './RestCopyButton'

/** The script line that calls this function, with copy. */
export function RestScriptSnippet({ snippet }: { snippet: string }) {
  const { t } = useTranslation()
  return (
    <section className="mt-6 space-y-2 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-foreground">{t('restApi.snippetTitle')}</h3>
        <RestCopyButton text={snippet} />
      </div>
      <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-5 text-foreground">
        {snippet}
      </pre>
    </section>
  )
}
