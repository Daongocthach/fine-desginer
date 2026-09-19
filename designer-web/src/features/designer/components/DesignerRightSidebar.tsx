import { useState, type ReactNode } from 'react'
import { Layers3, PanelRightClose, SlidersHorizontal } from 'lucide-react'
import DesignerLayersPanel from './DesignerLayersPanel'

export default function DesignerRightSidebar({
  designPanel,
  onClose,
  projectName,
}: {
  designPanel: ReactNode
  onClose: () => void
  projectName?: string
}) {
  const [tab, setTab] = useState<'design' | 'layers'>('design')
  return (
    <aside className="flex h-full w-72 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#080e1a]">
      <div className="flex h-11 shrink-0 items-center border-b bg-slate-50 px-1 dark:border-slate-800 dark:bg-[#09101d]">
        <button
          type="button"
          onClick={() => setTab('design')}
          className={`flex h-full flex-1 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold ${tab === 'design' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400'}`}
        >
          <SlidersHorizontal size={13} />
          Design
        </button>
        <button
          type="button"
          onClick={() => setTab('layers')}
          className={`flex h-full flex-1 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold ${tab === 'layers' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400'}`}
        >
          <Layers3 size={13} />
          Layers
        </button>
        <button type="button" onClick={onClose} className="p-2 text-slate-400" aria-label="Đóng sidebar">
          <PanelRightClose size={15} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'design' ? designPanel : <DesignerLayersPanel projectName={projectName} />}
      </div>
    </aside>
  )
}
