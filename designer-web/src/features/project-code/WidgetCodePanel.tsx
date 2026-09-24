import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DesignerWidget, WidgetConfig } from '@/features/designer/designer.types'
import { useProjectCode } from './use-project-code'
import { scriptFunctions } from './code.types'

export default function WidgetCodePanel({
  projectId,
  widget,
  onChange,
  onOpenCode,
}: {
  projectId?: string
  widget: DesignerWidget
  onChange: (patch: WidgetConfig) => void
  onOpenCode?: (id?: string) => void
}) {
  const query = useProjectCode(projectId)
  const config = widget.config
  const script = query.data?.find((item) => item.id === config.scriptAssetId)
  const functionName = typeof config.scriptFunction === 'string' ? config.scriptFunction : ''
  return (
    <section className="space-y-3 rounded-md border border-border p-3">
      <h3 className="font-semibold">HTML & Script</h3>
      {query.error && (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      )}
      {(['HTML', 'SCRIPT'] as const).map((kind) => {
        const field = kind === 'HTML' ? 'htmlAssetId' : 'scriptAssetId'
        const id = typeof config[field] === 'string' ? (config[field] as string) : ''
        const missing = !!id && !!query.data && !query.data.some((item) => item.id === id && item.kind === kind)
        return (
          <div className="space-y-1.5" key={kind}>
            <Label htmlFor={`widget-${field}`}>{kind === 'HTML' ? 'Mẫu HTML' : 'Script'}</Label>
            <Select
              value={id || '__none'}
              disabled={!query.data}
              onValueChange={(value) =>
                onChange({
                  [field]: value === '__none' ? null : value,
                  ...(kind === 'SCRIPT' ? { scriptFunction: '', scriptEvent: 'onClick' } : {}),
                })
              }
            >
              <SelectTrigger id={`widget-${field}`}>
                <SelectValue placeholder="Chọn code" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Không liên kết</SelectItem>
                {missing && <SelectItem value={id}>Code không tồn tại</SelectItem>}
                {query.data
                  ?.filter((item) => item.kind === kind)
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {missing && (
              <p role="alert" className="text-destructive">
                Liên kết bị thiếu. Chọn lại code.
              </p>
            )}
            <Button variant="link" disabled={!onOpenCode} onClick={() => onOpenCode?.(id || undefined)}>
              {id ? 'Mở code liên kết' : 'Mở Quản lý code'}
            </Button>
          </div>
        )
      })}
      {script && (
        <>
          <Label htmlFor="widget-script-function">Hàm thực thi</Label>
          <Input
            id="widget-script-function"
            list="widget-script-functions"
            value={functionName}
            placeholder="main"
            onChange={(e) => onChange({ scriptFunction: e.target.value })}
          />
          <datalist id="widget-script-functions">
            {scriptFunctions(script.source).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <Label htmlFor="widget-script-event">Sự kiện</Label>
          <Select
            value={typeof config.scriptEvent === 'string' ? config.scriptEvent : 'onClick'}
            onValueChange={(value) => onChange({ scriptEvent: value })}
          >
            <SelectTrigger id="widget-script-event">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['onLoad', 'onClick', 'onChange'].map((event) => (
                <SelectItem key={event} value={event}>
                  {event}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground">
            Script chạy trong preview. onChange chạy khi giá trị binding hoặc input thay đổi.
          </p>
        </>
      )}
    </section>
  )
}
