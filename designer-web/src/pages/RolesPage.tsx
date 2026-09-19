import { Check, ShieldCheck } from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import type { UserRole } from '../types/user.types'

const roleDefinitions: { role: UserRole; description: string; permissions: string[] }[] = [
  {
    role: 'ADMIN',
    description: 'Quản trị toàn hệ thống.',
    permissions: ['CRUD người dùng', 'Gán vai trò', 'CRUD mọi dự án', 'Quản trị thành viên dự án'],
  },
  {
    role: 'ENGINEER',
    description: 'Thiết kế và cấu hình dự án được phân công.',
    permissions: ['Tạo dự án', 'Chỉnh sửa dự án theo quyền thành viên', 'Thiết kế màn hình và cấu hình dữ liệu'],
  },
  {
    role: 'OPERATOR',
    description: 'Vận hành các dự án được phân công.',
    permissions: ['Xem dự án theo quyền thành viên', 'Thao tác runtime theo quyền dự án'],
  },
  { role: 'VIEWER', description: 'Chỉ xem nội dung được cấp quyền.', permissions: ['Xem dự án theo quyền thành viên'] },
]

export default function RolesPage() {
  return (
    <DashboardLayout title="Vai trò & phân quyền" breadcrumb="Administration > Roles">
      <div className="space-y-5">
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          Vai trò hệ thống là tập cố định trong database. Quản trị viên gán hoặc đổi vai trò tại trang Users; quyền
          trong từng dự án được quản lý qua thành viên dự án.
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {roleDefinitions.map(({ role, description, permissions }) => (
            <article
              key={role}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0b1424]"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-white">{role}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {permissions.map((permission) => (
                  <li key={permission} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <Check size={15} className="text-emerald-500 dark:text-emerald-400" />
                    {permission}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </DashboardLayout>
  )
}
