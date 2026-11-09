import { useState } from 'react'
import { Download, Hammer, History, RotateCcw } from 'lucide-react'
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
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useActivateRelease,
  useExportRelease,
  useProjectReleases,
  useRebuildRelease,
} from '../../hooks/useProjectReleases'
import type { Project, ProjectRelease } from '../../types'
import { isServableRelease } from '../../utils/release.utils'
import { ProjectRuntimeAddressSection } from '../runtime-port/ProjectRuntimeAddressSection'
import { ReleaseStatusBadge } from './ReleaseStatusBadge'

type Confirm = { kind: 'activate' | 'export'; release: ProjectRelease } | null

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
  const [confirm, setConfirm] = useState<Confirm>(null)
  const releases = releasesQuery.data ?? []
  const busy = activate.isPending || rebuild.isPending || exportRelease.isPending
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
      } else {
        await exportRelease.mutateAsync(release)
        toast.success(t('projects.toast.exported', { version: release.version }))
      }
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          kind === 'activate' ? t('projects.toast.activateFailed') : t('projects.toast.exportFailed'),
        ),
      )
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
    <DialogContent className="max-w-3xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <History size={18} aria-hidden="true" />
          {t('projects.releases.title')}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {t('projects.releases.description', { name: project.name })}
        </DialogDescription>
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
          <div className="max-h-[55vh] overflow-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('projects.releases.version')}</TableHead>
                  <TableHead>{t('projects.releases.createdAt')}</TableHead>
                  <TableHead>{t('projects.releases.status')}</TableHead>
                  <TableHead className="text-right">{t('projects.releases.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {releases.map((release) => (
                  <TableRow key={release.id}>
                    <TableCell className="align-top">
                      <div className="flex items-center gap-2 font-mono text-sm">
                        {release.version}
                        {release.active && (
                          <Badge variant="active" size="sm" shape="pill">
                            {t('projects.releases.active')}
                          </Badge>
                        )}
                      </div>
                      {release.note && <p className="mt-0.5 text-xs text-muted-foreground">{release.note}</p>}
                      {release.runtimeVersion && (
                        <p className="mt-0.5 text-2xs text-muted-foreground">
                          {t('projects.releases.runtimeVersion', { version: release.runtimeVersion })}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">{date(release.createdAt)}</TableCell>
                    <TableCell className="align-top">
                      <ReleaseStatusBadge status={release.status} />
                      {release.status === 'FAILED' && release.buildError && (
                        <p className="mt-1 max-w-[16rem] break-words text-2xs text-destructive">{release.buildError}</p>
                      )}
                      {release.status === 'LEGACY' && (
                        <p className="mt-1 max-w-[16rem] text-2xs text-muted-foreground">
                          {t('projects.releases.legacyHint')}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      {canManage && (
                        <div className="flex justify-end gap-1.5">
                          {!release.active && isServableRelease(release) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              disabled={busy}
                              aria-label={t('projects.releases.activateNamed', { version: release.version })}
                              onClick={() => setConfirm({ kind: 'activate', release })}
                            >
                              <RotateCcw size={14} aria-hidden="true" />
                              {t('projects.releases.activate')}
                            </Button>
                          )}
                          {(release.status === 'LEGACY' || release.status === 'FAILED') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              disabled={busy}
                              aria-label={t('projects.releases.rebuildNamed', { version: release.version })}
                              onClick={() => void runRebuild(release)}
                            >
                              <Hammer size={14} aria-hidden="true" />
                              {t('projects.releases.rebuild')}
                            </Button>
                          )}
                          {release.exportable && (
                            <Button
                              type="button"
                              size="sm"
                              className="gap-1.5"
                              disabled={busy}
                              aria-label={t('projects.releases.exportNamed', { version: release.version })}
                              onClick={() => setConfirm({ kind: 'export', release })}
                            >
                              <Download size={14} aria-hidden="true" />
                              {t('projects.releases.export')}
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === 'export'
                ? t('projects.releases.exportTitle', { version: confirm.release.version })
                : t('projects.releases.activateTitle', { version: confirm?.release.version ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'export'
                ? t('projects.releases.exportDescription', {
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
              onClick={(event) => {
                event.preventDefault()
                void runConfirmed()
              }}
            >
              {confirm?.kind === 'export' ? t('projects.releases.export') : t('projects.releases.activate')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  )
}
