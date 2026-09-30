import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import type { Datasource } from '../datasource.types'
import { useDatasourceUsage, useDeleteDatasource } from '../use-datasources'

interface DeleteConnectionDialogProps {
  datasource: Datasource | null
  onClose: () => void
  onDeleted?: (datasource: Datasource) => void
}

/**
 * Deleting a connection removes it for every project, together with all tags
 * created from it and every widget binding on those tags. The user must type
 * the connection name to confirm.
 */
export function DeleteConnectionDialog({ datasource, onClose, onDeleted }: DeleteConnectionDialogProps) {
  return (
    <AlertDialog open={Boolean(datasource)} onOpenChange={(open) => !open && onClose()}>
      {datasource && (
        <DeleteConnectionContent key={datasource.id} datasource={datasource} onClose={onClose} onDeleted={onDeleted} />
      )}
    </AlertDialog>
  )
}

function DeleteConnectionContent({
  datasource,
  onClose,
  onDeleted,
}: DeleteConnectionDialogProps & { datasource: Datasource }) {
  const [confirmation, setConfirmation] = useState('')
  const usage = useDatasourceUsage(datasource.id)
  const deleteDatasource = useDeleteDatasource()
  const confirmed = confirmation.trim() === datasource.name.trim()
  const projects = usage.data?.projects ?? []
  const running = projects.filter((project) => project.status === 'RUNNING')
  // Typing the name after seeing the published projects is the explicit confirmation.
  const force = projects.some((project) => project.published)

  const remove = async () => {
    try {
      await deleteDatasource.mutateAsync({ id: datasource.id, force })
      toast.success(`Đã xóa kết nối “${datasource.name}”`)
      onDeleted?.(datasource)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể xóa kết nối')
    }
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle className="text-destructive">Xóa kết nối “{datasource.name}”?</AlertDialogTitle>
        <AlertDialogDescription>
          Kết nối bị xóa khỏi mọi project. Toàn bộ biến tạo từ kết nối này và các binding của widget đến những biến đó
          cũng bị xóa. Không thể hoàn tác.
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div className="space-y-3 text-sm">
        {usage.isLoading ? (
          <p className="text-muted-foreground">Đang kiểm tra phạm vi ảnh hưởng…</p>
        ) : usage.isError ? (
          <p className="text-destructive" role="alert">
            {usage.error instanceof Error ? usage.error.message : 'Không thể tải phạm vi ảnh hưởng.'}
          </p>
        ) : usage.data && usage.data.projects.length > 0 ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <p className="font-medium">
              Sẽ xóa {usage.data.tagCount} biến và {usage.data.bindingCount} binding trong {usage.data.projects.length}{' '}
              project:
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
              {usage.data.projects.map((project) => (
                <li key={project.id} className="flex justify-between gap-3">
                  <span className="truncate">
                    {project.name}
                    {project.status === 'RUNNING' ? ' · đang chạy' : project.published ? ' · đã publish' : ''}
                  </span>
                  <span className="shrink-0">
                    {project.tagCount} biến · {project.bindingCount} binding
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-muted-foreground">Chưa có project nào tạo biến từ kết nối này.</p>
        )}
        {running.length > 0 && (
          <p className="text-destructive" role="alert">
            Dừng các project đang chạy trước khi xóa kết nối: {running.map((project) => project.name).join(', ')}.
          </p>
        )}
        {running.length === 0 && force && (
          <p className="text-destructive">
            Có project đã publish dùng kết nối này. Màn hình đã publish sẽ mất binding đến các biến bị xóa.
          </p>
        )}

        <Input
          id="delete-connection-confirm"
          label={
            <>
              Nhập <span className="font-mono font-semibold text-foreground">{datasource.name}</span> để xác nhận
            </>
          }
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="off"
        />
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel disabled={deleteDatasource.isPending}>Hủy</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={!confirmed || deleteDatasource.isPending || usage.isLoading || usage.isError || running.length > 0}
          onClick={() => void remove()}
        >
          {deleteDatasource.isPending ? 'Đang xóa...' : 'Xóa kết nối'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  )
}
