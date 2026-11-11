import { useTranslation } from 'react-i18next'
import {
  NAV_MENU_DEFAULT_STYLE,
  NAV_MENU_NUMBER_RANGES,
  navMenuConfigOf,
  type NavMenuColorKey,
  type NavMenuNumberKey,
  type NavMenuStyle,
} from '@/features/widgets/utils/nav-menu.utils'
import { draftItemsOf } from '../../../utils/nav-menu-tree.utils'
import { ColorControl, InspectorHint, NumberControl, PropPair, TextControl, ToggleControl } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { Section } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import { NavMenuItemsEditor } from './NavMenuItemsEditor'
import type { TypeDesignProps } from './widget-design.types'

/** Inspector of NAV_MENU: the item tree, the designer preview screen and the row, text and current-item styles. */
export function NavMenuDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = navMenuConfigOf(widget.config)
  const stored = widget.config as Record<string, unknown>

  const number = (key: NavMenuNumberKey) => (
    <NumberControl
      label={t(`designer.navMenu.${key}`)}
      value={config[key]}
      min={NAV_MENU_NUMBER_RANGES[key].min}
      max={NAV_MENU_NUMBER_RANGES[key].max}
      onChange={(value) => onConfigChange({ [key]: value })}
    />
  )
  // Unset colours show what the menu draws (the default, or the text colour for icons).
  const fallbackOf = (key: NavMenuColorKey): string | undefined => {
    if (key === 'iconColor') return config.textColor
    if (key === 'activeIconColor') return config.activeTextColor
    if (key === 'activeMarkerBackground') return config.activeIndicatorColor
    return (NAV_MENU_DEFAULT_STYLE as NavMenuStyle)[key]
  }
  const color = (key: NavMenuColorKey) => (
    <ColorControl
      label={t(`designer.navMenu.${key}`)}
      value={typeof stored[key] === 'string' ? (stored[key] as string) : undefined}
      fallback={fallbackOf(key)}
      alpha
      onChange={(value) => onConfigChange({ [key]: value })}
      onClear={() => onConfigChange({ [key]: undefined })}
    />
  )

  return (
    <>
      <Section flat id="navMenuItems" title={t('designer.navMenu.items')}>
        <NavMenuItemsEditor
          items={draftItemsOf(stored.items)}
          projectId={projectId}
          onChange={(items) => onConfigChange({ items }, { historyGroup: `nav-menu-items:${widget.id}` })}
        />
        <ScreenTargetSelect
          label={t('designer.navMenu.previewScreen')}
          value={config.previewScreenId}
          projectId={projectId}
          onChange={(previewScreenId) => onConfigChange({ previewScreenId })}
        />
        <InspectorHint>{t('designer.navMenu.previewScreenHint')}</InspectorHint>
      </Section>
      <Section id="navMenuRows" title={t('designer.navMenu.layout')}>
        <PropPair>
          {number('itemHeight')}
          {number('itemGap')}
        </PropPair>
        <PropPair>
          {number('indent')}
          {number('radius')}
        </PropPair>
        <PropPair>
          {number('paddingX')}
          {number('iconSize')}
        </PropPair>
        {number('iconGap')}
        {color('hoverBackground')}
      </Section>
      <Section id="navMenuText" title={t('designer.navMenu.text')}>
        <PropPair>
          {number('fontSize')}
          {number('fontWeight')}
        </PropPair>
        <TextControl
          label={t('designer.navMenu.fontFamily')}
          value={config.fontFamily ?? ''}
          commitOnBlur
          onChange={(value) => onConfigChange({ fontFamily: value.trim() || undefined })}
        />
        {color('textColor')}
        {color('iconColor')}
      </Section>
      <Section id="navMenuCurrent" title={t('designer.navMenu.current')}>
        {color('activeBackground')}
        {color('activeTextColor')}
        {color('activeIconColor')}
        {color('activeIndicatorColor')}
        {number('indicatorWidth')}
        <ToggleControl
          label={t('designer.navMenu.highlightParents')}
          value={config.highlightParents}
          onChange={(highlightParents) => onConfigChange({ highlightParents })}
        />
      </Section>
      <Section id="navMenuMarkers" title={t('designer.navMenu.markers')} defaultOpen={false}>
        <PropPair>
          {number('markerSize')}
          {number('markerRadius')}
        </PropPair>
        <PropPair>
          {number('markerFontSize')}
          {number('tagFontSize')}
        </PropPair>
        {color('markerBackground')}
        {color('markerColor')}
        {color('activeMarkerBackground')}
        {color('activeMarkerColor')}
        <NumberControl
          label={t('designer.navMenu.disabledOpacity')}
          value={config.disabledOpacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(disabledOpacity) => onConfigChange({ disabledOpacity })}
        />
      </Section>
      <Section id="navMenuLines" title={t('designer.navMenu.lines')} defaultOpen={false}>
        {color('guideColor')}
        {color('dividerColor')}
        {number('dividerSpacing')}
      </Section>
      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
    </>
  )
}
