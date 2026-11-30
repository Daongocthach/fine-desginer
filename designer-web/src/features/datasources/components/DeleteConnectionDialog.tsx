import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useDeleteDatasource } from '../hooks/useDatasourceMutations'
import { useDatasourceUsage } from '../hooks/useDatasources'
import type { Datasource, DatasourceUsage } from '../types'

interface DeleteConnectionDialogProps {
  /** Project owning the connection. */
  projectId: string
  datasource: Datasource | null
  onClose: () => void
  onDeleted?: (datasource: Datasource) => void
}

/**
 * Deleting a connection removes it from its project, together with all tags
 * created from it and every widget binding on those tags. The user must type
 * the connection name to confirm.
 */
export function DeleteConnectionDialog({ projectId, datasource, onClose, onDeleted }: DeleteConnectionDialogProps) {
  return (
    <AlertDialog open={Boolean(datasource)} onOpenChange={(open) => !open && onClose()}>
      {datasource && (
        <DeleteConnectionContent
          key={datasource.id}
          projectId={projectId}
          datasource={datasource}
          onClose={onClose}
          onDeleted={onDeleted}
        />
      )}
    </AlertDialog>
  )
}

function UsageSummary({ usage }: { usage: DatasourceUsage }) {
  const { t } = useTranslation()
  if (usage.projects.length === 0) {
    return <p className="text-muted-foreground">{t('connections.delete.noUsage')}</p>
  }
  return (
    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
      <p className="font-medium">
        {t('connections.delete.usageSummary', {
          tags: usage.tagCount,
          bindings: usage.bindingCount,
          projects: usage.projects.length,
        })}
      </p>
      <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
        {usage.projects.map((project) => (
          <li key={project.id} className="flex justify-between gap-3">
            <span className="truncate">
              {project.name}
              {project.status === 'RUNNING'
                ? ` · ${t('connections.delete.running')}`
                : project.published
                  ? ` · ${t('connections.delete.published')}`
                  : ''}
            </span>
            <span className="shrink-0">
              {t('connections.delete.projectUsage', { tags: project.tagCount, bindings: project.bindingCount })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DeleteConnectionContent({
  projectId,
  datasource,
  onClose,
  onDeleted,
}: DeleteConnectionDialogProps & { datasource: Datasource }) {
  const { t } = useTranslation()
  const [confirmation, setConfirmation] = useState('')
  const usage = useDatasourceUsage(projectId, datasource.id)
  const deleteDatasource = useDeleteDatasource(projectId)
  const confirmed = confirmation.trim() === datasource.name.trim()
  const projects = usage.data?.projects ?? []
  const running = projects.filter((project) => project.status === 'RUNNING')
  // Typing the name after seeing the published projects is the explicit confirmation.
  const force = projects.some((project) => project.published)

  const remove = async () => {
    try {
      await deleteDatasource.mutateAsync({ id: datasource.id, force })
    } catch (error) {
      toast.error(getErrorMessage(error, t('connections.toast.deleteFailed')))
      return
    }
    toast.success(t('connections.toast.deleted', { name: datasource.name }))
    onDeleted?.(datasource)
    onClose()
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle className="text-destructive">
          {t('connections.delete.title', { name: datasource.name })}
        </AlertDialogTitle>
        <AlertDialogDescription>{t('connections.delete.description')}</AlertDialogDescription>
      </AlertDialogHeader>

      <div className="space-y-3 text-sm">
        {usage.isLoading ? (
          <p className="text-muted-foreground" role="status">
            {t('connections.delete.checkingUsage')}
          </p>
        ) : usage.isError ? (
          <p className="text-destructive" role="alert">
            {getErrorMessage(usage.error, t('connections.delete.usageError'))}
          </p>
        ) : usage.data ? (
          <UsageSummary usage={usage.data} />
        ) : null}
        {running.length > 0 && (
          <p className="text-destructive" role="alert">
            {t('connections.delete.stopRunningFirst', { projects: running.map((project) => project.name).join(', ') })}
          </p>
        )}
        {running.length === 0 && force && (
          <p className="text-destructive">{t('connections.delete.publishedWarning')}</p>
        )}

        <Input
          id="delete-connection-confirm"
          label={
            <Trans
              i18nKey="connections.delete.confirmLabel"
              values={{ name: datasource.name }}
              components={{ name: <span className="font-mono font-semibold text-foreground" /> }}
            />
          }
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="off"
        />
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel disabled={deleteDatasource.isPending}>{t('common.cancel')}</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={!confirmed || deleteDatasource.isPending || usage.isLoading || usage.isError || running.length > 0}
          onClick={() => void remove()}
        >
          <Trash2 size={16} aria-hidden="true" />
          {deleteDatasource.isPending ? t('common.deleting') : t('connections.delete.confirm')}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  )
}
