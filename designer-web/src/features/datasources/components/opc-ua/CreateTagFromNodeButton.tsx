import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode } from '../../types'
import { CreateTagFromNodeForm } from './CreateTagFromNodeForm'

/** Creates a tag beside its source variable, keeping the details pane read-only. */
export function CreateTagFromNodeButton({
  node,
  projectId,
  datasourceId,
}: {
  node: OpcUaBrowseNode
  projectId: string
  datasourceId: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState(false)
  if (created) return null
  return (
    <span className="ml-auto shrink-0" onClick={(event) => event.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <SimpleTooltip content={t('ioBrowser.createTagBtn')}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('ioBrowser.createTagBtn')}
              className={cn(
                'size-6 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100 group-aria-selected:opacity-100',
                open && 'text-primary opacity-100',
              )}
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
        </SimpleTooltip>
        <PopoverContent
          side="right"
          align="center"
          className="w-64 rounded-xl p-2"
          aria-label={t('ioBrowser.createTagBtn')}
        >
          <CreateTagFromNodeForm
            node={node}
            projectId={projectId}
            datasourceId={datasourceId}
            onCreated={() => {
              setOpen(false)
              setCreated(true)
            }}
          />
        </PopoverContent>
      </Popover>
    </span>
  )
}
