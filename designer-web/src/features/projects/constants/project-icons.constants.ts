import {
  Boxes,
  Briefcase,
  Building2,
  Calendar,
  ChartColumn,
  ClipboardList,
  Cpu,
  Database,
  Factory,
  FileText,
  FolderKanban,
  Hammer,
  LayoutGrid,
  Layers,
  Package,
  ReceiptText,
  Rocket,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  Warehouse,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** A project icon is stored in `thumbnailUrl` as `icon:<id>`. */
export const PROJECT_ICON_PREFIX = 'icon:'

export interface ProjectIconOption {
  id: string
  Icon: LucideIcon
  /** Accent colour of the icon in the project list. */
  color: string
  /** Search words (Vietnamese and English). */
  keywords: string
}

export const PROJECT_ICONS: readonly ProjectIconOption[] = [
  { id: 'folder-kanban', Icon: FolderKanban, color: '#2563eb', keywords: 'du an thu muc project folder kanban' },
  { id: 'layout-grid', Icon: LayoutGrid, color: '#0891b2', keywords: 'bang dieu khien luoi dashboard grid layout' },
  { id: 'package', Icon: Package, color: '#2563eb', keywords: 'kien hang san pham package box product' },
  { id: 'warehouse', Icon: Warehouse, color: '#0d9488', keywords: 'kho xuong warehouse storage' },
  { id: 'factory', Icon: Factory, color: '#db2777', keywords: 'nha may san xuat factory plant production' },
  { id: 'truck', Icon: Truck, color: '#ea580c', keywords: 'van chuyen giao hang xe truck delivery logistics' },
  { id: 'clipboard-list', Icon: ClipboardList, color: '#16a34a', keywords: 'kiem tra danh sach checklist clipboard' },
  { id: 'users', Icon: Users, color: '#9333ea', keywords: 'nguoi dung nhan su cham cong users people hr' },
  { id: 'shopping-cart', Icon: ShoppingCart, color: '#f59e0b', keywords: 'mua hang ban hang gio cart shopping order' },
  { id: 'receipt-text', Icon: ReceiptText, color: '#64748b', keywords: 'hoa don phieu receipt invoice' },
  { id: 'wallet', Icon: Wallet, color: '#059669', keywords: 'tai chinh vi tien wallet finance money' },
  { id: 'chart-column', Icon: ChartColumn, color: '#0d9488', keywords: 'bao cao bieu do thong ke chart report' },
  { id: 'calendar', Icon: Calendar, color: '#dc2626', keywords: 'lich ke hoach calendar schedule plan' },
  { id: 'wrench', Icon: Wrench, color: '#ea580c', keywords: 'bao tri sua chua wrench maintenance repair' },
  { id: 'boxes', Icon: Boxes, color: '#7c3aed', keywords: 'vat tu ton kho boxes inventory stock' },
  { id: 'database', Icon: Database, color: '#2563eb', keywords: 'du lieu co so database data' },
  { id: 'file-text', Icon: FileText, color: '#475569', keywords: 'tai lieu van ban file document text' },
  { id: 'settings', Icon: Settings, color: '#64748b', keywords: 'cai dat cau hinh settings config gear' },
  { id: 'building', Icon: Building2, color: '#0369a1', keywords: 'toa nha van phong building office' },
  { id: 'briefcase', Icon: Briefcase, color: '#f97316', keywords: 'cong viec kinh doanh briefcase business work' },
  { id: 'hammer', Icon: Hammer, color: '#fb923c', keywords: 'cong cu thi cong hammer tool construction' },
  { id: 'cpu', Icon: Cpu, color: '#4f46e5', keywords: 'thiet bi dieu khien plc cpu chip device' },
  { id: 'layers', Icon: Layers, color: '#0891b2', keywords: 'lop tang layers stack' },
  { id: 'rocket', Icon: Rocket, color: '#e11d48', keywords: 'khoi dong trien khai rocket launch' },
]

export const DEFAULT_PROJECT_ICON = `${PROJECT_ICON_PREFIX}${PROJECT_ICONS[0].id}`
