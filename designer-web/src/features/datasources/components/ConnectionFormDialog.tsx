import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import { CONNECTION_PROTOCOLS, connectionEndpoint, type ConnectionProtocol } from '../connection-protocols'
import type { Datasource } from '../datasource.types'
import { useCreateDatasource, useUpdateDatasource } from '../use-datasources'

function normalizeName(value: string) {
  return value.normalize('NFKC').trim().toLowerCase()
}

function normalizeEndpoint(value: string) {
  const endpoint = value.trim()
  try {
    const parsed = new URL(endpoint)
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return endpoint.replace(/\/+$/, '').toLowerCase()
  }
}

interface ConnectionFormDialogProps {
  open: boolean
  /** Protocol preselected for a new connection. */
  protocol?: ConnectionProtocol
  /** Allow choosing the protocol when creating. */
  protocolSelectable?: boolean
  /** Connection being edited; omit to create. */
  datasource?: Datasource | null
  /** Every existing global connection, used for duplicate checks. */
  existing: Datasource[]
  onClose: () => void
}

/** Creates or edits a global connection. Names and endpoints are unique system-wide. */
export function ConnectionFormDialog({ open, onClose, ...props }: ConnectionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ConnectionForm key={props.datasource?.id ?? props.protocol ?? 'new'} onClose={onClose} {...props} />}
    </Dialog>
  )
}

function ConnectionForm({
  protocol: initialProtocol = 'OPC_UA',
  protocolSelectable = false,
  datasource,
  existing,
  onClose,
}: Omit<ConnectionFormDialogProps, 'open'>) {
  const editing = Boolean(datasource)
  const [protocol, setProtocol] = useState<ConnectionProtocol>(
    (datasource?.type.toUpperCase() as ConnectionProtocol | undefined) ?? initialProtocol,
  )
  const [name, setName] = useState(datasource?.name ?? CONNECTION_PROTOCOLS[initialProtocol].name)
  const [endpoint, setEndpoint] = useState(
    datasource ? (connectionEndpoint(datasource) ?? '') : CONNECTION_PROTOCOLS[initialProtocol].endpoint,
  )
  const createDatasource = useCreateDatasource()
  const updateDatasource = useUpdateDatasource()
  const pending = createDatasource.isPending || updateDatasource.isPending
  const others = useMemo(() => existing.filter((item) => item.id !== datasource?.id), [datasource?.id, existing])
  const duplicateName = Boolean(name.trim() && others.some((item) => normalizeName(item.name) === normalizeName(name)))
  const duplicateEndpoint = Boolean(
    endpoint.trim() &&
    others.some((item) => {
      const configured = connectionEndpoint(item)
      return configured !== undefined && normalizeEndpoint(configured) === normalizeEndpoint(endpoint)
    }),
  )
  const protocolInfo = CONNECTION_PROTOCOLS[protocol] ?? CONNECTION_PROTOCOLS.OPC_UA

  const chooseProtocol = (next: ConnectionProtocol) => {
    setProtocol(next)
    setName(CONNECTION_PROTOCOLS[next].name)
    setEndpoint(CONNECTION_PROTOCOLS[next].endpoint)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedEndpoint = endpoint.trim()
    if (!trimmedName || !trimmedEndpoint.includes('://') || duplicateName || duplicateEndpoint) return

    try {
      if (datasource) {
        await updateDatasource.mutateAsync({
          id: datasource.id,
          datasource: { name: trimmedName, config: { endpoint: trimmedEndpoint } },
        })
        toast.success('Đã cập nhật kết nối')
        onClose()
        return
      }
      const result = await createDatasource.mutateAsync({
        name: trimmedName,
        externalId: `${protocol.toLowerCase()}-${Date.now()}`,
        type: protocol,
        config: {
          endpoint: trimmedEndpoint,
          ...(protocol === 'OPC_UA'
            ? { securityMode: 'None', securityPolicy: 'None', authentication: { type: 'anonymous' } }
            : {}),
        },
      })
      onClose()
      if (result.connection.connected) toast.success('Đã tạo và kiểm tra kết nối thành công')
      else if (!result.connection.supported)
        toast.success('Đã tạo kết nối; chức năng kiểm tra loại này đang được phát triển')
      else toast.warning('Đã tạo kết nối nhưng server chưa phản hồi')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể lưu kết nối')
    }
  }

  return (
    <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-md">
      <form onSubmit={(event) => void submit(event)}>
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Sửa' : 'Thêm'} kết nối {protocolInfo.label}
          </DialogTitle>
          <DialogDescription>
            Kết nối dùng chung cho mọi project. Mỗi project tự tạo biến của mình từ kết nối này.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-5">
          <div className="space-y-2">
            <Label htmlFor="connection-protocol">Giao thức</Label>
            <Select
              value={protocol}
              onValueChange={(value) => chooseProtocol(value as ConnectionProtocol)}
              disabled={editing || !protocolSelectable}
            >
              <SelectTrigger id="connection-protocol">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CONNECTION_PROTOCOLS) as ConnectionProtocol[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {CONNECTION_PROTOCOLS[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="connection-name">Tên kết nối</Label>
            <Input
              id="connection-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={protocolInfo.name}
              required
              maxLength={150}
              aria-invalid={duplicateName}
              aria-describedby={duplicateName ? 'connection-name-error' : undefined}
            />
            {duplicateName && (
              <p id="connection-name-error" className="text-xs text-destructive" role="alert">
                Tên kết nối đã tồn tại.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="connection-endpoint">Endpoint</Label>
            <Input
              id="connection-endpoint"
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
              placeholder={protocolInfo.endpoint}
              required
              pattern="[a-zA-Z][a-zA-Z0-9+.-]*://.+"
              aria-invalid={duplicateEndpoint}
              aria-describedby="connection-endpoint-hint"
              className="font-mono"
            />
            {duplicateEndpoint ? (
              <p id="connection-endpoint-hint" className="text-xs text-destructive" role="alert">
                Đã có kết nối dùng endpoint này.
              </p>
            ) : (
              <p id="connection-endpoint-hint" className="text-xs text-muted-foreground">
                {protocol === 'OPC_UA'
                  ? 'OPC UA local dùng Anonymous, Security None.'
                  : 'Nhập địa chỉ server theo giao thức đã chọn.'}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={pending || duplicateName || duplicateEndpoint}>
            {pending ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo kết nối'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
