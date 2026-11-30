import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { ProjectWidgetStyle } from '@/features/widgets/types'
import { useWidgetStyleEditor } from '../../hooks/useWidgetStyleEditor'

/**
 * Named widget styles of the project: rename or delete them. Styles are made
 * and updated from a widget in the inspector ("Style" section).
 */
export function ProjectWidgetStylesSection({ projectId, disabled }: { projectId: string; disabled: boolean }) {
  const { t } = useTranslation()
  const editor = useWidgetStyleEditor(projectId)
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState<ProjectWidgetStyle | null>(null)
  const styles = [...editor.styles].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name))

  const saveName = async () => {
    if (!editing) return
    const name = editing.name.trim()
    const current = editor.styles.find((style) => style.id === editing.id)
    if (name && current && name !== current.name) await editor.rename(editing.id, name)
    setEditing(null)
  }

  return (
    <section aria-labelledby="project-widget-styles-title" className="space-y-3 border-t border-border px-4 py-4">
      <div className="space-y-1">
        <h3 id="project-widget-styles-title" className="text-xs font-semibold">
          {t('designer.widgetStyles.sectionTitle')}
        </h3>
        <p className="text-2xs text-muted-foreground">{t('designer.widgetStyles.sectionHint')}</p>
      </div>
      {styles.length === 0 ? (
        <p className="text-2xs text-muted-foreground">{t('designer.widgetStyles.empty')}</p>
      ) : (
        <ul className="space-y-1">
          {styles.map((style) => (
            <li key={style.id} className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-accent/50">
              {editing?.id === style.id ? (
                <form
                  className="min-w-0 flex-1"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveName()
                  }}
                >
                  <Input
                    autoFocus
                    aria-label={t('designer.widgetStyles.nameLabel')}
                    value={editing.name}
                    maxLength={100}
                    onChange={(event) => setEditing({ id: style.id, name: event.target.value })}
                    onBlur={() => void saveName()}
                    onKeyDown={(event) => event.key === 'Escape' && setEditing(null)}
                    className="h-7 text-xs"
                  />
                </form>
              ) : (
                <span className="min-w-0 flex-1 truncate text-xs">{style.name}</span>
              )}
              <span className="shrink-0 text-3xs uppercase text-muted-foreground">{style.type}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={disabled || editor.saving}
                aria-label={t('designer.widgetStyles.rename', { name: style.name })}
                onClick={() => setEditing({ id: style.id, name: style.name })}
              >
                <Pencil aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={disabled || editor.saving}
                aria-label={t('designer.widgetStyles.delete', { name: style.name })}
                onClick={() => setDeleting(style)}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('designer.widgetStyles.deleteTitle', { name: deleting?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t('designer.widgetStyles.deleteDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) void editor.remove(deleting.id)
                setDeleting(null)
              }}
            >
              <Trash2 aria-hidden />
              {t('designer.widgetStyles.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
