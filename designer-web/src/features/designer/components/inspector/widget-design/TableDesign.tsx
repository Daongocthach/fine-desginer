import { hasShadowEffect } from '../../../utils/inspector.utils'
import { TagTableEditor } from '../../TagTableEditor'
import { DesignGroup } from '../DesignGroup'
import { StandardStyleGroup } from '../StandardGroups'
import type { TypeDesignProps } from './widget-design.types'

export function TableDesign({ widget, onChange, onConfigChange, projectId, layout, effects }: TypeDesignProps) {
  const config = widget.config
  return (
    <>
      <DesignGroup kind="content">
        <TagTableEditor widget={widget} projectId={projectId} onChange={onChange} />
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
        radius={{ fallback: 0 }}
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}
