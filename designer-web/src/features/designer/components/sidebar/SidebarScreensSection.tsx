import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Monitor } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { useDesignerPreferences } from '../../stores/designer-preferences.store'

/**
 * Screen list above the widget library, so switching screens does not replace
 * the widget list. Collapsed it is one row naming the open screen.
 */
export function SidebarScreensSection({
  currentScreenName,
  children,
}: {
  currentScreenName?: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const open = useDesignerPreferences((prefs) => prefs.screensSectionOpen)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => setPreference('screensSectionOpen', next)}
      className="flex shrink-0 flex-col border-b border-border data-[state=open]:h-[45%] data-[state=open]:min-h-56"
    >
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-full shrink-0 justify-start gap-2 rounded-none px-3 text-xs"
          aria-label={t(open ? 'designer.sidebar.hideScreenList' : 'designer.sidebar.showScreenList')}
        >
          <Chevron size={14} aria-hidden="true" />
          <Monitor size={14} aria-hidden="true" className="text-muted-foreground" />
          <span className="min-w-0 truncate font-medium">
            {currentScreenName ?? t('designer.sidebar.menu.screens')}
          </span>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="min-h-0 flex-1 border-t border-border">{children}</CollapsibleContent>
    </Collapsible>
  )
}
