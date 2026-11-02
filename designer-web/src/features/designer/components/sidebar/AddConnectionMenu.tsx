import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { ConnectionProtocol } from '@/features/datasources/constants'

/** Protocols the server has a driver for (TCP/IP has none, so it cannot be added). */
const ADDABLE_PROTOCOLS: { protocol: ConnectionProtocol; label: string; hintKey: string }[] = [
  { protocol: 'OPC_UA', label: 'OPC UA', hintKey: 'designer.communicationTab.protocolHint.opcUa' },
  { protocol: 'MODBUS_TCP', label: 'Modbus', hintKey: 'designer.communicationTab.protocolHint.modbus' },
  { protocol: 'MQTT', label: 'MQTT', hintKey: 'designer.communicationTab.protocolHint.mqtt' },
]

/** Header "+" of the communication tab: picks the protocol of the new connection. */
export function AddConnectionMenu({ onSelect }: { onSelect: (protocol: ConnectionProtocol) => void }) {
  const { t } = useTranslation()
  const label = t('designer.communicationTab.add')
  return (
    <DropdownMenu>
      <SimpleTooltip content={label}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground hover:text-foreground"
            aria-label={label}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-2xs text-muted-foreground">
          {t('designer.communicationTab.supported')}
        </DropdownMenuLabel>
        {ADDABLE_PROTOCOLS.map((item) => (
          <DropdownMenuItem
            key={item.protocol}
            onSelect={() => onSelect(item.protocol)}
            className="flex-col items-start gap-0"
          >
            <span className="text-xs font-semibold">{item.label}</span>
            <span className="text-2xs text-muted-foreground">{t(item.hintKey)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
