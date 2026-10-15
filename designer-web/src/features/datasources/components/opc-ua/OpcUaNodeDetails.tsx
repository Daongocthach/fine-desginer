import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode, OpcUaNodeValue } from '../../types'
import {
  formatNodeValue,
  isVariableNode,
  nodeTypeLabel,
  parseBrowseName,
  parseNodeIdentifier,
} from '../../utils/opc-ua.utils'

const SECTION_TITLE = 'text-[11px] font-semibold tracking-wide text-muted-foreground uppercase'

/** Label/value rows. */
function Pairs({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="space-y-2 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-mono break-all text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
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
      <div className="space-y-2">
        <p
          className={cn(
            'font-mono text-2xl font-semibold tracking-tight break-all tabular-nums',
            good ? 'text-foreground' : 'text-muted-foreground',
          )}
          aria-label={t('ioBrowser.value')}
        >
          {formatNodeValue(value.value, 2_000)}
        </p>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
          <span
            title={t('ioBrowser.quality')}
            className={cn(!good && 'font-medium text-amber-700 dark:text-amber-400')}
          >
            {value.quality}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums" title={t('ioBrowser.sourceTime')}>
            {Number.isNaN(timestamp.getTime()) ? value.timestamp : timestamp.toLocaleString()}
          </span>
        </div>
      </div>
    )
  }
  return (
    <section className="space-y-2 border-y border-border py-4">
      <h4 className={SECTION_TITLE}>{t('ioBrowser.currentValue')}</h4>
      <div aria-live="polite">{body}</div>
    </section>
  )
}

/** Properties of the selected node, as shown by OPC UA clients. */
export function OpcUaNodeDetails({ node, value, showValue = false, valueError }: OpcUaNodeDetailsProps) {
  const { t } = useTranslation()
  const browseName = parseBrowseName(node)
  const identifier = parseNodeIdentifier(node)
  const name = node ? node.displayName || node.browseName : t('ioBrowser.noneDisplayName')

  return (
    <div className="space-y-5">
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-foreground" title={name}>
          {name}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {nodeTypeLabel(node, t)}
          {node?.dataType && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="sr-only">{t('ioBrowser.dataType')}: </span>
              <span className="font-mono">{node.dataType}</span>
            </>
          )}
        </p>
      </div>

      {showValue && <NodeValue node={node} value={value} error={valueError} />}

      <Pairs
        rows={[
          [t('ioBrowser.identifier'), identifier.node],
          [t('ioBrowser.browseName'), browseName.node],
          [t('ioBrowser.namespace'), identifier.namespace],
        ]}
      />
    </div>
  )
}
