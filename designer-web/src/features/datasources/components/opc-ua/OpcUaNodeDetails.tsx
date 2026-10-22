import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DetailBadge, DetailList, DetailSection } from '@/common/components/ui/detail-list'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode, OpcUaNodeValue } from '../../types'
import {
  formatNodeValue,
  isVariableNode,
  nodeTypeLabel,
  parseBrowseName,
  parseNodeIdentifier,
} from '../../utils/opc-ua.utils'

interface OpcUaNodeDetailsProps {
  node: OpcUaBrowseNode | null
  /** Value the connection returned for the node; omit to hide the section. */
  value?: OpcUaNodeValue
  /** Whether values are shown at all (read-only browsing). */
  showValue?: boolean
  valueError?: string
}

/** Placeholder card used while no value can be listed. */
function ValueNote({
  children,
  tone = 'muted',
  role,
}: {
  children: ReactNode
  tone?: 'muted' | 'error'
  role?: string
}) {
  return (
    <p
      role={role}
      className={cn(
        'rounded-lg border border-dashed border-border px-3.5 py-3 text-xs',
        tone === 'error' ? 'border-destructive/40 text-destructive' : 'text-muted-foreground',
      )}
    >
      {children}
    </p>
  )
}

/** Current value of a variable, as returned by the connection. */
function NodeValue({ node, value, error }: { node: OpcUaBrowseNode | null; value?: OpcUaNodeValue; error?: string }) {
  const { t } = useTranslation()
  let body: ReactNode
  if (!node || !isVariableNode(node)) {
    body = <ValueNote>{t('ioBrowser.selectVariableHint')}</ValueNote>
  } else if (node.readable === false) {
    body = <ValueNote>{t('ioBrowser.notReadable')}</ValueNote>
  } else if (error && !value) {
    body = (
      <ValueNote tone="error" role="alert">
        {error}
      </ValueNote>
    )
  } else if (!value) {
    body = <ValueNote role="status">{t('ioBrowser.readingValue')}</ValueNote>
  } else {
    const good = value.quality.startsWith('Good')
    const timestamp = new Date(value.timestamp)
    body = (
      <DetailList
        rows={[
          {
            label: t('ioBrowser.value'),
            value: (
              <span
                className={cn('text-[13px] font-semibold', good ? 'text-foreground' : 'text-muted-foreground')}
                aria-label={t('ioBrowser.value')}
              >
                {formatNodeValue(value.value, 2_000)}
              </span>
            ),
            title: formatNodeValue(value.value, 2_000),
            mono: true,
          },
          {
            label: t('ioBrowser.quality'),
            value: (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5',
                  good ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', good ? 'bg-emerald-500' : 'bg-amber-500')}
                />
                {value.quality}
              </span>
            ),
            title: value.quality,
          },
          {
            label: t('ioBrowser.sourceTime'),
            value: Number.isNaN(timestamp.getTime()) ? value.timestamp : timestamp.toLocaleString(),
            mono: true,
          },
        ]}
      />
    )
  }
  return (
    <DetailSection title={t('ioBrowser.currentValue')}>
      <div aria-live="polite">{body}</div>
    </DetailSection>
  )
}

/** Properties of the selected node, as shown by OPC UA clients. */
export function OpcUaNodeDetails({ node, value, showValue = false, valueError }: OpcUaNodeDetailsProps) {
  const { t } = useTranslation()
  const browseName = parseBrowseName(node)
  const identifier = parseNodeIdentifier(node)
  const name = node ? node.displayName || node.browseName : t('ioBrowser.noneDisplayName')

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-lg font-semibold text-foreground" title={name}>
            {name}
          </p>
          {node?.dataType && (
            <DetailBadge tone="primary">
              <span className="sr-only">{t('ioBrowser.dataType')}: </span>
              {node.dataType.toUpperCase()}
            </DetailBadge>
          )}
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{nodeTypeLabel(node, t)}</p>
      </div>

      {showValue && <NodeValue node={node} value={value} error={valueError} />}

      <DetailSection title={t('ioBrowser.node')}>
        <DetailList
          rows={[
            { label: t('ioBrowser.identifier'), value: identifier.node, mono: true },
            { label: t('ioBrowser.browseName'), value: browseName.node, mono: true },
            { label: t('ioBrowser.namespace'), value: identifier.namespace, mono: true },
          ]}
        />
      </DetailSection>
    </div>
  )
}
