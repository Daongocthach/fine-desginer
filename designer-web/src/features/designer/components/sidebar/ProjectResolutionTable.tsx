import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/common/components/ui/radio-group'
import { Table, TableBody, TableCell, TableRow } from '@/common/components/ui/table'
import { PROJECT_RESOLUTION_PRESETS } from '@/features/projects/constants'

export function ProjectResolutionTable({
  width,
  height,
  onSelect,
}: {
  width: number
  height: number
  onSelect: (width: number, height: number) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const selected = PROJECT_RESOLUTION_PRESETS.find((preset) => preset.width === width && preset.height === height)
  return (
    <div className="space-y-2">
      <p id={`${id}-title`} className="text-xs font-medium text-muted-foreground">
        {t('designer.projectSettings.presets')}
      </p>
      <RadioGroup
        aria-labelledby={`${id}-title`}
        value={selected?.noteKey ?? ''}
        onValueChange={(value) => {
          const preset = PROJECT_RESOLUTION_PRESETS.find((item) => item.noteKey === value)
          if (preset) onSelect(preset.width, preset.height)
        }}
        className="gap-0 overflow-hidden rounded-lg border border-border"
      >
        <Table>
          <TableBody>
            {PROJECT_RESOLUTION_PRESETS.map((preset) => (
              <TableRow
                key={preset.noteKey}
                className={selected === preset ? 'bg-primary/5 hover:bg-primary/10' : undefined}
              >
                <TableCell className="w-9 py-0 pr-0 pl-3">
                  <RadioGroupItem
                    id={`${id}-${preset.noteKey}`}
                    value={preset.noteKey}
                    aria-labelledby={`${id}-${preset.noteKey}-label`}
                  />
                </TableCell>
                <TableCell className="p-0">
                  <Label
                    id={`${id}-${preset.noteKey}-label`}
                    htmlFor={`${id}-${preset.noteKey}`}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-3 text-xs font-normal"
                  >
                    <span className="font-medium tabular-nums">
                      {preset.width} × {preset.height}
                    </span>
                    <span className="text-muted-foreground">
                      {t(`designer.projectSettings.presetNotes.${preset.noteKey}`)}
                    </span>
                  </Label>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </RadioGroup>
    </div>
  )
}
