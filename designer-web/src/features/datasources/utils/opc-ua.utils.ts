import type { TFunction } from 'i18next'
import type { TagPayload } from '@/features/tags/types'
import type { OpcUaBrowseNode } from '../types'

/** Tree key of the Objects folder, which the server browses when no node ID is given. */
export const ROOT_NODE_KEY = '__objects_root__'

export const ROOT_OBJECTS_NODE: OpcUaBrowseNode = {
  nodeId: 'i=85',
  browseName: '0:Objects',
  displayName: 'Objects',
  nodeClass: 'Folder',
  dataType: null,
  hasChildren: true,
  readable: true,
  writable: false,
}

export const TAG_NAME_MAX_LENGTH = 150

export function isVariableNode(node: OpcUaBrowseNode) {
  return node.nodeClass.toUpperCase() === 'VARIABLE'
}

export function isImportableVariable(node: OpcUaBrowseNode) {
  return isVariableNode(node) && Boolean(node.readable || node.writable)
}

export function canBrowseNode(node: OpcUaBrowseNode) {
  return node.hasChildren ?? ['OBJECT', 'VIEW', 'FOLDER'].includes(node.nodeClass.toUpperCase())
}

/** Display name used for the tree and as the default tag name (limited to the tag name length). */
export function nodeDisplayName(node: OpcUaBrowseNode) {
  const value = node.displayName.trim() || node.browseName.replace(/^\d+:/, '').trim() || node.nodeId
  return value.slice(0, TAG_NAME_MAX_LENGTH)
}

export function parseBrowseName(node: OpcUaBrowseNode | null) {
  if (!node) return { node: '<Node>', namespace: '<Namespace>' }
  const raw = node.browseName || ''
  const match = /^(\d+):(.*)$/.exec(raw)
  if (match) return { namespace: match[1], node: match[2] }
  return { namespace: '0', node: raw || node.displayName || '<Node>' }
}

export function parseNodeIdentifier(node: OpcUaBrowseNode | null) {
  if (!node) return { node: '<Node>', namespace: '<Namespace>' }
  const raw = node.nodeId || ''
  const match = /ns=(\d+);(.*)$/.exec(raw)
  if (match) return { namespace: match[1], node: match[2] }
  return { namespace: '0', node: raw || '<Node>' }
}

export function nodeTypeLabel(node: OpcUaBrowseNode | null, t: TFunction) {
  if (!node) return t('ioBrowser.noneType')
  switch ((node.nodeClass || '').toUpperCase()) {
    case 'VARIABLE':
      return t('ioBrowser.nodeTypeVariable')
    case 'OBJECT':
      return t('ioBrowser.nodeTypeObject')
    case 'METHOD':
      return t('ioBrowser.nodeTypeMethod')
    case 'VIEW':
      return t('ioBrowser.nodeTypeView')
    case 'FOLDER':
      return t('ioBrowser.nodeTypeFolder')
    default:
      return node.nodeClass || t('ioBrowser.nodeTypeObject')
  }
}

function accessFor(node: OpcUaBrowseNode) {
  if (node.readable && node.writable) return 'READ_WRITE'
  if (node.writable) return 'WRITE'
  return 'READ'
}

/** Payload creating a project tag bound to an OPC UA variable. */
export function tagPayloadFromNode(
  node: OpcUaBrowseNode,
  name: string,
  projectId: string,
  datasourceId: string,
): TagPayload {
  return {
    projectId,
    datasourceId,
    externalId: node.nodeId,
    name,
    address: node.nodeId,
    dataType: node.dataType && node.dataType.length <= 50 ? node.dataType : 'CUSTOM',
    access: accessFor(node),
    metadata: {
      protocol: 'OPC_UA',
      browseName: node.browseName,
      displayName: node.displayName,
      nodeClass: node.nodeClass,
      dataTypeNodeId: node.dataTypeNodeId,
      path: node.path,
    },
  }
}

/** Short text for a value returned by the connection (numbers, booleans, strings, arrays, structures). */
export function formatNodeValue(value: unknown, maxLength = 80): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)))
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}
