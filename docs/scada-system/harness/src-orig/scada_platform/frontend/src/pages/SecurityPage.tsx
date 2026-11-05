import { FormEvent, useEffect, useMemo, useState } from 'react';
import { LockKeyhole, Pencil, Plus, Search, ShieldCheck, UserCheck, Users, UserX, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

interface SecurityRole {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  level: number;
}

interface ManagedUser {
  id: number;
  username: string;
  fullName: string;
  email?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  phone?: string | null;
  isActive: boolean;
  isLocked: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  roles: SecurityRole[];
}

interface UserFormState {
  username: string;
  password: string;
  fullName: string;
  email: string;
  employeeCode: string;
  department: string;
  jobTitle: string;
  phone: string;
  isActive: boolean;
  isLocked: boolean;
  roleIds: number[];
}

const emptyForm: UserFormState = {
  username: '', password: '', fullName: '', email: '', employeeCode: '', department: '',
  jobTitle: '', phone: '', isActive: true, isLocked: false, roleIds: [],
};

function formatDate(value?: string | null) {
  if (!value) return 'Never';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}

export function SecurityPage() {
  const { hasPermission, token, user } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<SecurityRole[]>([]);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const canCreate = hasPermission('user.create');
  const canUpdate = hasPermission('user.update');
  const canAssignRoles = hasPermission('role.assign');

  async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.detail ?? 'Request failed');
    }
    return response.json() as Promise<T>;
  }

  async function loadData() {
    setIsLoading(true);
    setError('');
    try {
      const [userRows, roleRows] = await Promise.all([
        api<ManagedUser[]>('/api/security/users'),
        api<SecurityRole[]>('/api/security/roles'),
      ]);
      setUsers(userRows);
      setRoles(roleRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load user accounts');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { void loadData(); }, [token]);

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((account) => [
      account.username, account.fullName, account.email, account.employeeCode,
      account.department, ...account.roles.map((role) => role.code),
    ].some((value) => value?.toLowerCase().includes(needle)));
  }, [query, users]);

  function openCreate() {
    setEditingUser(null);
    setForm({ ...emptyForm, roleIds: roles.length === 1 ? [roles[0].id] : [] });
    setError('');
    setIsEditorOpen(true);
  }

  function openEdit(account: ManagedUser) {
    setEditingUser(account);
    setForm({
      username: account.username, password: '', fullName: account.fullName,
      email: account.email ?? '', employeeCode: account.employeeCode ?? '',
      department: account.department ?? '', jobTitle: account.jobTitle ?? '', phone: account.phone ?? '',
      isActive: account.isActive, isLocked: account.isLocked, roleIds: account.roles.map((role) => role.id),
    });
    setError('');
    setIsEditorOpen(true);
  }

  function updateField<K extends keyof UserFormState>(field: K, value: UserFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function toggleRole(roleId: number) {
    setForm((current) => ({
      ...current,
      roleIds: current.roleIds.includes(roleId)
        ? current.roleIds.filter((id) => id !== roleId)
        : [...current.roleIds, roleId],
    }));
  }

  async function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      const payload = editingUser
        ? {
            fullName: form.fullName, email: form.email, employeeCode: form.employeeCode,
            department: form.department, jobTitle: form.jobTitle, phone: form.phone,
            isActive: form.isActive, isLocked: form.isLocked, roleIds: form.roleIds,
            ...(form.password ? { password: form.password } : {}),
          }
        : form;
      await api<ManagedUser>(
        editingUser ? `/api/security/users/${editingUser.id}` : '/api/security/users',
        { method: editingUser ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
      );
      setIsEditorOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save user account');
    } finally {
      setIsSaving(false);
    }
  }

  const activeCount = users.filter((account) => account.isActive && !account.isLocked).length;
  const lockedCount = users.filter((account) => account.isLocked).length;

  return <>
    <div className="page-title">
      <div><span className="eyebrow">SECURITY ADMINISTRATION</span><h1>User Access Control</h1><p>Manage operator accounts, roles, and access status</p></div>
      <div className="live-pill"><i/> RBAC ENABLED</div>
    </div>
    <section className="summary-strip security-summary">
      <div><Users/><span>Total accounts</span><strong>{users.length}</strong></div>
      <div><UserCheck/><span>Active accounts</span><strong>{activeCount}</strong></div>
      <div><LockKeyhole/><span>Locked accounts</span><strong>{lockedCount}</strong></div>
      <div><ShieldCheck/><span>Available roles</span><strong>{roles.length}</strong></div>
    </section>

    <section className="security-workspace">
      <div className="security-toolbar">
        <div><h2>User Management</h2><p>Accounts are authenticated by the central SCADA security service.</p></div>
        <div className="security-actions">
          <label className="security-search"><Search size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users"/></label>
          {canCreate && <button type="button" className="primary-action" onClick={openCreate}><Plus size={17}/>Create User</button>}
        </div>
      </div>

      {error && !isEditorOpen && <div className="security-error">{error}</div>}
      <div className="user-table-wrap">
        <table className="user-table">
          <thead><tr><th>User</th><th>Employee</th><th>Role</th><th>Status</th><th>Last sign-in</th><th aria-label="Actions"/></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={6} className="table-empty">Loading user accounts...</td></tr>}
            {!isLoading && filteredUsers.map((account) => <tr key={account.id}>
              <td><strong>{account.fullName}</strong><span>@{account.username}{account.email ? ` · ${account.email}` : ''}</span></td>
              <td><strong>{account.employeeCode || 'Not assigned'}</strong><span>{account.department || account.jobTitle || 'No department'}</span></td>
              <td><div className="role-list">{account.roles.length ? account.roles.map((role) => <span key={role.id}>{role.code}</span>) : <em>No role</em>}</div></td>
              <td><span className={`account-status ${!account.isActive ? 'inactive' : account.isLocked ? 'locked' : 'active'}`}>
                {!account.isActive ? 'Inactive' : account.isLocked ? 'Locked' : 'Active'}
              </span></td>
              <td>{formatDate(account.lastLoginAt)}</td>
              <td>{canUpdate && <button type="button" className="icon-action" title={`Edit ${account.username}`} onClick={() => openEdit(account)}><Pencil size={16}/></button>}</td>
            </tr>)}
            {!isLoading && !filteredUsers.length && <tr><td colSpan={6} className="table-empty">No user accounts match this search.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    {isEditorOpen && <div className="editor-backdrop" role="presentation" onMouseDown={() => setIsEditorOpen(false)}>
      <section className="user-editor" role="dialog" aria-modal="true" aria-labelledby="user-editor-title" onMouseDown={(event) => event.stopPropagation()}>
        <header><div><span className="eyebrow">SECURITY ACCOUNT</span><h2 id="user-editor-title">{editingUser ? 'Edit User' : 'Create User'}</h2></div><button type="button" className="icon-action" title="Close" onClick={() => setIsEditorOpen(false)}><X size={19}/></button></header>
        <form onSubmit={saveUser}>
          <div className="form-grid">
            <label><span>Username</span><input required minLength={3} disabled={Boolean(editingUser)} value={form.username} onChange={(event) => updateField('username', event.target.value)}/></label>
            <label><span>{editingUser ? 'New password' : 'Temporary password'}</span><input required={!editingUser} minLength={6} type="password" autoComplete="new-password" value={form.password} onChange={(event) => updateField('password', event.target.value)} placeholder={editingUser ? 'Leave blank to keep current' : 'Minimum 6 characters'}/></label>
            <label className="wide"><span>Full name</span><input required value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)}/></label>
            <label><span>Employee code</span><input value={form.employeeCode} onChange={(event) => updateField('employeeCode', event.target.value)}/></label>
            <label><span>Email</span><input type="email" value={form.email} onChange={(event) => updateField('email', event.target.value)}/></label>
            <label><span>Department</span><input value={form.department} onChange={(event) => updateField('department', event.target.value)}/></label>
            <label><span>Job title</span><input value={form.jobTitle} onChange={(event) => updateField('jobTitle', event.target.value)}/></label>
            <label className="wide"><span>Phone</span><input value={form.phone} onChange={(event) => updateField('phone', event.target.value)}/></label>
          </div>

          <fieldset className="role-selector" disabled={!canAssignRoles}><legend>Assigned roles</legend>
            {roles.map((role) => <label key={role.id}><input type="checkbox" checked={form.roleIds.includes(role.id)} onChange={() => toggleRole(role.id)}/><span><strong>{role.name}</strong><small>{role.code}</small></span></label>)}
            {!roles.length && <p>No roles are configured.</p>}
          </fieldset>

          {editingUser && <div className="account-switches">
            <label><input type="checkbox" checked={form.isActive} disabled={editingUser.id === user?.id} onChange={(event) => updateField('isActive', event.target.checked)}/><span><UserCheck size={17}/><strong>Account active</strong><small>Allow this user to sign in</small></span></label>
            <label><input type="checkbox" checked={form.isLocked} disabled={editingUser.id === user?.id} onChange={(event) => updateField('isLocked', event.target.checked)}/><span><UserX size={17}/><strong>Account locked</strong><small>Block access until unlocked</small></span></label>
          </div>}

          {error && <div className="security-error">{error}</div>}
          <footer><button type="button" className="secondary-action" onClick={() => setIsEditorOpen(false)}>Cancel</button><button type="submit" className="primary-action" disabled={isSaving}>{isSaving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create Account'}</button></footer>
        </form>
      </section>
    </div>}
  </>;
}
