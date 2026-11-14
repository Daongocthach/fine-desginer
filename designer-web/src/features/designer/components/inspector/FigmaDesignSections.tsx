/**
 * Design sections of the inspector (position, size, auto layout, appearance,
 * typography, fill, stroke, effects). Each section lives in `./figma-design/`;
 * this file keeps the original import path.
 */
export { PositionSection } from './figma-design/PositionSection'
export { DimensionsSection } from './figma-design/DimensionsSection'
export { AutoLayoutSection } from './figma-design/AutoLayoutSection'
export { AppearanceFields, AppearanceSection } from './figma-design/AppearanceSection'
export { TypographySection } from './figma-design/TypographySection'
export { FillField, FillSection } from './figma-design/FillSection'
export { StrokeFields, StrokeSection } from './figma-design/StrokeSection'
export { EffectsSection, ShadowField } from './figma-design/EffectsSection'
export { FilterSection } from './figma-design/FilterSection'
export type {
  AppearanceSectionProps,
  AutoLayoutSectionProps,
  DimensionsSectionProps,
  EffectsSectionProps,
  FillSectionProps,
  PositionSectionProps,
  StrokeSectionProps,
  TypographySectionProps,
} from './figma-design/figma-design.types'
