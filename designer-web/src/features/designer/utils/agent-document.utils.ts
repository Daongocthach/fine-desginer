import type { AgentSkill } from '../types'
import type { SaveScreenDesignPayload } from '@/features/screens/types'
import i18n from '@/i18n/config'
import type { DesignerScreen } from '../types'
import type { DesignerWidget } from '@/features/widgets/types'

export function agentSkills(value: unknown, defaults: AgentSkill[]): AgentSkill[] {
  if (!Array.isArray(value)) return defaults
  const savedState = new Map(
    value
      .filter(
        (item): item is Pick<AgentSkill, 'id' | 'enabled'> =>
          !!item && typeof item === 'object' && typeof item.id === 'string' && typeof item.enabled === 'boolean',
      )
      .map((item) => [item.id, item.enabled]),
  )
  return defaults.map((skill) => ({ ...skill, enabled: savedState.get(skill.id) ?? skill.enabled }))
}

export function agentDraft(screen: DesignerScreen, widgets: DesignerWidget[]): SaveScreenDesignPayload {
  return {
    screen: {
      name: screen.name,
      description: screen.description ?? undefined,
      background: screen.background ?? undefined,
      width: screen.width,
      height: screen.height,
      config: screen.config,
    },
    widgets: widgets.map((widget) => ({
      id: widget.id,
      type: widget.type,
      name: widget.name || widget.type,
      parentWidgetId: widget.parentWidgetId,
      position: {
        x: widget.x,
        y: widget.y,
        width: widget.width,
        height: widget.height,
        rotation: widget.rotation,
        zIndex: widget.zIndex,
      },
      visible: widget.visible,
      locked: widget.locked,
      config: widget.config,
      bindings: (widget.bindings ?? [])
        .filter((binding) => binding.tagId && binding.property)
        .map((binding) => ({
          id: binding.id,
          tagId: binding.tagId!,
          property: binding.property!,
          bindingType: binding.bindingType,
          config: binding.config ?? binding.transform,
          expression: binding.expression,
        })),
      actions: (widget.actions ?? [])
        .filter((action) => action.event && (action.action || action.type))
        .map((action) => ({
          id: action.id,
          event: action.event!,
          action: action.action ?? action.type!,
          target: action.target ?? undefined,
          config: action.config,
        })),
    })),
  }
}

export async function agentImage(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error(i18n.t('designer.agent.imageErrors.unsupportedType'))
  if (file.size > 10 * 1024 * 1024) throw new Error(i18n.t('designer.agent.imageErrors.tooLarge', { size: 10 }))
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error(i18n.t('designer.agent.imageErrors.processingFailed'))
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.7)
    if (data.length > 450000) throw new Error(i18n.t('designer.agent.imageErrors.tooDetailed'))
    return data
  } finally {
    bitmap.close()
  }
}

/**
 * Image files pasted from the clipboard. Clipboard images are all called
 * "image.png", so each gets `nameFor(index)` plus the extension of its type.
 */
export function clipboardImageFiles(
  clipboard: Pick<DataTransfer, 'items'>,
  nameFor: (index: number) => string,
): File[] {
  return Array.from(clipboard.items)
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .flatMap((item) => {
      const file = item.getAsFile()
      return file ? [file] : []
    })
    .map((file, index) => {
      const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
      return new File([file], `${nameFor(index)}.${extension}`, { type: file.type })
    })
}
