import { useState, type FormEvent, type ReactNode } from 'react'
import { KeyRound, Plus, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAccessControlMatrix, useAccessControlMutations } from '@/features/access-control/use-access-control'
import DashboardLayout from '../layouts/DashboardLayout'

const emptyRole = { code: '', name: '', description: '' }
const emptyPermission = { code: '', name: '', group: '', description: '' }

export default function RolesPage() {
  const { t } = useTranslation()
  const matrixQuery = useAccessControlMatrix()
  const { createRole, createPermission, setRolePermission } = useAccessControlMutations()
  const [roleOpen, setRoleOpen] = useState(false)
  const [permissionOpen, setPermissionOpen] = useState(false)
  const [roleForm, setRoleForm] = useState(emptyRole)
  const [permissionForm, setPermissionForm] = useState(emptyPermission)
  const [error, setError] = useState('')
  const matrix = matrixQuery.data
  const requestError =
    matrixQuery.error instanceof Error ? matrixQuery.error.message : matrixQuery.error ? t('roles.loadError') : ''

  async function submitRole(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await createRole.mutateAsync(roleForm)
      toast.success(t('roles.roleCreated'))
      setRoleForm(emptyRole)
      setRoleOpen(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('roles.saveError'))
    }
  }

  async function submitPermission(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await createPermission.mutateAsync(permissionForm)
      toast.success(t('roles.permissionCreated'))
      setPermissionForm(emptyPermission)
      setPermissionOpen(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('roles.saveError'))
    }
  }

  async function togglePermission(roleId: string, permissionId: string, enabled: boolean) {
    setError('')
    try {
      await setRolePermission.mutateAsync({ roleId, permissionId, enabled })
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : t('roles.saveError')
      setError(message)
      toast.error(message)
    }
  }

  return (
    <DashboardLayout
      title={t('roles.title')}
      breadcrumb={t('roles.breadcrumb')}
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setPermissionOpen(true)}>
            <KeyRound size={15} /> {t('roles.addPermission')}
          </Button>
          <Button size="sm" onClick={() => setRoleOpen(true)}>
            <Plus size={15} /> {t('roles.addRole')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>{t('roles.notice')}</span>
        </div>

        {(error || requestError) && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error || requestError}
          </p>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-card">
          {matrixQuery.isLoading ? (
            <p className="p-6 text-sm text-muted-foreground">{t('roles.loading')}</p>
          ) : !matrix || matrix.permissions.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">{t('roles.empty')}</p>
          ) : (
            <Table wrapperClassName="max-w-full">
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="sticky left-0 z-20 min-w-72 border-r border-border bg-muted">
                    {t('roles.permissionCount', {
                      permissions: matrix.permissions.length,
                      roles: matrix.roles.length,
                    })}
                  </TableHead>
                  {matrix.roles.map((role) => (
                    <TableHead key={role.id} className="min-w-36 border-l border-border text-center normal-case">
                      <div className="flex flex-col items-center gap-1 py-2">
                        <span className="text-xs font-semibold text-foreground">{role.name}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{role.code}</span>
                        {role.isSystem && (
                          <Badge variant="secondary" size="sm">
                            {t('roles.system')}
                          </Badge>
                        )}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {matrix.permissions.map((permission, index) => (
                  <TableRow key={permission.id}>
                    <TableCell className="text-center text-muted-foreground">{index + 1}</TableCell>
                    <TableCell className="sticky left-0 z-10 border-r border-border bg-card group-hover:bg-muted">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{permission.name}</span>
                          <Badge variant="outline" size="sm">
                            {permission.group}
                          </Badge>
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground">{permission.code}</p>
                        {permission.description && (
                          <p className="max-w-lg text-[11px] text-muted-foreground">{permission.description}</p>
                        )}
                      </div>
                    </TableCell>
                    {matrix.roles.map((role) => {
                      const checked = role.permissionIds.includes(permission.id)
                      const protectedCell = role.code === 'ADMIN' && permission.code === 'roles.manage'
                      return (
                        <TableCell key={role.id} className="border-l border-border text-center">
                          <Checkbox
                            checked={checked}
                            disabled={setRolePermission.isPending || protectedCell}
                            aria-label={t('roles.toggleAria', { permission: permission.name, role: role.name })}
                            onCheckedChange={(next) => {
                              if (typeof next === 'boolean') {
                                void togglePermission(role.id, permission.id, next)
                              }
                            }}
                          />
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <Dialog
        open={roleOpen}
        onOpenChange={(open) => {
          setRoleOpen(open)
          setError('')
        }}
      >
        <DialogContent className="rounded-md">
          <form onSubmit={submitRole} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('roles.roleDialog.title')}</DialogTitle>
              <DialogDescription>{t('roles.roleDialog.description')}</DialogDescription>
            </DialogHeader>
            <FormField label={t('roles.fields.code')} required>
              <Input
                required
                maxLength={50}
                pattern="[A-Z][A-Z0-9_]*"
                placeholder="SUPERVISOR"
                value={roleForm.code}
                onChange={(event) =>
                  setRoleForm({ ...roleForm, code: event.target.value.toUpperCase().replace(/\s+/g, '_') })
                }
              />
            </FormField>
            <FormField label={t('roles.fields.name')} required>
              <Input
                required
                maxLength={100}
                value={roleForm.name}
                onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })}
              />
            </FormField>
            <FormField label={t('roles.fields.description')}>
              <Textarea
                maxLength={500}
                value={roleForm.description}
                onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })}
              />
            </FormField>
            {roleOpen && error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoleOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={createRole.isPending}>
                {createRole.isPending ? t('roles.saving') : t('roles.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={permissionOpen}
        onOpenChange={(open) => {
          setPermissionOpen(open)
          setError('')
        }}
      >
        <DialogContent className="rounded-md">
          <form onSubmit={submitPermission} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('roles.permissionDialog.title')}</DialogTitle>
              <DialogDescription>{t('roles.permissionDialog.description')}</DialogDescription>
            </DialogHeader>
            <FormField label={t('roles.fields.code')} required>
              <Input
                required
                maxLength={100}
                pattern="[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+"
                placeholder="reports.export"
                value={permissionForm.code}
                onChange={(event) =>
                  setPermissionForm({ ...permissionForm, code: event.target.value.toLowerCase().replace(/\s+/g, '.') })
                }
              />
            </FormField>
            <FormField label={t('roles.fields.name')} required>
              <Input
                required
                maxLength={150}
                value={permissionForm.name}
                onChange={(event) => setPermissionForm({ ...permissionForm, name: event.target.value })}
              />
            </FormField>
            <FormField label={t('roles.fields.group')}>
              <Input
                maxLength={100}
                placeholder="General"
                value={permissionForm.group}
                onChange={(event) => setPermissionForm({ ...permissionForm, group: event.target.value })}
              />
            </FormField>
            <FormField label={t('roles.fields.description')}>
              <Textarea
                maxLength={500}
                value={permissionForm.description}
                onChange={(event) => setPermissionForm({ ...permissionForm, description: event.target.value })}
              />
            </FormField>
            {permissionOpen && error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPermissionOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={createPermission.isPending}>
                {createPermission.isPending ? t('roles.saving') : t('roles.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  )
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label required={required}>{label}</Label>
      {children}
    </div>
  )
}
