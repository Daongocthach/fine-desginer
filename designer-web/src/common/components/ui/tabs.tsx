import * as React from 'react'
import { cn } from '@/utils/cn'

interface TabsContextValue {
  value: string
  baseId: string
  onValueChange: (value: string) => void
}

const TabsContext = React.createContext<TabsContextValue | null>(null)

function useTabsContext(component: string): TabsContextValue {
  const context = React.useContext(TabsContext)
  if (!context) throw new Error(`${component} must be used inside <Tabs>`)
  return context
}

/** Safe fragment of a DOM id built from a tab value. */
function idPart(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_')
}

export interface TabsProps extends Omit<React.ComponentProps<'div'>, 'defaultValue' | 'dir'> {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}

/**
 * Tabs theo API của shadcn/ui (`Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`)
 * và mẫu WAI-ARIA Tabs: phím mũi tên/Home/End chuyển tab, roving tabindex,
 * tab và tabpanel liên kết qua `aria-controls`/`aria-labelledby`. Dựng không
 * cần thêm dependency Radix. Tab được kích hoạt khi click (không phải
 * mousedown), nên ô nhập đang sửa kịp nhận `blur` trước khi panel đổi.
 */
function Tabs({ value: valueProp, defaultValue = '', onValueChange, className, ...props }: TabsProps) {
  const baseId = React.useId()
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue)
  const value = valueProp ?? uncontrolled
  const handleChange = React.useCallback(
    (next: string) => {
      if (valueProp === undefined) setUncontrolled(next)
      onValueChange?.(next)
    },
    [onValueChange, valueProp],
  )
  const context = React.useMemo(() => ({ value, baseId, onValueChange: handleChange }), [baseId, handleChange, value])
  return (
    <TabsContext.Provider value={context}>
      <div data-slot="tabs" className={cn('flex flex-col', className)} {...props} />
    </TabsContext.Provider>
  )
}

function TabsList({ className, onKeyDown, ...props }: React.ComponentProps<'div'>) {
  const { onValueChange } = useTabsContext('TabsList')
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'))
    const current = tabs.indexOf(document.activeElement as HTMLButtonElement)
    if (current < 0 || tabs.length === 0) return
    let next = -1
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    if (next < 0) return
    event.preventDefault()
    tabs[next].focus()
    const nextValue = tabs[next].dataset.value
    if (nextValue !== undefined) onValueChange(nextValue)
  }
  return (
    <div
      role="tablist"
      aria-orientation="horizontal"
      data-slot="tabs-list"
      className={cn('flex items-center', className)}
      onKeyDown={handleKeyDown}
      {...props}
    />
  )
}

export interface TabsTriggerProps extends Omit<React.ComponentProps<'button'>, 'value'> {
  value: string
}

function TabsTrigger({ value, className, onClick, disabled, ...props }: TabsTriggerProps) {
  const context = useTabsContext('TabsTrigger')
  const selected = context.value === value
  return (
    <button
      type="button"
      role="tab"
      id={`${context.baseId}-tab-${idPart(value)}`}
      aria-selected={selected}
      aria-controls={`${context.baseId}-panel-${idPart(value)}`}
      tabIndex={selected ? 0 : -1}
      disabled={disabled}
      data-state={selected ? 'active' : 'inactive'}
      data-value={value}
      data-slot="tabs-trigger"
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented && !selected) context.onValueChange(value)
      }}
      {...props}
    />
  )
}

export interface TabsContentProps extends React.ComponentProps<'div'> {
  value: string
  /** Keep the panel mounted (hidden) while another tab is active. */
  forceMount?: boolean
}

function TabsContent({ value, forceMount = false, className, children, ...props }: TabsContentProps) {
  const context = useTabsContext('TabsContent')
  const selected = context.value === value
  if (!selected && !forceMount) return null
  return (
    <div
      role="tabpanel"
      id={`${context.baseId}-panel-${idPart(value)}`}
      aria-labelledby={`${context.baseId}-tab-${idPart(value)}`}
      hidden={!selected}
      data-state={selected ? 'active' : 'inactive'}
      data-slot="tabs-content"
      className={cn('outline-none', className)}
      {...props}
    >
      {children}
    </div>
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
