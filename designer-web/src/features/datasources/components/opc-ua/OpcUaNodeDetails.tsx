import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { OpcUaBrowseNode, OpcUaNodeValue } from '../../types'
import {
  formatNodeValue,
  isVariableNode,
  nodeTypeLabel,
  parseBrowseName,
  parseNodeIdentifier,
} from '../../utils/opc-ua.utils'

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

interface OpcUaNodeDetailsProps {
  node: OpcUaBrowseNode | null
  /** Value the connection returned for the node; omit to hide the section. */
  value?: OpcUaNodeValue
  /** Whether values are shown at all (read-only browsing). */
  showValue?: boolean
  valueError?: string
}

/** Current value of a variable, as returned by the connection. */
function NodeValue({ node, value, error }: { node: OpcUaBrowseNode | null; value?: OpcUaNodeValue; error?: string }) {
  const { t } = useTranslation()
  let body: ReactNode
  if (!node || !isVariableNode(node)) {
    body = <p className="text-xs text-muted-foreground">{t('ioBrowser.selectVariableHint')}</p>
  } else if (node.readable === false) {
    body = <p className="text-xs text-muted-foreground">{t('ioBrowser.notReadable')}</p>
  } else if (error && !value) {
    body = (
      <p className="text-xs text-destructive" role="alert">
        {error}
      </p>
    )
  } else if (!value) {
    body = (
      <p className="text-xs text-muted-foreground" role="status">
        {t('ioBrowser.readingValue')}
      </p>
    )
  } else {
    const good = value.quality.startsWith('Good')
    const timestamp = new Date(value.timestamp)
    body = (
      <Pairs
        rows={[
          [
            t('ioBrowser.value'),
            <span className={good ? 'font-semibold text-sky-700 dark:text-sky-300' : 'text-muted-foreground'}>
              {formatNodeValue(value.value, 2_000)}
            </span>,
          ],
          [
            t('ioBrowser.quality'),
            <span className={good ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
              {value.quality}
            </span>,
          ],
          [t('ioBrowser.sourceTime'), Number.isNaN(timestamp.getTime()) ? value.timestamp : timestamp.toLocaleString()],
        ]}
      />
    )
  }
  return (
    <Section title={t('ioBrowser.currentValue')}>
      <div aria-live="polite">{body}</div>
    </Section>
  )
}

/** Properties of the selected node, as shown by OPC UA clients. */
export function OpcUaNodeDetails({ node, value, showValue = false, valueError }: OpcUaNodeDetailsProps) {
  const { t } = useTranslation()
  const browseName = parseBrowseName(node)
  const identifier = parseNodeIdentifier(node)

  return (
    <>
      {showValue && <NodeValue node={node} value={value} error={valueError} />}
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
