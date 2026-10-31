import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { findGlossaryTokens } from '@/features/projects/utils/project-glossary.utils'
import { OPEN_GLOSSARY_TERM_EVENT } from '../../constants/text-template.constants'
import { GLOSSARY_TOKEN_CLASS } from '../../utils/text-template-editor.utils'

/**
 * The `{t.key}` glossary terms written in a plain text field, as links that
 * open the project glossary at the term (plain inputs cannot color a part of
 * their text).
 */
export function GlossaryTokenChips({ value }: { value: string }) {
  const { t } = useTranslation()
  const keys = [...new Set(findGlossaryTokens(value).map((token) => token.key))]
  if (!keys.length) return null
  return (
    <div className="flex min-w-0 flex-wrap gap-1">
      {keys.map((key) => (
        <SimpleTooltip key={key} content={t('designer.properties.openGlossaryTerm', { key })}>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={cn(GLOSSARY_TOKEN_CLASS.known, 'h-5 max-w-full truncate font-mono text-2xs')}
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_GLOSSARY_TERM_EVENT, { detail: { key } }))}
          >
            {`{t.${key}}`}
          </Button>
        </SimpleTooltip>
      ))}
    </div>
  )
}
