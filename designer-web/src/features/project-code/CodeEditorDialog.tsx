import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCodeMutations } from './use-project-code'
import type { CodeAsset } from './code.types'

export default function CodeEditorDialog({
  projectId,
  asset,
  kind,
  onClose,
  canEdit = true,
}: {
  projectId: string
  asset?: CodeAsset
  kind: CodeAsset['kind']
  onClose: () => void
  canEdit?: boolean
}) {
  const [baseRevision] = useState(asset?.revision)
  const [name, setName] = useState(asset?.name ?? (kind === 'HTML' ? 'card.html' : 'actions.js'))
  const [source, setSource] = useState(
    asset?.source ??
      (kind === 'HTML'
        ? '<style>body { margin: 0; font-family: sans-serif; padding: 16px; }</style>\n<h3>HTML widget</h3>\n<p data-value="value">Chưa có dữ liệu</p>'
        : 'export function main(ctx) {\n  ctx.setText("Đã chạy: " + ctx.event.type);\n}\n'),
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)
  const { save, remove } = useCodeMutations(projectId)
  const pending = save.isPending || remove.isPending
  const dirty = name !== asset?.name || source !== asset?.source
  function close() {
    if (!pending && (!dirty || window.confirm('Bỏ các thay đổi code chưa lưu?'))) onClose()
  }
  async function persist() {
    try {
      await save.mutateAsync({ id: asset?.id, revision: baseRevision, kind, name, source })
      onClose()
    } catch {
      /* Mutation error is displayed below. */
    }
  }
  const error = save.error ?? remove.error
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {asset ? 'Quản lý code' : 'Tạo code'} · {kind}
          </DialogTitle>
          <DialogDescription>Code dùng chung trong dự án. Widget liên kết bằng ID.</DialogDescription>
        </DialogHeader>
        <Label htmlFor="code-name">Tên file</Label>
        <Input
          id="code-name"
          value={name}
          maxLength={150}
          onChange={(e) => setName(e.target.value)}
          disabled={!canEdit || pending}
        />
        <Label htmlFor="code-source">{kind === 'HTML' ? 'HTML / CSS' : 'JavaScript module'}</Label>
        <Textarea
          id="code-source"
          className="min-h-72 font-mono text-sm select-text"
          value={source}
          maxLength={100000}
          onChange={(e) => setSource(e.target.value)}
          disabled={!canEdit || pending}
          spellCheck={false}
        />
        <p className="text-xs text-muted-foreground">
          {kind === 'HTML'
            ? 'Dùng data-value="value" để hiển thị thuộc tính binding. JavaScript gắn riêng qua mục Script của widget.'
            : 'Khai báo export function tenHam(ctx) hoặc export async function tenHam(ctx). API: ctx.values, ctx.event, ctx.setText(text), ctx.navigate(screenId). Không truy cập trực tiếp API hay ghi tag.'}
        </p>
        {!!asset?.usages.length && (
          <div className="rounded-md border p-3 text-sm">
            <strong>Widget sử dụng ({asset.usages.length})</strong>
            <ul>
              {asset.usages.map((u) => (
                <li key={u.widgetId}>
                  {u.screenName} / {u.widgetName}
                </li>
              ))}
            </ul>
            <p>Sửa code sẽ áp dụng cho các widget này khi tải lại preview.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        )}
        {confirmSave && (
          <p role="alert" className="text-sm">
            Lưu thay đổi cho tất cả widget đang liên kết?
          </p>
        )}
        {confirmDelete && (
          <p role="alert" className="text-sm">
            Xóa vĩnh viễn file code này?
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {asset && canEdit && (
            <Button
              variant="destructive"
              disabled={pending || !!asset.usages.length}
              onClick={async () => {
                if (!confirmDelete) {
                  setConfirmDelete(true)
                  return
                }
                try {
                  await remove.mutateAsync(asset.id)
                  onClose()
                } catch {
                  /* Shown above. */
                }
              }}
            >
              {confirmDelete ? 'Xác nhận xóa' : 'Xóa'}
            </Button>
          )}
          <Button variant="outline" disabled={pending} onClick={close}>
            Đóng
          </Button>
          {canEdit && (
            <Button
              disabled={pending || !name.trim() || !dirty}
              onClick={() => {
                if (asset?.usages.length && !confirmSave) {
                  setConfirmSave(true)
                  return
                }
                void persist()
              }}
            >
              {pending ? 'Đang lưu…' : confirmSave ? 'Xác nhận lưu' : 'Lưu code'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
