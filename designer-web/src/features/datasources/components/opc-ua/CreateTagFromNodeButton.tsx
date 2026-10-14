import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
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
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="xs" className="h-6 gap-1 px-2 text-[10px]">
            <Plus size={11} aria-hidden="true" />
            {t('ioBrowser.createTagBtn')}
          </Button>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className="w-80 p-0" aria-label={t('ioBrowser.createProjectTag')}>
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
