import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { TextTemplateIssue } from '@/features/widgets/types'
import type { TagOption } from '../../utils/tag-picker.utils'
import { TagTokenDetails } from '../inspector/TagTokenDetails'
import { TagSearchCommand } from './TagSearchCommand'
import type { TextTemplateRange } from './TextTemplateEditor'
import { issueMessage } from './text-template-field.hooks'

export type PopoverState =
  | { kind: 'token'; alias?: string; from: number; to: number; mode?: 'details' | 'search' }
  /** `range` is fixed when the popover opens: the caret if the editor had focus, else the end. */
  | { kind: 'insert'; range: TextTemplateRange }
  | null

type TagListProps = Pick<React.ComponentProps<typeof TagSearchCommand>, 'tags' | 'loading' | 'error' | 'onRetry'>

interface TemplatePopoverBodyProps extends TagListProps {
  popover: NonNullable<PopoverState>
  tagById: Map<string, Parameters<typeof TagTokenDetails>[0]['tag']>
  tokenAlias?: string
  tokenTagId?: string
  tokenUses: number
  tokenIssues: TextTemplateIssue[]
  decimals: number | null
  documentLocked: boolean
  onInsert: (tag: Pick<TagOption, 'id' | 'name'>, range: TextTemplateRange) => void
  onChangeDecimals: (decimals: number | null) => void
  onChooseTag: (alias: string, from: number, to: number) => void
  onLink: (alias: string, tag: Pick<TagOption, 'id'>) => void
  onUnlink: (alias: string) => void
}

/** Content of the token popover (details and tag search) or of the insert popover (tag search). */
export function TemplatePopoverBody({
  popover,
  tags,
  loading,
  error,
  onRetry,
  tagById,
  tokenAlias,
  tokenTagId,
  tokenUses,
  tokenIssues,
  decimals,
  documentLocked,
  onInsert,
  onChangeDecimals,
  onChooseTag,
  onLink,
  onUnlink,
}: TemplatePopoverBodyProps) {
  const { t } = useTranslation()
  if (popover.kind === 'insert') {
    return <TagSearchCommand tags={tags} loading={loading} error={error} onRetry={onRetry} onSelect={(tag) => onInsert(tag, popover.range)} />
  }
  if (popover.kind === 'token' && tokenAlias && tokenTagId && popover.mode !== 'search') {
    return (
      <TagTokenDetails
        tagId={tokenTagId}
        tag={tagById.get(tokenTagId)}
        decimals={decimals}
        onDecimalsChange={onChangeDecimals}
        disabled={documentLocked}
        onChangeTag={() => onChooseTag(tokenAlias, popover.from, popover.to)}
        onUnbind={() => onUnlink(tokenAlias)}
      >
        {tokenUses > 1 && (
          <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.sharedAlias', { alias: tokenAlias })}</p>
        )}
      </TagTokenDetails>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="truncate text-sm font-semibold">
        {tokenAlias ? t('designer.textTemplate.variable', { alias: tokenAlias }) : t('designer.textTemplate.invalidToken')}
      </p>
      {tokenIssues.map((issue, index) => (
        <p key={index} className="flex items-start gap-1.5 text-destructive">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {issueMessage(t, issue)}
        </p>
      ))}
      {tokenAlias && (
        <>
          {tokenUses > 1 && (
            <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.sharedAlias', { alias: tokenAlias })}</p>
          )}
          <TagSearchCommand
            tags={tags}
            loading={loading}
            error={error}
            onRetry={onRetry}
            selectedTagId={tokenTagId}
            onSelect={(tag) => onLink(tokenAlias, tag)}
          />
          {tokenTagId && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="self-start text-destructive hover:text-destructive"
              onClick={() => onUnlink(tokenAlias)}
            >
              {t('designer.textTemplate.unlink')}
            </Button>
          )}
        </>
      )}
    </div>
  )
}
