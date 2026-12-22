import { useTranslation } from 'react-i18next'
import { CheckCircle2, PlusCircle } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** Attach (or change) button of a tag row while picking a tag for a widget. */
export function TagAttachButton({ attached, onClick }: { attached: boolean; onClick: () => void }) {
  const { t } = useTranslation()
  const label = t(attached ? 'tagManager.change' : 'tagManager.attach')
  return (
    <SimpleTooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={cn(
          'size-7 rounded-full transition-colors',
          attached ? 'text-primary hover:bg-primary/10' : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
        )}
        aria-label={label}
        onClick={onClick}
      >
        {attached ? (
          <CheckCircle2 className="size-4" aria-hidden="true" />
        ) : (
          <PlusCircle className="size-4" aria-hidden="true" />
        )}
      </Button>
    </SimpleTooltip>
  )
}
