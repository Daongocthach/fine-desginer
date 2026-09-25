import type { AgentProposal } from '@/api/designer-agent.api'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import { normalizeWidget, type DesignerScreen } from '../designer.types'

export default function AgentProposalDialog({
  proposal,
  screen,
  stale,
  applying,
  onApply,
  onClose,
}: {
  proposal: AgentProposal
  screen: DesignerScreen
  stale: boolean
  applying: boolean
  onApply: () => void
  onClose: () => void
}) {
  const design = proposal.normalizedProposal.design
  const next = design.widgets.map((widget) =>
    normalizeWidget({
      ...widget,
      bindings: widget.bindings?.map((binding) => ({ ...binding })),
      actions: widget.actions?.map((action) => ({ ...action })),
    }),
  )
  const added = proposal.operations.filter((operation) => operation.type === 'ADD_WIDGET').length
  const updated = proposal.operations.filter((operation) => operation.type === 'UPDATE_WIDGET').length
  const removed = proposal.operations.filter((operation) => operation.type === 'REMOVE_WIDGET').length
  const screenUpdated = proposal.operations.some((operation) => operation.type === 'UPDATE_SCREEN')
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-5xl flex-col rounded-md">
        <DialogHeader>
          <DialogTitle>Xem trước đề xuất AI</DialogTitle>
          <DialogDescription>{proposal.normalizedProposal.assistantMessage}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">
          {proposal.operations.length} thao tác · Thêm {added} · Sửa {updated} · Xóa {removed}
          {screenUpdated ? ' · Cập nhật màn hình' : ''} · Model: {proposal.model}
        </p>
        <div className="min-h-40 flex-1 overflow-auto rounded-md border border-border bg-muted p-3">
          <div
            className="relative overflow-hidden"
            style={{
              width: screen.width,
              height: screen.height,
              background: design.screen?.background ?? screen.background ?? '#ffffff',
              zoom: Math.min(1, 800 / screen.width),
            }}
          >
            {next.map((widget) => (
              <div
                key={widget.id}
                className="pointer-events-none absolute"
                style={{
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  zIndex: widget.zIndex,
                  transform: `rotate(${widget.rotation}deg)`,
                }}
              >
                <WidgetRenderer widget={widget} projectId={screen.projectId} />
              </div>
            ))}
          </div>
        </div>
        {proposal.warnings.length > 0 && (
          <ul className="max-h-24 overflow-auto text-xs text-amber-700 dark:text-amber-300">
            {proposal.warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        )}
        {stale && (
          <p role="alert" className="text-sm text-destructive">
            Canvas đã thay đổi từ lúc gửi yêu cầu. Gửi lại yêu cầu để tránh ghi đè thay đổi mới.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Các thao tác đã được backend kiểm tra và chỉ được áp dụng nếu phiên bản thiết kế còn khớp. Có thể Undo trong
          Designer.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button disabled={stale || applying || proposal.operations.length === 0} onClick={onApply}>
            {applying ? 'Đang áp dụng…' : `Áp dụng ${proposal.operations.length} thao tác`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
