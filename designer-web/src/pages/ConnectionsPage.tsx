import { useMemo, useState } from 'react'
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConnectionFormDialog } from '@/features/datasources/components/ConnectionFormDialog'
import {
  CONNECTION_PROTOCOLS,
  connectionEndpoint,
  type ConnectionProtocol,
} from '@/features/datasources/connection-protocols'
import { DeleteConnectionDialog } from '@/features/datasources/components/DeleteConnectionDialog'
import type { Datasource } from '@/features/datasources/datasource.types'
import { useDatasourceConnectionStatuses, useDatasources } from '@/features/datasources/use-datasources'
import DashboardLayout from '../layouts/DashboardLayout'

/** System page for global connections shared by every project. */
export default function ConnectionsPage() {
  const { t } = useTranslation()
  const datasourcesQuery = useDatasources()
  const datasources = useMemo(() => datasourcesQuery.data ?? [], [datasourcesQuery.data])
  const statusesQuery = useDatasourceConnectionStatuses(datasources.map(({ id }) => id))
  const [search, setSearch] = useState('')
  const [formState, setFormState] = useState<{ datasource: Datasource | null } | null>(null)
  const [deleting, setDeleting] = useState<Datasource | null>(null)

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return datasources
    return datasources.filter(
      (datasource) =>
        datasource.name.toLowerCase().includes(query) ||
        (connectionEndpoint(datasource) ?? '').toLowerCase().includes(query),
    )
  }, [datasources, search])

  const statusBadge = (datasource: Datasource) => {
    const status = statusesQuery.data?.[datasource.id]
    if (!status || !status.supported) return <Badge variant="offline">Chưa xác định</Badge>
    return status.connected ? (
      <Badge variant="active">Đã kết nối</Badge>
    ) : (
      <Badge variant="destructive">Mất kết nối</Badge>
    )
  }

  return (
    <DashboardLayout
      title={t('nav.connections')}
      breadcrumb={t('nav.connections')}
      action={
        <Button size="sm" onClick={() => setFormState({ datasource: null })}>
          <Plus size={15} /> Thêm kết nối
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Kết nối dùng chung cho mọi project. Server giữ một phiên kết nối cho mỗi kết nối; các project chỉ tạo biến từ
          đó. Xóa kết nối sẽ xóa toàn bộ biến và binding tạo từ kết nối trong mọi project.
        </p>

        <div className="flex items-center gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm theo tên hoặc endpoint…"
            aria-label="Tìm kết nối"
            className="max-w-sm"
          />
          <Button
            variant="outline"
            size="icon"
            onClick={() => void Promise.all([datasourcesQuery.refetch(), statusesQuery.refetch()])}
            disabled={datasourcesQuery.isFetching}
            aria-label="Làm mới danh sách kết nối"
            title="Làm mới"
          >
            <RefreshCw size={15} className={datasourcesQuery.isFetching ? 'animate-spin' : undefined} />
          </Button>
        </div>

        {datasourcesQuery.isError && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {datasourcesQuery.error instanceof Error ? datasourcesQuery.error.message : 'Không thể tải kết nối.'}
          </p>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-card">
          {datasourcesQuery.isLoading ? (
            <p className="p-6 text-sm text-muted-foreground">Đang tải kết nối…</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              {search ? 'Không có kết nối phù hợp.' : 'Chưa có kết nối nào.'}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead>Tên</TableHead>
                  <TableHead>Giao thức</TableHead>
                  <TableHead>Endpoint</TableHead>
                  <TableHead className="text-right">Project</TableHead>
                  <TableHead className="text-right">Biến</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="w-24 text-right">
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((datasource) => (
                  <TableRow key={datasource.id}>
                    <TableCell className="font-medium">{datasource.name}</TableCell>
                    <TableCell>
                      {CONNECTION_PROTOCOLS[datasource.type.toUpperCase() as ConnectionProtocol]?.label ??
                        datasource.type}
                    </TableCell>
                    <TableCell className="max-w-72 truncate font-mono text-xs text-muted-foreground">
                      {connectionEndpoint(datasource) ?? '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{datasource.projectCount ?? 0}</TableCell>
                    <TableCell className="text-right tabular-nums">{datasource._count?.tags ?? 0}</TableCell>
                    <TableCell>{statusBadge(datasource)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setFormState({ datasource })}
                          aria-label={`Sửa kết nối ${datasource.name}`}
                          title="Sửa"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting(datasource)}
                          aria-label={`Xóa kết nối ${datasource.name}`}
                          title="Xóa"
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <ConnectionFormDialog
        open={Boolean(formState)}
        protocolSelectable
        datasource={formState?.datasource}
        existing={datasources}
        onClose={() => setFormState(null)}
      />
      <DeleteConnectionDialog datasource={deleting} onClose={() => setDeleting(null)} />
    </DashboardLayout>
  )
}
