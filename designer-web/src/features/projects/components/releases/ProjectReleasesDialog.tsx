import { useState } from 'react'
import { Download, History, RotateCcw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorBanner } from '@/common/components/feedback/ErrorBanner'
import { LoadingState } from '@/common/components/feedback/LoadingState'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useActivateRelease,
  useDeleteRelease,
  useExportRelease,
  useProjectReleases,
  useRebuildRelease,
} from '../../hooks/useProjectReleases'
import type { Project, ProjectRelease } from '../../types'
import { isPendingRelease } from '../../utils/release.utils'
import { ProjectRuntimeAddressSection } from '../runtime-port/ProjectRuntimeAddressSection'
import { ReleaseActionsMenu, ReleaseStatusCell } from './ReleaseRowParts'

type Confirm = { kind: 'activate' | 'export' | 'delete'; release: ProjectRelease } | null

/** A release can be deleted when it is not live and its build is not running. */
const canDeleteRelease = (release: ProjectRelease) => !release.active && !isPendingRelease(release.status)

/** Releases of a project with their build status: rollback, build of legacy/failed releases and export. */
export function ProjectReleasesDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(project)} onOpenChange={(open) => !open && onClose()}>
      {project && <ReleasesContent key={project.id} project={project} />}
    </Dialog>
  )
}

function ReleasesContent({ project }: { project: Project }) {
  const { t, i18n } = useTranslation()
  const canManage = project.accessPermission === 'ADMIN'
  const releasesQuery = useProjectReleases(project.id)
  const activate = useActivateRelease(project.id)
  const rebuild = useRebuildRelease(project.id)
  const exportRelease = useExportRelease(project.id, project.code)
  const deleteRelease = useDeleteRelease(project.id)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const releases = releasesQuery.data ?? []
  const busy = activate.isPending || rebuild.isPending || exportRelease.isPending || deleteRelease.isPending
  const date = (value: string | null) => {
    const parts = formatDateParts(value, i18n.language)
    return `${parts.date} ${parts.time}`.trim()
  }

  const runConfirmed = async () => {
    if (!confirm) return
    const { kind, release } = confirm
    try {
      if (kind === 'activate') {
        await activate.mutateAsync(release.id)
        toast.success(t('projects.toast.activated', { version: release.version }))
      } else if (kind === 'delete') {
        await deleteRelease.mutateAsync(release.id)
        toast.success(t('projects.toast.releaseDeleted', { version: release.version }))
      } else {
        await exportRelease.mutateAsync(release)
        toast.success(t('projects.toast.exported', { version: release.version }))
      }
    } catch (error) {
      const fallback =
        kind === 'activate'
          ? t('projects.toast.activateFailed')
          : kind === 'delete'
            ? t('projects.toast.releaseDeleteFailed')
            : t('projects.toast.exportFailed')
      toast.error(getErrorMessage(error, fallback))
    } finally {
      setConfirm(null)
    }
  }
  const runRebuild = async (release: ProjectRelease) => {
    try {
      await rebuild.mutateAsync(release.id)
      toast.info(t('projects.toast.rebuildQueued', { version: release.version }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.toast.rebuildFailed')))
    }
  }

  return (
    <DialogContent aria-describedby={undefined} className="max-w-3xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <History size={16} aria-hidden="true" />
          {t('projects.releases.title')}
        </DialogTitle>
      </DialogHeader>

      <ProjectRuntimeAddressSection project={project} />

      {releasesQuery.isError && (
        <ErrorBanner message={getErrorMessage(releasesQuery.error, t('projects.releases.loadError'))} />
      )}
      {!canManage && <p className="text-xs text-muted-foreground">{t('projects.releases.adminOnly')}</p>}
      {releasesQuery.isLoading ? (
        <LoadingState message={t('projects.releases.loading')} />
      ) : releases.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{t('projects.releases.empty')}</p>
          <p className="mt-1">{t('projects.releases.emptyHint')}</p>
        </div>
      ) : (
        <>
          {!releases.some((release) => release.exportable) && (
            <p className="text-xs text-warning">{t('projects.releases.noExportable')}</p>
          )}
          <Table wrapperClassName="max-h-[55vh]" className="table-fixed">
            <TableHeader className="bg-primary/10">
              <TableRow>
                <TableHead className="w-[34%] px-3">{t('projects.releases.version')}</TableHead>
                <TableHead className="w-[22%] px-3">{t('projects.releases.createdAt')}</TableHead>
                <TableHead className="px-3">{t('projects.releases.status')}</TableHead>
                <TableHead className="w-12 px-3">
                  <span className="sr-only">{t('projects.releases.actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {releases.map((release) => (
                <TableRow key={release.id}>
                  <TableCell className="px-3 py-2 align-top break-words">
                    <span className="font-mono text-sm">{release.version}</span>
                  </TableCell>
                  <TableCell className="px-3 py-2 align-top text-xs text-muted-foreground">
                    {date(release.createdAt)}
                  </TableCell>
                  <TableCell className="px-3 py-2 align-top break-words">
                    <ReleaseStatusCell release={release} />
                  </TableCell>
                  <TableCell className="px-3 py-2 align-top text-right">
                    {canManage && (
                      <ReleaseActionsMenu
                        release={release}
                        disabled={busy}
                        onActivate={() => setConfirm({ kind: 'activate', release })}
                        onRebuild={() => void runRebuild(release)}
                        onExport={() => setConfirm({ kind: 'export', release })}
                        onDelete={() => setConfirm({ kind: 'delete', release })}
                        canDelete={canDeleteRelease(release)}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === 'export'
                ? t('projects.releases.exportTitle', { version: confirm.release.version })
                : confirm?.kind === 'delete'
                  ? t('projects.releases.deleteTitle', { version: confirm.release.version })
                  : t('projects.releases.activateTitle', { version: confirm?.release.version ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'export'
                ? t('projects.releases.exportDescription', {
                    version: confirm.release.version,
                    date: date(confirm.release.createdAt),
                  })
                : confirm?.kind === 'delete'
                  ? t('projects.releases.deleteDescription', {
                      version: confirm.release.version,
                      date: date(confirm.release.createdAt),
                    })
                  : t('projects.releases.activateDescription', { version: confirm?.release.version ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={
                confirm?.kind === 'delete'
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
              onClick={(event) => {
                event.preventDefault()
                void runConfirmed()
              }}
            >
              {confirm?.kind === 'export' ? (
                <Download size={16} aria-hidden="true" />
              ) : confirm?.kind === 'delete' ? (
                <Trash2 size={16} aria-hidden="true" />
              ) : (
                <RotateCcw size={16} aria-hidden="true" />
              )}
              {confirm?.kind === 'export'
                ? t('projects.releases.export')
                : confirm?.kind === 'delete'
                  ? t('projects.releases.delete')
                  : t('projects.releases.activate')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  )
}
