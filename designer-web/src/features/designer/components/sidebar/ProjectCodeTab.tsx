import { useState, lazy, Suspense } from 'react'
import { Code2, FileCode2, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useProject } from '@/features/projects/use-projects'
import { useProjectCode } from '@/features/project-code/use-project-code'
import type { CodeAsset } from '@/features/project-code/code.types'

const CodeEditorDialog = lazy(() => import('@/features/project-code/CodeEditorDialog'))

export default function ProjectCodeTab({
  projectId,
  openAssetId,
  onCloseAsset,
}: {
  projectId: string
  openAssetId?: string
  onCloseAsset?: () => void
}) {
  const query = useProjectCode(projectId)
  const project = useProject(projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CodeAsset>()
  const [newKind, setNewKind] = useState<CodeAsset['kind']>()
  const requested = query.data?.find((asset) => asset.id === openAssetId)
  const asset = requested ?? query.data?.find((item) => item.id === selected?.id) ?? selected
  function close() {
    setSelected(undefined)
    setNewKind(undefined)
    onCloseAsset?.()
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-background p-3 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-foreground">
      <h3 className="flex items-center gap-2 font-semibold">
        <Code2 size={16} /> Quản lý mã
      </h3>
      <Input
        aria-label="Tìm tập tin mã"
        placeholder="Tìm HTML / mã kịch bản…"
        startIcon={<Search size={14} />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-8 pl-8 text-xs"
      />
      {query.isPending && <p role="status">Đang tải mã…</p>}
      {query.error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <p>{query.error.message}</p>
          <Button variant="outline" size="xs" className="mt-2" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {openAssetId && query.data && !requested && (
        <p
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          Không tìm thấy mã liên kết.
        </p>
      )}
      {(['HTML', 'SCRIPT'] as const).map((kind) => (
        <section key={kind} className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold">{kind}</h4>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Thêm ${kind}`}
              disabled={!canEdit}
              onClick={() => {
                onCloseAsset?.()
                setSelected(undefined)
                setNewKind(kind)
              }}
            >
              <Plus size={16} />
            </Button>
          </div>
          {query.data
            ?.filter((item) => item.kind === kind && item.name.toLowerCase().includes(search.toLowerCase()))
            .map((item) => (
              <Button
                key={item.id}
                variant="outline"
                className="w-full justify-start"
                onClick={() => {
                  onCloseAsset?.()
                  setNewKind(undefined)
                  setSelected(item)
                }}
              >
                <FileCode2 size={14} />
                <span className="truncate">{item.name}</span>
              </Button>
            ))}
          {query.data && !query.data.some((item) => item.kind === kind) && (
            <p className="text-xs text-muted-foreground">Chưa có file. Nhấn + để tạo.</p>
          )}
        </section>
      ))}
      {(asset || newKind) && (
        <Suspense fallback={null}>
          <CodeEditorDialog
            key={asset?.id ?? newKind}
            projectId={projectId}
            asset={asset}
            kind={asset?.kind ?? newKind!}
            onClose={close}
            canEdit={canEdit}
          />
        </Suspense>
      )}
    </div>
  )
}
