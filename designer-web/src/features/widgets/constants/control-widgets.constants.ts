import { iconNames } from 'lucide-react/dynamic'

export const SWITCH_SIZES = {
  sm: { width: 34, height: 18 },
  md: { width: 44, height: 24 },
  lg: { width: 56, height: 30 },
}

/** Lucide icon names a navigation button may show. */
export const CONTROL_ICON_SET = new Set<string>(iconNames)
