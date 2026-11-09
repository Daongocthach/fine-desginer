import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import type { Tag } from '@/features/tags/types'
import { useProjectDatasources } from '../hooks/useDatasources'
import { useCanManageConnections } from '../hooks/useCanManageConnections'
import type { Datasource } from '../types'
import { DatabaseQueryTagDialog } from './DatabaseQueryTagDialog'
import { HttpApiTagDialog } from './HttpApiTagDialog'

export function DatabaseQueryTagList({
  projectId,
  canEdit,
  onPickTag,
  className,
  listClassName = 'max-h-32',
  type = 'DATABASE_QUERY',
}: {
  projectId: string
  canEdit: boolean
  /** Absent (Database tab): queries are created and edited, not bound. */
  onPickTag?: (tag: Tag) => void
  className?: string
  listClassName?: string
  type?: 'DATABASE_QUERY' | 'HTTP_API'
}) {
  const { t } = useTranslation()
  const query = useProjectDatasources(projectId)
  const canManage = useCanManageConnections(projectId) || canEdit
  const [editing, setEditing] = useState<{ datasource: Datasource | null } | null>(null)
  return (
    <div className={cn('shrink-0 border-b border-border px-3 py-2', className)}>
      <div className="flex items-center justify-between text-xs font-semibold">
        <span>{t(type === 'HTTP_API' ? 'httpApiTags.title' : 'queryTags.title')}</span>
        {canManage && (
          <Button size="xs" variant="ghost" onClick={() => setEditing({ datasource: null })}>
            {t('common.create')}
          </Button>
        )}
      </div>
      <div className={cn('overflow-auto', listClassName)}>
        {query.data
          ?.filter((item) => item.type === type)
          .map((datasource) => (
            <Button
              key={datasource.id}
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              disabled={!canManage}
              onClick={() => setEditing({ datasource })}
            >
              {datasource.name}
            </Button>
          ))}
      </div>
      {editing && type === 'DATABASE_QUERY' && (
        <DatabaseQueryTagDialog
          projectId={projectId}
          datasource={editing.datasource}
          onPickTag={onPickTag}
          onClose={() => setEditing(null)}
        />
      )}
      {editing && type === 'HTTP_API' && (
        <HttpApiTagDialog
          projectId={projectId}
          datasource={editing.datasource}
          onPickTag={onPickTag}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
