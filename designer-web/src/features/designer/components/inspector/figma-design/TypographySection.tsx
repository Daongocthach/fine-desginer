import { BasicTypography } from './BasicTypography'
import type { TypographySectionProps } from './figma-design.types'
import { FullTypography } from './FullTypography'

/** Text style of one widget; the `capabilities` tier lists only what its renderer really draws. */
export function TypographySection({ capabilities = 'full', ...props }: TypographySectionProps) {
  return capabilities === 'basic' ? <BasicTypography {...props} /> : <FullTypography {...props} />
}
