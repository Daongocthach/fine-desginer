import { FlipHorizontal, FlipVertical, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { FigmaNumberField } from '../../FigmaField'
import { usePositionSection } from '../../../hooks/usePositionSection'
import type { LayoutAnchorX, LayoutAnchorY } from '../../../types/auto-layout.types'
import { InspectorSection } from '../../InspectorSection'
import { CompactSelect } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import {
  AlignBottomIcon,
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
} from '../FigmaInspectorIcons'
import type { AlignMode, PositionSectionProps } from './figma-design.types'

const toggleClass = (active: boolean) =>
  cn(
    'h-7 flex-1 rounded-md px-0 text-muted-foreground',
    active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
  )

/**
 * Position of a widget: align it within its parent (or the screen), X/Y in
 * screen pixels, rotation and flip. Children of an auto-layout container are
 * placed by the layout, and locked widgets cannot move.
 */
export function PositionSection({ widget, widgets, onChange, onConfigChange }: PositionSectionProps) {
  const { t } = useTranslation()
  const { parent, managedByLayout, fixed, flipX, flipY, layoutItem, setAnchor, align } = usePositionSection(
    widget,
    widgets,
    onChange,
    onConfigChange,
  )
  const alignButtons: Array<{ mode: AlignMode; label: string; icon: ReactNode }> = [
    { mode: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
    { mode: 'hcenter', label: t('designer.properties.alignCenterHorizontal'), icon: <AlignCenterHIcon /> },
    { mode: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
    { mode: 'top', label: t('designer.properties.alignTop'), icon: <AlignTopIcon /> },
    { mode: 'vcenter', label: t('designer.properties.alignCenterVertical'), icon: <AlignCenterVIcon /> },
    { mode: 'bottom', label: t('designer.properties.alignBottom'), icon: <AlignBottomIcon /> },
  ]

  return (
    <InspectorSection
      id="design.layout"
      title={t('designer.inspector.groups.position')}
      ariaLabel={`${t('designer.inspector.groups.position')} - ${t('designer.inspector.groups.layout')}`}
    >
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>
          {parent ? t('designer.inspector.alignInParent') : t('designer.inspector.alignInScreen')}
        </span>
        <div className="grid grid-cols-6 gap-0.5 rounded-lg border border-input/70 bg-field/40 p-0.5">
          {alignButtons.map((item) => (
            <Button
              key={item.mode}
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={fixed}
              onClick={() => align(item.mode)}
              title={item.label}
              aria-label={item.label}
              className="h-7 w-full text-muted-foreground"
            >
              {item.icon}
            </Button>
          ))}
        </div>
      </div>

      {/* X / Y (and rotation below) are named by their prefix and accessible name: no extra label row. */}
      <div>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="X"
            ariaLabel={t('designer.properties.positionX')}
            value={widget.x}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(x) => onChange({ x })}
          />
          <FigmaNumberField
            prefix="Y"
            ariaLabel={t('designer.properties.positionY')}
            value={widget.y}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(y) => onChange({ y })}
          />
        </div>
      </div>

      {parent && !managedByLayout && onConfigChange && (
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.anchor.label')}</span>
          <div className={INSPECTOR_PAIR_CLASS}>
            <CompactSelect<'' | LayoutAnchorX>
              label={t('designer.inspector.anchor.horizontal')}
              value={layoutItem.anchorX ?? ''}
              disabled={widget.locked === true}
              options={[
                { value: '', label: t('designer.inspector.anchor.none') },
                { value: 'left', label: t('designer.inspector.anchor.left') },
                { value: 'center', label: t('designer.inspector.anchor.center') },
                { value: 'right', label: t('designer.inspector.anchor.right') },
                { value: 'stretch', label: t('designer.inspector.anchor.stretchX') },
              ]}
              onChange={(anchorX) => setAnchor('anchorX', anchorX)}
            />
            <CompactSelect<'' | LayoutAnchorY>
              label={t('designer.inspector.anchor.vertical')}
              value={layoutItem.anchorY ?? ''}
              disabled={widget.locked === true}
              options={[
                { value: '', label: t('designer.inspector.anchor.none') },
                { value: 'top', label: t('designer.inspector.anchor.top') },
                { value: 'center', label: t('designer.inspector.anchor.center') },
                { value: 'bottom', label: t('designer.inspector.anchor.bottom') },
                { value: 'stretch', label: t('designer.inspector.anchor.stretchY') },
              ]}
              onChange={(anchorY) => setAnchor('anchorY', anchorY)}
            />
          </div>
        </div>
      )}

      <div>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="∠"
            ariaLabel={t('designer.properties.rotation')}
            value={widget.rotation || 0}
            min={-360}
            max={360}
            unit="°"
            disabled={widget.locked === true}
            onChange={(rotation) => onChange({ rotation })}
          />
          <div className="flex h-8.5 items-center gap-0.5 rounded-lg border border-input/70 bg-field/40 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={widget.locked === true}
              onClick={() => onChange({ rotation: ((widget.rotation || 0) + 90) % 360 })}
              title={t('designer.properties.rotate90')}
              aria-label={t('designer.properties.rotate90')}
              className={toggleClass(false)}
            >
              <RotateCw size={13} />
            </Button>
            {onConfigChange && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={widget.locked === true}
                  aria-pressed={flipX}
                  onClick={() => onConfigChange({ flipX: !flipX })}
                  title={t('designer.properties.flipHorizontal')}
                  aria-label={t('designer.properties.flipHorizontal')}
                  className={toggleClass(flipX)}
                >
                  <FlipHorizontal size={13} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={widget.locked === true}
                  aria-pressed={flipY}
                  onClick={() => onConfigChange({ flipY: !flipY })}
                  title={t('designer.properties.flipVertical')}
                  aria-label={t('designer.properties.flipVertical')}
                  className={toggleClass(flipY)}
                >
                  <FlipVertical size={13} />
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </InspectorSection>
  )
}
