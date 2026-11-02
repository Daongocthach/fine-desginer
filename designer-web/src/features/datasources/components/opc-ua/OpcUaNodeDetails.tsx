import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DetailBadge, DetailList, DetailSection } from '@/common/components/ui/detail-list'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode, OpcUaNodeValue } from '../../types'
import { formatNodeValue, nodeTypeLabel, parseBrowseName, parseNodeIdentifier } from '../../utils/opc-ua.utils'

interface OpcUaNodeDetailsProps {
  node: OpcUaBrowseNode
  /** Value the connection returned for the node. */
  value?: OpcUaNodeValue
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

/** Current value of a variable, as returned by the connection, with its types. */
function NodeValue({ node, value, error }: { node: OpcUaBrowseNode; value?: OpcUaNodeValue; error?: string }) {
  const { t } = useTranslation()
  const typeRows = [
    {
      label: t('ioBrowser.dataType'),
      value: node.dataType ? <DetailBadge tone="primary">{node.dataType.toUpperCase()}</DetailBadge> : '—',
      title: node.dataType ?? undefined,
    },
    { label: t('ioBrowser.type'), value: nodeTypeLabel(node, t) },
  ]
  let body: ReactNode
  if (node.readable === false) {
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
                className={cn('text-sm font-semibold', good ? 'text-foreground' : 'text-muted-foreground')}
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
              <span className={cn('inline-flex items-center gap-1.5', good ? 'text-success' : 'text-warning')}>
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', good ? 'bg-success' : 'bg-warning')}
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
          ...typeRows,
        ]}
      />
    )
  }
  return (
    <DetailSection title={t('ioBrowser.currentValue')}>
      <div aria-live="polite" className="space-y-2.5">
        {body}
        {!value && <DetailList rows={typeRows} />}
      </div>
    </DetailSection>
  )
}

/** Properties of the selected variable, as shown by OPC UA clients. */
export function OpcUaNodeDetails({ node, value, valueError }: OpcUaNodeDetailsProps) {
  const { t } = useTranslation()
  const browseName = parseBrowseName(node)
  const identifier = parseNodeIdentifier(node)
  const name = node.displayName || node.browseName

  return (
    <div className="space-y-6">
      <SimpleTooltip content={name}>
        <p className="truncate text-lg font-semibold text-foreground">{name}</p>
      </SimpleTooltip>

      <NodeValue node={node} value={value} error={valueError} />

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
