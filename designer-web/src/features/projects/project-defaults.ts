import type { Project } from './project.types'

export const INDUSTRIAL_PRESETS = [
  {
    id: 'furnace',
    name: 'Industrial Furnace',
    thumb: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=160&auto=format&fit=crop&q=80',
    color: '#ea580c',
  },
  {
    id: 'boiler',
    name: 'Boiler & Steam System',
    thumb: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=160&auto=format&fit=crop&q=80',
    color: '#0284c7',
  },
  {
    id: 'cooling',
    name: 'Cooling Towers',
    thumb: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=160&auto=format&fit=crop&q=80',
    color: '#0d9488',
  },
  {
    id: 'packaging',
    name: 'Automated Packaging Line',
    thumb: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=160&auto=format&fit=crop&q=80',
    color: '#7c3aed',
  },
  {
    id: 'water',
    name: 'Water Treatment Plant',
    thumb: 'https://images.unsplash.com/photo-1574689049597-7e6df3db0425?w=160&auto=format&fit=crop&q=80',
    color: '#0891b2',
  },
  {
    id: 'power',
    name: 'Power Distribution Station',
    thumb: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?w=160&auto=format&fit=crop&q=80',
    color: '#d97706',
  },
  {
    id: 'compressor',
    name: 'Air Compressor Station',
    thumb: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=160&auto=format&fit=crop&q=80',
    color: '#2563eb',
  },
]

export const DEMO_PROJECTS: Array<
  Omit<Project, 'accessPermission' | 'defaultScreenId' | '_count'> & {
    _count: Project['_count'] & { tags: number }
  }
> = [
  {
    id: 'prj-001',
    code: 'PRJ-001',
    name: 'Furnace W1',
    description: 'Heat treatment system for production line 1',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-1',
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-09-17T10:24:00.000Z',
    tagsCount: 245,
    owner: { id: 'u-1', displayName: 'Tran Ninh', email: 'tran.ninh@finepro.com' },
    _count: { screens: 12, gateways: 3, members: 4, tags: 245 },
  },
  {
    id: 'prj-002',
    code: 'PRJ-002',
    name: 'Furnace W2',
    description: 'Heat treatment system for production line 2',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-2',
    createdAt: '2026-09-02T09:30:00.000Z',
    updatedAt: '2026-09-16T16:15:00.000Z',
    tagsCount: 198,
    owner: { id: 'u-2', displayName: 'Nguyen A', email: 'nguyen.a@finepro.com' },
    _count: { screens: 10, gateways: 2, members: 3, tags: 198 },
  },
  {
    id: 'prj-003',
    code: 'PRJ-003',
    name: 'Boiler System',
    description: 'Steam boiler monitoring and control',
    status: 'WARNING',
    thumbnailUrl: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-3',
    createdAt: '2026-08-25T11:00:00.000Z',
    updatedAt: '2026-09-15T09:20:00.000Z',
    tagsCount: 176,
    owner: { id: 'u-3', displayName: 'Nguyen B', email: 'nguyen.b@finepro.com' },
    _count: { screens: 8, gateways: 4, members: 5, tags: 176 },
  },
  {
    id: 'prj-004',
    code: 'PRJ-004',
    name: 'Cooling System',
    description: 'Cooling tower control and monitoring',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-1',
    createdAt: '2026-08-20T14:15:00.000Z',
    updatedAt: '2026-09-14T14:30:00.000Z',
    tagsCount: 120,
    owner: { id: 'u-1', displayName: 'Tran Ninh', email: 'tran.ninh@finepro.com' },
    _count: { screens: 6, gateways: 2, members: 3, tags: 120 },
  },
  {
    id: 'prj-005',
    code: 'PRJ-005',
    name: 'Packaging Line',
    description: 'Packaging automation system',
    status: 'OFFLINE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-4',
    createdAt: '2026-08-15T10:00:00.000Z',
    updatedAt: '2026-09-13T11:12:00.000Z',
    tagsCount: 98,
    owner: { id: 'u-4', displayName: 'Le Minh', email: 'le.minh@finepro.com' },
    _count: { screens: 5, gateways: 1, members: 2, tags: 98 },
  },
  {
    id: 'prj-006',
    code: 'PRJ-006',
    name: 'Water Treatment',
    description: 'Water treatment plant monitoring',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1574689049597-7e6df3db0425?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-5',
    createdAt: '2026-08-10T08:45:00.000Z',
    updatedAt: '2026-09-12T15:45:00.000Z',
    tagsCount: 132,
    owner: { id: 'u-5', displayName: 'Nguyen T', email: 'nguyen.t@finepro.com' },
    _count: { screens: 7, gateways: 3, members: 4, tags: 132 },
  },
  {
    id: 'prj-007',
    code: 'PRJ-007',
    name: 'Power Station',
    description: 'Power distribution and energy monitoring',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-2',
    createdAt: '2026-08-05T07:20:00.000Z',
    updatedAt: '2026-09-10T08:25:00.000Z',
    tagsCount: 167,
    owner: { id: 'u-2', displayName: 'Nguyen A', email: 'nguyen.a@finepro.com' },
    _count: { screens: 9, gateways: 5, members: 6, tags: 167 },
  },
  {
    id: 'prj-008',
    code: 'PRJ-008',
    name: 'Air Compressor',
    description: 'Compressed air system monitoring',
    status: 'ARCHIVED',
    thumbnailUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-1',
    createdAt: '2026-07-28T16:00:00.000Z',
    updatedAt: '2026-09-08T17:10:00.000Z',
    tagsCount: 76,
    owner: { id: 'u-1', displayName: 'Tran Ninh', email: 'tran.ninh@finepro.com' },
    _count: { screens: 4, gateways: 1, members: 2, tags: 76 },
  },
  {
    id: 'prj-009',
    code: 'PRJ-009',
    name: 'CNC Machining Cell',
    description: 'High precision 5-axis CNC monitoring line',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-2',
    createdAt: '2026-07-20T10:00:00.000Z',
    updatedAt: '2026-09-05T14:20:00.000Z',
    tagsCount: 210,
    owner: { id: 'u-2', displayName: 'Nguyen A', email: 'nguyen.a@finepro.com' },
    _count: { screens: 8, gateways: 2, members: 3, tags: 210 },
  },
  {
    id: 'prj-010',
    code: 'PRJ-010',
    name: 'Paint Shop Line',
    description: 'Automated spray booth environmental monitoring',
    status: 'WARNING',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-3',
    createdAt: '2026-07-15T09:00:00.000Z',
    updatedAt: '2026-09-03T11:40:00.000Z',
    tagsCount: 145,
    owner: { id: 'u-3', displayName: 'Nguyen B', email: 'nguyen.b@finepro.com' },
    _count: { screens: 6, gateways: 3, members: 4, tags: 145 },
  },
  {
    id: 'prj-011',
    code: 'PRJ-011',
    name: 'Conveyor Hub',
    description: 'Cross-dock sorting and logistics conveyor belts',
    status: 'ACTIVE',
    thumbnailUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-4',
    createdAt: '2026-07-10T13:00:00.000Z',
    updatedAt: '2026-08-30T10:15:00.000Z',
    tagsCount: 180,
    owner: { id: 'u-4', displayName: 'Le Minh', email: 'le.minh@finepro.com' },
    _count: { screens: 11, gateways: 4, members: 5, tags: 180 },
  },
  {
    id: 'prj-012',
    code: 'PRJ-012',
    name: 'Chiller Plant',
    description: 'Central HVAC and chilled water distribution loop',
    status: 'ARCHIVED',
    thumbnailUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=160&auto=format&fit=crop&q=80',
    ownerId: 'u-5',
    createdAt: '2026-06-25T11:30:00.000Z',
    updatedAt: '2026-08-28T09:00:00.000Z',
    tagsCount: 88,
    owner: { id: 'u-5', displayName: 'Nguyen T', email: 'nguyen.t@finepro.com' },
    _count: { screens: 5, gateways: 2, members: 2, tags: 88 },
  },
]

export function formatProjectDate(dateString: string): { date: string; time: string } {
  try {
    const d = new Date(dateString)
    if (isNaN(d.getTime())) return { date: 'Sep 17, 2026', time: '10:24 AM' }

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const month = months[d.getMonth()]
    const day = String(d.getDate()).padStart(2, '0')
    const year = d.getFullYear()

    let hours = d.getHours()
    const minutes = String(d.getMinutes()).padStart(2, '0')
    const ampm = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12
    hours = hours ? hours : 12
    const strHours = String(hours).padStart(2, '0')

    return {
      date: `${month} ${day}, ${year}`,
      time: `${strHours}:${minutes} ${ampm}`,
    }
  } catch {
    return { date: 'Sep 17, 2026', time: '10:24 AM' }
  }
}

export function getOwnerInitials(name?: string | null): string {
  if (!name) return 'TN'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function getAvatarColor(initials: string): { bg: string; text: string; border: string } {
  const colors = [
    { bg: 'bg-indigo-600/30', text: 'text-indigo-300', border: 'border-indigo-500/40' },
    { bg: 'bg-blue-600/30', text: 'text-blue-300', border: 'border-blue-500/40' },
    { bg: 'bg-sky-600/30', text: 'text-sky-300', border: 'border-sky-500/40' },
    { bg: 'bg-purple-600/30', text: 'text-purple-300', border: 'border-purple-500/40' },
    { bg: 'bg-emerald-600/30', text: 'text-emerald-300', border: 'border-emerald-500/40' },
    { bg: 'bg-amber-600/30', text: 'text-amber-300', border: 'border-amber-500/40' },
  ]
  const charCode = (initials.charCodeAt(0) || 0) + (initials.charCodeAt(1) || 0)
  return colors[charCode % colors.length]
}
