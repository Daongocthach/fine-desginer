import { useNavigate } from 'react-router-dom'
import { Folder, LogOut, Plus, SunMoon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/common/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { paths, ROUTES } from '@/constants/routes'
import { PERMISSIONS } from '@/features/auth/constants'
import { usePermission } from '@/features/auth/hooks'
import { useProjects } from '@/features/projects'
import { useThemeStore } from '@/providers/theme'
import { useDashboardNavSections } from './useDashboardNavSections'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onLogout: () => void
}

const itemClassName = 'items-center gap-2.5 px-2.5 py-2 text-sm'

/** Mounted only while the palette is open, so the project list is fetched on demand. */
function CommandPaletteBody({ onRun, onLogout }: { onRun: (action: () => void) => void; onLogout: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const sections = useDashboardNavSections()
  // Archived projects stay out of the quick switcher.
  const projects = (useProjects().data ?? []).filter((project) => !project.archivedAt)
  const canCreate = usePermission(PERMISSIONS.projectsCreate)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)

  return (
    <Command loop className="[&_[cmdk-group-heading]]:px-2.5">
      <div className="border-b border-border p-2">
        <CommandInput placeholder={t('commandPalette.placeholder')} className="text-sm" />
      </div>
      <CommandList className="max-h-[min(24rem,60dvh)] p-1">
        <CommandEmpty>{t('commandPalette.empty')}</CommandEmpty>
        <CommandGroup heading={t('commandPalette.groups.navigate')}>
          {sections.flatMap((section) =>
            section.items.map(({ to, icon: Icon, label }) => (
              <CommandItem
                key={to}
                value={`nav ${label}`}
                className={itemClassName}
                onSelect={() => onRun(() => navigate(to))}
              >
                <Icon className="text-muted-foreground" aria-hidden="true" />
                {label}
              </CommandItem>
            )),
          )}
        </CommandGroup>
        {projects.length > 0 && (
          <CommandGroup heading={t('commandPalette.groups.projects')}>
            {projects.map((project) => (
              <CommandItem
                key={project.id}
                value={`project ${project.name} ${project.code}`}
                className={itemClassName}
                onSelect={() => onRun(() => navigate(paths.project(project.id)))}
              >
                <Folder className="text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{project.name}</span>
                <span className="ml-auto font-mono text-2xs text-muted-foreground">{project.code}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading={t('commandPalette.groups.actions')}>
          {canCreate && (
            <CommandItem
              value="action new project"
              className={itemClassName}
              onSelect={() => onRun(() => navigate(ROUTES.newProject))}
            >
              <Plus className="text-muted-foreground" aria-hidden="true" />
              {t('commandPalette.actions.newProject')}
            </CommandItem>
          )}
          <CommandItem value="action theme" className={itemClassName} onSelect={() => onRun(toggleTheme)}>
            <SunMoon className="text-muted-foreground" aria-hidden="true" />
            {t('commandPalette.actions.toggleTheme')}
          </CommandItem>
          <CommandItem value="action logout" className={itemClassName} onSelect={() => onRun(onLogout)}>
            <LogOut className="text-muted-foreground" aria-hidden="true" />
            {t('common.logout')}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

/** Ctrl/Cmd+K launcher: jump to a page or project, or run a common action. */
export function CommandPalette({ open, onOpenChange, onLogout }: CommandPaletteProps) {
  const { t } = useTranslation()
  const run = (action: () => void) => {
    onOpenChange(false)
    action()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[20%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">{t('commandPalette.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('commandPalette.description')}</DialogDescription>
        {open && <CommandPaletteBody onRun={run} onLogout={onLogout} />}
      </DialogContent>
    </Dialog>
  )
}
