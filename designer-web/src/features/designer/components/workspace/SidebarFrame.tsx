import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'
import { DesignerBottomSheet } from '../DesignerBottomSheet'

interface SidebarFrameProps {
  phone: boolean
  open: boolean
  width: number
  className?: string
  sheetLabel: string
  sheetToolbar?: ReactNode
  sheetExpanded: boolean
  onSheetExpandedChange: (expanded: boolean) => void
  onClose: () => void
  children: ReactNode
}

/**
 * Holds a sidebar: a resizable column beside the canvas, or on phones the
 * bottom sheet. Closed sidebars stay mounted so they keep their state.
 */
export function SidebarFrame({
  phone,
  open,
  width,
  className,
  sheetLabel,
  sheetToolbar,
  sheetExpanded,
  onSheetExpandedChange,
  onClose,
  children,
}: SidebarFrameProps) {
  if (phone)
    return (
      <DesignerBottomSheet
        open={open}
        expanded={sheetExpanded}
        onExpandedChange={onSheetExpandedChange}
        onClose={onClose}
        label={sheetLabel}
        toolbar={sheetToolbar}
      >
        {children}
      </DesignerBottomSheet>
    )
  return (
    <div className={cn('relative h-full shrink-0', className, !open && 'hidden')} style={{ width }}>
      {children}
    </div>
  )
}
