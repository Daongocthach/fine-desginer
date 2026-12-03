import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { cn } from '@/utils/cn'
import { TAG_TOKEN_CLASS_NAME } from '../../constants/inspector.constants'
import { TagManagerDialog } from '../TagManagerDialog'
import { TagSearchCommand } from '../text-template/TagSearchCommand'
import { TagTokenDetails } from './TagTokenDetails'

interface SeriesTagPickerProps {
  label: string
  tagId?: string
  tag?: { id: string; name: string; dataType?: string | null; address?: string | null }
  tags: Array<{ id: string; name: string; dataType?: string | null; address?: string | null }>
  /** Picks tags in the project's tag manager popup instead of the search popover. */
  projectId?: string
  isLoading: boolean
  error: string | null
  onRetry: () => void
  onSelect: (tag: { id: string; name: string }) => void
  onUnbind: () => void
}

export function SeriesTagPicker({
  label,
  tagId,
  tag,
  tags,
  projectId,
  isLoading,
  error,
  onRetry,
  onSelect,
  onUnbind,
}: SeriesTagPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)

  const tokenText = tagId ? `{${tag?.name ?? tagId}}` : '{ + }'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next && !tagId && projectId) {
          setManagerOpen(true)
          return
        }
        setOpen(next)
        if (!next) setSearching(false)
      }}
    >
      <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-muted/40 px-2 text-xs">
        <span className="shrink-0 text-3xs font-medium text-muted-foreground">{label}</span>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={`${label}: ${tokenText}`}
            className={cn(
              TAG_TOKEN_CLASS_NAME,
              'h-auto min-w-0 flex-1 justify-start truncate p-0 hover:bg-transparent active:scale-100',
            )}
          >
            <span className="truncate">{tokenText}</span>
          </Button>
        </PopoverTrigger>
      </div>

      <PopoverContent className="w-72" side="left" align="start">
        {tagId && !searching ? (
          <TagTokenDetails
            tagId={tagId}
            tag={tag}
            onChangeTag={() => {
              if (projectId) {
                setOpen(false)
                setManagerOpen(true)
              } else setSearching(true)
            }}
            onUnbind={() => {
              onUnbind()
              setOpen(false)
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">{t('designer.textTemplate.chooseTag')}</p>
            <TagSearchCommand
              tags={tags}
              loading={isLoading}
              error={error}
              onRetry={onRetry}
              selectedTagId={tagId}
              onSelect={(picked) => {
                onSelect(picked)
                setOpen(false)
                setSearching(false)
              }}
            />
          </div>
        )}
      </PopoverContent>
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={managerOpen}
          onOpenChange={setManagerOpen}
          attachedTagIds={tagId ? [tagId] : []}
          onPickTag={(picked) => {
            onSelect(picked)
            setManagerOpen(false)
          }}
        />
      )}
    </Popover>
  )
}
