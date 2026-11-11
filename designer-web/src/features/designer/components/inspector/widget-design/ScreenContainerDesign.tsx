import { useTranslation } from 'react-i18next'
import {
  MAX_SCREEN_CONTAINER_PAGES,
  screenContainerConfigOf,
  type ScreenContainerFit,
} from '@/features/widgets/utils/screen-container.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { InlineTagBinding } from '../InlineTagBinding'
import { SelectControl, TextControl } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { Section } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import { ScreenContainerPagesEditor, type ScreenContainerPageDraft } from './ScreenContainerPagesEditor'
import type { TypeDesignProps } from './widget-design.types'

const FIT_VALUES: readonly ScreenContainerFit[] = ['contain', 'stretch', 'none']

/** Inspector of SCREEN_CONTAINER: the pages (value → screen), the default screen, the page binding and fit. */
export function ScreenContainerDesign({ widget, widgets, onChange, onConfigChange, projectId }: TypeDesignProps) {
  const { t } = useTranslation()
  const bindingsChange = useBindingsChange(onChange)
  const config = screenContainerConfigOf(widget.config)
  // Pages are edited as stored, so a half-filled row is kept while it is being typed.
  const rawPages: ScreenContainerPageDraft[] = Array.isArray(widget.config.pages)
    ? widget.config.pages.filter((page): page is ScreenContainerPageDraft => Boolean(page) && typeof page === 'object')
    : []
  return (
    <>
      <Section flat id="pages" title={t('designer.screenContainer.pages')}>
        <ScreenContainerPagesEditor
          pages={rawPages}
          screenId={widget.screenId}
          projectId={projectId}
          onChange={(pages) => onConfigChange({ pages })}
        />
        <ScreenTargetSelect
          label={t('designer.screenContainer.defaultScreen')}
          value={config.defaultScreenId}
          excludeScreenId={widget.screenId}
          projectId={projectId}
          onChange={(defaultScreenId) => onConfigChange({ defaultScreenId })}
        />
      </Section>
      <Section flat id="data" title={t('designer.inspector.groups.designData')}>
        <InlineTagBinding
          widget={widget}
          property="page"
          label={t('designer.screenContainer.pageValue')}
          projectId={projectId}
          showMode
          onBindingsChange={bindingsChange}
        />
        <TextControl
          label={t('designer.screenContainer.previewPage')}
          value={config.page ?? ''}
          placeholder={t('designer.screenContainer.previewPagePlaceholder')}
          onChange={(page) => onConfigChange({ page: page.trim() || undefined })}
        />
        <SelectControl<ScreenContainerFit>
          label={t('designer.screenContainer.fit')}
          value={config.fit}
          options={FIT_VALUES.map((value) => ({ value, label: t(`designer.screenContainer.fitModes.${value}`) }))}
          onChange={(fit) => onConfigChange({ fit })}
        />
        {config.pages.length >= MAX_SCREEN_CONTAINER_PAGES && (
          <p className="text-2xs text-muted-foreground">
            {t('designer.screenContainer.maxPages', { count: MAX_SCREEN_CONTAINER_PAGES })}
          </p>
        )}
      </Section>
      <GeometrySection widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
    </>
  )
}
