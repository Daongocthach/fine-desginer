import { useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { AgentSettings, AgentSkill } from '@/api/designer-agent.api'

export default function AgentSettingsDialog({
  settings,
  initialSkills,
  initialModel,
  canEdit,
  refreshing,
  onRefresh,
  onSave,
  onClose,
}: {
  settings: AgentSettings
  initialSkills: AgentSkill[]
  initialModel: string
  canEdit: boolean
  refreshing: boolean
  onRefresh: () => void
  onSave: (skills: AgentSkill[], model: string) => void
  onClose: () => void
}) {
  const [skills, setSkills] = useState(() => structuredClone(initialSkills))
  const [model, setModel] = useState(initialModel)
  const [selectedId, setSelectedId] = useState(skills[0]?.id)
  const [search, setSearch] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const selected = skills.find((skill) => skill.id === selectedId)
  const total = skills.filter((skill) => skill.enabled).reduce((sum, skill) => sum + skill.instructions.length, 0)
  const invalid = skills.some((skill) => !skill.name.trim() || !skill.instructions.trim()) || total > 32000
  const dirty = model !== initialModel || JSON.stringify(skills) !== JSON.stringify(initialSkills)
  function close() {
    if (!dirty || window.confirm('Bỏ thay đổi Settings chưa lưu?')) onClose()
  }
  function patch(patch: Partial<AgentSkill>) {
    setSkills((items) => items.map((item) => (item.id === selectedId ? { ...item, ...patch } : item)))
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl flex-col overflow-hidden rounded-md">
        <DialogHeader>
          <DialogTitle>Settings · Trợ lý thiết kế</DialogTitle>
          <DialogDescription>
            Chọn model và hướng dẫn AI thiết kế. Skill được lưu cùng màn hình và có thể hoàn tác.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/30 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">9Router · {settings.connected ? 'Đã kết nối' : 'Chưa kết nối'}</p>
            <p className="text-xs text-muted-foreground">{settings.message}</p>
          </div>
          <Button variant="outline" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
          </Button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-settings-model">Model</Label>
          <Select value={model || '__auto'} onValueChange={setModel} disabled={!canEdit}>
            <SelectTrigger id="agent-settings-model">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__auto">Tự chọn theo máy chủ</SelectItem>
              {model && model !== '__auto' && !settings.models.some((item) => item.id === model) && (
                <SelectItem value={model}>{model} (không khả dụng)</SelectItem>
              )}
              {settings.models.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.id}
                  {item.vision ? ' · Vision' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-[240px_1fr]">
          <div className="space-y-2">
            <Input
              aria-label="Tìm skill"
              placeholder="Tìm skill…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {skills
              .filter((skill) => `${skill.name} ${skill.description}`.toLowerCase().includes(search.toLowerCase()))
              .map((skill) => (
                <div
                  key={skill.id}
                  className={`flex items-center gap-2 rounded-md border p-2 ${selectedId === skill.id ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <Checkbox
                    aria-label={`Bật ${skill.name}`}
                    checked={skill.enabled}
                    disabled={!canEdit}
                    onCheckedChange={(enabled) =>
                      setSkills((items) =>
                        items.map((item) => (item.id === skill.id ? { ...item, enabled: enabled === true } : item)),
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 justify-start whitespace-normal px-1 text-left"
                    onClick={() => {
                      setSelectedId(skill.id)
                      setConfirmRemove(false)
                    }}
                  >
                    {skill.name || 'Skill mới'}
                  </Button>
                </div>
              ))}
            <Button
              variant="outline"
              className="w-full"
              disabled={!canEdit || skills.length >= 20}
              onClick={() => {
                const skill = {
                  id: crypto.randomUUID(),
                  name: 'Skill mới',
                  description: '',
                  instructions: '',
                  enabled: true,
                }
                setSkills((items) => [...items, skill])
                setSelectedId(skill.id)
                setConfirmRemove(false)
              }}
            >
              <Plus size={14} />
              Thêm skill
            </Button>
            <p className="text-xs text-muted-foreground">
              {skills.filter((skill) => skill.enabled).length}/{skills.length} skill bật · {total}/32000 ký tự
            </p>
          </div>
          {selected ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="skill-name">Tên skill</Label>
                <Input
                  id="skill-name"
                  value={selected.name}
                  maxLength={100}
                  disabled={!canEdit}
                  onChange={(event) => patch({ name: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="skill-description">Mô tả</Label>
                <Input
                  id="skill-description"
                  value={selected.description}
                  maxLength={300}
                  disabled={!canEdit}
                  onChange={(event) => patch({ description: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="skill-instructions">Hướng dẫn AI</Label>
                <Textarea
                  id="skill-instructions"
                  className="min-h-56 font-mono text-xs"
                  value={selected.instructions}
                  maxLength={8000}
                  disabled={!canEdit}
                  onChange={(event) => patch({ instructions: event.target.value })}
                />
              </div>
              <Button
                variant="destructive"
                disabled={!canEdit}
                onClick={() => {
                  if (!confirmRemove) {
                    setConfirmRemove(true)
                    return
                  }
                  setSkills((items) => items.filter((item) => item.id !== selectedId))
                  setSelectedId(skills.find((item) => item.id !== selectedId)?.id)
                  setConfirmRemove(false)
                }}
              >
                <Trash2 size={14} />
                {confirmRemove ? 'Xác nhận xóa skill' : 'Xóa skill'}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Chọn hoặc thêm skill để chỉnh sửa.</p>
          )}
        </div>
        {invalid && (
          <p role="alert" className="text-xs text-destructive">
            Điền tên và hướng dẫn cho mọi skill; tổng hướng dẫn bật không vượt 32000 ký tự.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <Button
            variant="ghost"
            className="mr-auto"
            disabled={!canEdit}
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                return
              }
              setSkills(structuredClone(settings.defaultSkills))
              setSelectedId(settings.defaultSkills[0]?.id)
              setConfirmReset(false)
            }}
          >
            <RotateCcw size={14} />
            {confirmReset ? 'Xác nhận khôi phục' : 'Khôi phục skill mẫu'}
          </Button>
          <Button variant="outline" onClick={close}>
            Đóng
          </Button>
          <Button
            disabled={!canEdit || invalid}
            onClick={() => {
              onSave(skills, model === '__auto' ? '' : model)
              onClose()
            }}
          >
            Lưu Settings
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
