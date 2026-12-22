import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { getErrorMessage } from '@/services/api'

type TagListStatusProps =
  | { kind: 'error'; error: unknown; onRetry: () => void }
  | { kind: 'loading' }
  | { kind: 'empty'; search: string; filtered: boolean }

/** What the variable list shows instead of rows: a load error, the first load, or no match. */
export function TagListStatus(props: TagListStatusProps) {
  const { t } = useTranslation()
  if (props.kind === 'error') {
    return (
      <div className="space-y-3 px-4 py-12 text-center" role="alert">
        <p className="text-xs font-medium text-destructive">
          {getErrorMessage(props.error, t('designer.dataTab.loadError'))}
        </p>
        <Button variant="outline" size="sm" onClick={props.onRetry}>
          {t('designer.dataTab.refresh')}
        </Button>
      </div>
    )
  }
  if (props.kind === 'loading') {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground" role="status">
        <Spinner className="size-3.5" />
        {t('designer.dataTab.loadingTags')}
      </div>
    )
  }
  const { search, filtered } = props
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-xs font-medium text-foreground">
        {search
          ? t('designer.dataTab.noMatch', { search })
          : filtered
            ? t('designer.dataTab.noMatchFilter')
            : t('designer.dataTab.empty')}
      </p>
      <p className="mx-auto mt-1 max-w-xs text-2xs text-muted-foreground">
        {search || filtered ? t('designer.sidebar.clearFilter') : t('designer.dataTab.selectHint')}
      </p>
    </div>
  )
}
