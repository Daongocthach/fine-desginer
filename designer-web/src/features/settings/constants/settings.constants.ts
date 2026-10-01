import { cn } from '@/utils/cn'

export const SETTINGS_ROW_CLASS = 'flex min-h-16 w-full min-w-0 items-center gap-3.5 px-4 py-3 text-left sm:px-5'

/** Overrides the Button defaults so a row fills the list width. */
export const SETTINGS_INTERACTIVE_ROW_CLASS = cn(
  SETTINGS_ROW_CLASS,
  'h-auto justify-start whitespace-normal rounded-none font-normal transition-colors active:scale-100 focus-visible:ring-inset focus-visible:ring-offset-0',
)
