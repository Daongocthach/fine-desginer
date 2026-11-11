import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { MAX_NAV_MENU_ITEMS } from '@/features/widgets/utils/nav-menu.utils'
import {
  addDraftItem,
  canAddDraftChild,
  canAddDraftItem,
  draftChildren,
  moveDraftItem,
  removeDraftItem,
  updateDraftItem,
  type NavMenuDraftItem,
  type NavMenuItemPath,
} from '../../../utils/nav-menu-tree.utils'
import { IconControl } from '../IconControl'
import { PropRow, SelectControl, ToggleControl } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'

interface NavMenuItemsEditorProps {
  items: NavMenuDraftItem[]
  projectId?: string
  onChange: (items: NavMenuDraftItem[]) => void
}

const text = (item: NavMenuDraftItem, key: string) => (typeof item[key] === 'string' ? item[key] : '')

interface RowProps extends NavMenuItemsEditorProps {
  item: NavMenuDraftItem
  path: NavMenuItemPath
  siblings: number
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
  danger,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  children: ReactNode
}) {
  return (
    <SimpleTooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={danger ? 'h-6 w-6 hover:text-destructive' : 'h-6 w-6'}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </Button>
    </SimpleTooltip>
  )
}

function ItemRow({ item, path, siblings, items, projectId, onChange }: RowProps) {
  const { t } = useTranslation()
  const index = path[path.length - 1]
  const name = text(item, 'label') || t('designer.navMenu.untitled', { index: path.map((p) => p + 1).join('.') })
  const children = draftChildren(item)
  const update = (patch: NavMenuDraftItem) => onChange(updateDraftItem(items, path, patch))
  return (
    <div className="space-y-1 rounded-md border border-border/60 p-1.5" data-nav-menu-editor-item={path.join('.')}>
      <div className="flex items-end gap-0.5">
        <div className="min-w-0 flex-1">
          <PropRow label={t('designer.navMenu.label')}>
            <Input
              aria-label={t('designer.navMenu.labelOf', { name })}
              value={text(item, 'label')}
              onChange={(event) => update({ label: event.target.value })}
              className="h-7 px-2 text-xs"
            />
          </PropRow>
        </div>
        <IconButton
          label={t('designer.navMenu.moveUp', { name })}
          disabled={index === 0}
          onClick={() => onChange(moveDraftItem(items, path, -1))}
        >
          <ArrowUp size={12} />
        </IconButton>
        <IconButton
          label={t('designer.navMenu.moveDown', { name })}
          disabled={index >= siblings - 1}
          onClick={() => onChange(moveDraftItem(items, path, 1))}
        >
          <ArrowDown size={12} />
        </IconButton>
        <IconButton
          danger
          label={t('designer.navMenu.removeOf', { name })}
          onClick={() => onChange(removeDraftItem(items, path))}
        >
          <Trash2 size={12} />
        </IconButton>
      </div>
      <IconControl
        label={t('designer.navMenu.icon')}
        value={text(item, 'icon')}
        onChange={(icon) => update({ icon })}
      />
      <ScreenTargetSelect
        label={t('designer.navMenu.target')}
        value={text(item, 'targetScreenId') || undefined}
        projectId={projectId}
        onChange={(targetScreenId) => update({ targetScreenId })}
      />
      <PropRow label={t('designer.navMenu.marker')}>
        <Input
          aria-label={t('designer.navMenu.markerOf', { name })}
          value={text(item, 'marker')}
          maxLength={3}
          placeholder="1"
          onChange={(event) => update({ marker: event.target.value || undefined })}
          className="h-7 px-2 font-mono text-xs"
        />
      </PropRow>
      <PropRow label={t('designer.navMenu.tag')}>
        <Input
          aria-label={t('designer.navMenu.tagOf', { name })}
          value={text(item, 'tag')}
          maxLength={12}
          placeholder="SOON"
          onChange={(event) => update({ tag: event.target.value || undefined })}
          className="h-7 px-2 text-xs"
        />
      </PropRow>
      <ToggleControl
        label={t('designer.navMenu.disabled')}
        value={item.disabled === true}
        onChange={(on) => update({ disabled: on || undefined })}
      />
      <ToggleControl
        label={t('designer.navMenu.dividerBefore')}
        value={item.dividerBefore === true}
        onChange={(on) => update({ dividerBefore: on || undefined })}
      />
      {children.length > 0 && (
        <SelectControl<'auto' | 'always'>
          label={t('designer.navMenu.expand')}
          value={item.expand === 'always' ? 'always' : 'auto'}
          options={(['auto', 'always'] as const).map((value) => ({
            value,
            label: t(`designer.navMenu.expandModes.${value}`),
          }))}
          onChange={(expand) => update({ expand: expand === 'always' ? 'always' : undefined })}
        />
      )}
      {children.length > 0 && (
        <SelectControl<'nested' | 'section'>
          label={t('designer.navMenu.childrenDisplay')}
          value={item.childrenDisplay === 'section' ? 'section' : 'nested'}
          options={(['nested', 'section'] as const).map((value) => ({
            value,
            label: t(`designer.navMenu.childrenDisplayModes.${value}`),
          }))}
          onChange={(display) => update({ childrenDisplay: display === 'section' ? 'section' : undefined })}
        />
      )}
      {children.length > 0 && (
        <div className="space-y-1.5 border-l border-border/60 pl-1.5">
          {children.map((child, childIndex) => (
            <ItemRow
              key={text(child, 'id') || childIndex}
              item={child}
              path={[...path, childIndex]}
              siblings={children.length}
              items={items}
              projectId={projectId}
              onChange={onChange}
            />
          ))}
        </div>
      )}
      {canAddDraftChild(items, path) && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-6 gap-1 px-1.5 text-2xs text-muted-foreground"
          onClick={() => onChange(addDraftItem(items, path))}
        >
          <CornerDownRight size={12} /> {t('designer.navMenu.addChild')}
        </Button>
      )}
    </div>
  )
}

/** Item tree of a navigation menu: label, icon, target screen, divider and sub-items, reorder and remove. */
export function NavMenuItemsEditor({ items, projectId, onChange }: NavMenuItemsEditorProps) {
  const { t } = useTranslation()
  const canAdd = canAddDraftItem(items)
  return (
    <div className="space-y-1.5">
      {items.length === 0 && <p className="text-2xs text-muted-foreground">{t('designer.navMenu.empty')}</p>}
      {items.map((item, index) => (
        <ItemRow
          key={text(item, 'id') || index}
          item={item}
          path={[index]}
          siblings={items.length}
          items={items}
          projectId={projectId}
          onChange={onChange}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-7 gap-1 px-1.5 text-2xs text-primary hover:text-primary"
        disabled={!canAdd}
        onClick={() => onChange(addDraftItem(items, []))}
      >
        <Plus size={12} /> {t('designer.navMenu.add')}
      </Button>
      {!canAdd && (
        <p className="text-2xs text-muted-foreground">
          {t('designer.navMenu.maxItems', { count: MAX_NAV_MENU_ITEMS })}
        </p>
      )}
    </div>
  )
}
