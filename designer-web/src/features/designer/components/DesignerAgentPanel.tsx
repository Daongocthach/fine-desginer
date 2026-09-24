import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react'
import { ArrowUp, Bot, ImagePlus, Paperclip, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useDesignerAgentContext } from '@/features/designer/hooks/use-designer-agent'
import { cn } from '@/lib/utils'

type AgentModel = 'auto' | 'gemini' | 'openai' | 'anthropic'

interface Attachment {
  file: File
  previewUrl: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  imageNames?: string[]
}

export interface DesignerAgentPanelProps {
  screenId: string
  screenName?: string
  widgetCount?: number
}

const MODELS: Array<{ value: AgentModel; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Claude' },
]

export default function DesignerAgentPanel({ screenId, screenName, widgetCount = 0 }: DesignerAgentPanelProps) {
  const [model, setModel] = useState<AgentModel>('auto')
  const [prompt, setPrompt] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const attachmentsRef = useRef<Attachment[]>([])
  const contextQuery = useDesignerAgentContext(screenId)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  useEffect(
    () => () => {
      attachmentsRef.current.forEach((attachment) => URL.revokeObjectURL(attachment.previewUrl))
    },
    [],
  )

  const addFiles = (files: FileList | File[]) => {
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return

    setAttachments((current) => [
      ...current,
      ...images.map((file) => ({ file, previewUrl: URL.createObjectURL(file) })),
    ])
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files)
    event.target.value = ''
  }

  const removeAttachment = (index: number) => {
    setAttachments((current) => {
      const target = current[index]
      if (target) URL.revokeObjectURL(target.previewUrl)
      return current.filter((_, attachmentIndex) => attachmentIndex !== index)
    })
  }

  const sendMessage = () => {
    const content = prompt.trim()
    if (!content && attachments.length === 0) return

    const imageNames = attachments.map((attachment) => attachment.file.name)
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', content, imageNames },
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content:
          'Agent UI is ready. Connect a provider on the server to generate and apply design changes to this canvas.',
      },
    ])
    attachments.forEach((attachment) => URL.revokeObjectURL(attachment.previewUrl))
    setAttachments([])
    setPrompt('')
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage()
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  return (
    <section
      className="relative flex h-full min-h-0 flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-100"
      onDragEnter={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={handleDrop}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200/80 px-3 dark:border-slate-800/80">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs">
          <Sparkles size={14} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xs font-semibold">Designer Agent</h2>
          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
            {screenName || 'Current screen'} · {widgetCount} widgets
          </p>
        </div>
        <span
          className={cn(
            'rounded-md border px-1.5 py-0.5 text-[9px] font-medium',
            contextQuery.isSuccess
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
              : contextQuery.isError
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300'
                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300',
          )}
          title={contextQuery.isSuccess ? 'Design resources are ready; AI provider is not connected yet.' : undefined}
        >
          {contextQuery.isSuccess ? 'Resources ready' : contextQuery.isError ? 'Resource error' : 'Loading'}
        </span>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300">
              <Bot size={20} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold">How can I help design?</h3>
            <p className="mt-1 max-w-56 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
              Ask Agent to create a screen, arrange widgets, or use an image as design reference.
            </p>
            {contextQuery.data && (
              <p className="mt-1 text-[10px] text-slate-400">
                {contextQuery.data.widgetDefinitions.length} widget types · {contextQuery.data.tags.length} tags
                available
              </p>
            )}
            <div className="mt-4 grid w-full gap-1.5">
              {['Create a pump monitoring screen', 'Improve the current layout', 'Design from a reference image'].map(
                (suggestion) => (
                  <Button
                    key={suggestion}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto justify-start whitespace-normal px-2.5 py-2 text-left text-[11px] font-normal"
                    onClick={() => setPrompt(suggestion)}
                  >
                    {suggestion}
                  </Button>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={cn('flex gap-2', message.role === 'user' && 'justify-end')}>
                {message.role === 'assistant' && (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
                    <Sparkles size={12} />
                  </div>
                )}
                <div
                  className={cn(
                    'max-w-[85%] rounded-md px-2.5 py-2 text-[11px] leading-5',
                    message.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200',
                  )}
                >
                  {message.content && <p className="whitespace-pre-wrap">{message.content}</p>}
                  {message.imageNames?.map((name) => (
                    <p key={name} className="mt-1 flex items-center gap-1 text-[10px] opacity-80">
                      <ImagePlus size={11} /> {name}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800/80 dark:bg-[#09101d]">
        <div className="overflow-hidden rounded-md border border-slate-300 bg-white shadow-xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 dark:border-slate-700 dark:bg-[#0c1629]">
          {attachments.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-b border-slate-200 p-2 dark:border-slate-800">
              {attachments.map((attachment, index) => (
                <div key={`${attachment.file.name}-${index}`} className="group relative h-12 w-12 shrink-0">
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.file.name}
                    className="h-full w-full rounded-md object-cover"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-xs"
                    className="absolute -right-1.5 -top-1.5 h-5 w-5 opacity-0 shadow-sm group-hover:opacity-100"
                    onClick={() => removeAttachment(index)}
                    aria-label={`Remove ${attachment.file.name}`}
                  >
                    <X size={11} />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <Textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Agent to design…"
            aria-label="Message Agent"
            className="min-h-20 resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs shadow-none focus-visible:ring-0"
          />

          <div className="flex items-center gap-1.5 px-2 pb-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload images"
              title="Upload images"
            >
              <Paperclip size={14} />
            </Button>

            <Select value={model} onValueChange={(value) => setModel(value as AgentModel)}>
              <SelectTrigger className="h-7 w-auto min-w-24 border-0 bg-transparent px-2 text-[10px] shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((item) => (
                  <SelectItem key={item.value} value={item.value} className="text-xs">
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              size="icon-xs"
              className="ml-auto"
              disabled={!prompt.trim() && attachments.length === 0}
              onClick={sendMessage}
              aria-label="Send message"
              title="Send message"
            >
              <ArrowUp size={14} />
            </Button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[9px] text-slate-400">Enter to send · Shift+Enter for a new line</p>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-md border-2 border-dashed border-blue-500 bg-blue-50/95 text-blue-700 backdrop-blur-sm dark:bg-blue-950/90 dark:text-blue-200">
          <div className="text-center">
            <ImagePlus size={24} className="mx-auto mb-2" />
            <p className="text-xs font-semibold">Drop images here</p>
          </div>
        </div>
      )}
    </section>
  )
}
