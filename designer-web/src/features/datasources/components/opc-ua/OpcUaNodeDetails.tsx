import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { OpcUaBrowseNode } from '../../types'
import { nodeTypeLabel, parseBrowseName, parseNodeIdentifier } from '../../utils/opc-ua.utils'

function Section({ title, children, divider = true }: { title: string; children: ReactNode; divider?: boolean }) {
  return (
    <div>
      <div className="text-xs font-semibold text-muted-foreground mb-1.5">{title}</div>
      {children}
      {divider && <div className="mt-2 h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />}
    </div>
  )
}

function Pairs({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <div className="grid grid-cols-[90px_1fr] gap-y-1 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-mono text-foreground break-all">{value}</span>
        </div>
      ))}
    </div>
  )
}

/** Properties of the selected node, as shown by OPC UA clients. */
export function OpcUaNodeDetails({ node }: { node: OpcUaBrowseNode | null }) {
  const { t } = useTranslation()
  const browseName = parseBrowseName(node)
  const identifier = parseNodeIdentifier(node)

  return (
    <>
      <div>
        <div className="text-xs font-semibold text-muted-foreground mb-1">{t('ioBrowser.displayName')}</div>
        <div className="text-xs font-medium text-foreground pb-1.5 truncate">
          {node ? node.displayName || node.browseName : t('ioBrowser.noneDisplayName')}
        </div>
        <div className="h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
      </div>

      <div>
        <div className="text-xs font-semibold text-muted-foreground mb-1">{t('ioBrowser.type')}</div>
        <div className="text-xs font-medium text-foreground pb-1.5">{nodeTypeLabel(node, t)}</div>
        <div className="h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
      </div>

      <Section title={t('ioBrowser.browseName')}>
        <Pairs
          rows={[
            [t('ioBrowser.node'), browseName.node],
            [t('ioBrowser.namespace'), browseName.namespace],
          ]}
        />
      </Section>

      <Section title={t('ioBrowser.dataType')}>
        <Pairs
          rows={[
            [t('ioBrowser.type'), node?.dataType || t('ioBrowser.none')],
            [t('ioBrowser.extendedType'), t('ioBrowser.none')],
          ]}
        />
      </Section>

      <Section title={t('ioBrowser.identifier')} divider={false}>
        <Pairs
          rows={[
            [t('ioBrowser.node'), identifier.node],
            [t('ioBrowser.namespace'), identifier.namespace],
          ]}
        />
      </Section>
    </>
  )
}
