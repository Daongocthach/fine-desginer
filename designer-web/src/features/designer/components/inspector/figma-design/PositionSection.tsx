import { FlipHorizontal, FlipVertical, RotateCw } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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

const TOOL_CLASS = 'h-7 w-full min-w-0 rounded-md px-0 text-muted-foreground'
const FLIP_TOGGLE_CLASS = `${TOOL_CLASS} data-[state=on]:bg-primary/10 data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15 data-[state=on]:hover:text-primary`

/**
 * Tooltip of a control that may be disabled: the hint sits on a wrapper,
 * which takes the focus only while the control cannot.
 */
function ControlHint({ hint, disabled, children }: { hint: string; disabled: boolean; children: ReactElement }) {
  return (
    <SimpleTooltip content={hint}>
      <span tabIndex={disabled ? 0 : undefined} className="flex min-w-0 flex-1">
        {children}
      </span>
    </SimpleTooltip>
  )
}

/**
 * Position of a widget: align it within its parent (or the screen), X/Y in
 * screen pixels, rotation and flip. Children of an auto-layout container are
 * placed by the layout, and locked widgets cannot move.
 */
export function PositionSection({
  widget,
  widgets,
  onChange,
  onConfigChange,
  advancedOnly = false,
}: PositionSectionProps) {
  const { t } = useTranslation()
  const { parent, managedByLayout, fixed, flipX, flipY, layoutItem, setAnchor, align } = usePositionSection(
    widget,
    widgets,
    onChange,
    onConfigChange,
  )
  const locked = widget.locked === true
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
      {/* X / Y (and rotation below) are named by their prefix and accessible name: no extra label row. */}
      {!advancedOnly && (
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
      )}

      <InspectorSection
        id="design.position.advanced"
        title={t('designer.inspector.groups.advanced')}
        level={advancedOnly ? 'group' : 'nested'}
        defaultOpen={advancedOnly}
      >
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>
            {parent ? t('designer.inspector.alignInParent') : t('designer.inspector.alignInScreen')}
          </span>
          <div className="grid grid-cols-6 gap-0.5 rounded-lg border border-input/70 bg-field/40 p-0.5">
            {alignButtons.map((item) => (
              <ControlHint key={item.mode} hint={item.label} disabled={fixed}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={fixed}
                  onClick={() => align(item.mode)}
                  aria-label={item.label}
                  className="h-7 w-full text-muted-foreground"
                >
                  {item.icon}
                </Button>
              </ControlHint>
            ))}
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
              <ControlHint hint={t('designer.properties.rotate90')} disabled={locked}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={locked}
                  onClick={() => onChange({ rotation: ((widget.rotation || 0) + 90) % 360 })}
                  aria-label={t('designer.properties.rotate90')}
                  className={TOOL_CLASS}
                >
                  <RotateCw size={13} />
                </Button>
              </ControlHint>
              {onConfigChange && (
                <>
                  <ControlHint hint={t('designer.properties.flipHorizontal')} disabled={locked}>
                    <Toggle
                      size="xs"
                      disabled={locked}
                      pressed={flipX}
                      onPressedChange={(next) => onConfigChange({ flipX: next })}
                      aria-label={t('designer.properties.flipHorizontal')}
                      className={FLIP_TOGGLE_CLASS}
                    >
                      <FlipHorizontal size={13} />
                    </Toggle>
                  </ControlHint>
                  <ControlHint hint={t('designer.properties.flipVertical')} disabled={locked}>
                    <Toggle
                      size="xs"
                      disabled={locked}
                      pressed={flipY}
                      onPressedChange={(next) => onConfigChange({ flipY: next })}
                      aria-label={t('designer.properties.flipVertical')}
                      className={FLIP_TOGGLE_CLASS}
                    >
                      <FlipVertical size={13} />
                    </Toggle>
                  </ControlHint>
                </>
              )}
            </div>
          </div>
        </div>
      </InspectorSection>
    </InspectorSection>
  )
}
