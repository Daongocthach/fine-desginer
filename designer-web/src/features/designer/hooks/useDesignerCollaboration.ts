import { useEffect, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import {
  screenCollaborationSocket,
  type ScreenCollaborationSocket,
} from '../services/screen-collaboration-socket.service'
import { useCollaborationStore } from '../stores/collaboration.store'
import { useDesignerStoreApi, type DesignerState, type DesignerStoreApi } from '../stores/designer.store'
import type { CollaborationPeer, DesignChanges, DesignerSnapshot, ProjectChangeScope } from '../types'
import { applyDesignChanges, changedKeys, diffDocument, withoutPending } from '../utils/collaboration.utils'
import { mergeInvalidations, projectChangeInvalidations, type ProjectChange } from '../utils/project-changes.utils'

/** Local edits are relayed at most this often (drags dispatch on every pointer move). */
export const COLLAB_CHANGES_FLUSH_MS = 40
/** Relayed changes kept for re-applying after a reload (see `relayLog`). */
const MAX_RELAY_LOG = 2_000
/** Selection changes are relayed at most this often. */
const SELECTION_FLUSH_MS = 80
const ALL_PROJECT_SCOPES: ProjectChangeScope[] = [
  'project',
  'screens',
  'tags',
  'datasources',
  'symbols',
  'code',
  'localization',
  'members',
  'runtime',
  'database-connections',
  'library',
  'agent-drafts',
]
/** Project changes arriving together (e.g. a bulk tag import) refetch once. */
export const PROJECT_CHANGES_FLUSH_MS = 150
/** After a save conflict, how long to wait for the `saved` notices that explain it. */
const CONFLICT_SETTLE_MS = 600

/** What autosave needs from collaboration. */
export interface DesignerCollaboration {
  /** Peer id to send with a save, while this editor's changes reach the other editors. */
  clientId: () => string | undefined
  /**
   * Called when a save based on `rejectedVersion` was rejected because the
   * screen changed elsewhere. Resolves true when newer versions were saved by
   * collaborators whose changes this editor already shows: the latest of them
   * is adopted and the save can simply be repeated on top of it.
   */
  resolveConflict: (rejectedVersion: number) => Promise<boolean>
  /** Autosave registers its "save now" function (used when someone joins). */
  registerFlush: (flush: (() => void) | null) => void
}

const snapshotOf = (state: Pick<DesignerState, 'screen' | 'widgets'>): DesignerSnapshot => ({
  screen: state.screen,
  widgets: state.widgets,
})

/** Adopts trusted versions that directly follow the one the editor is based on; true when one was adopted. */
function adoptTrustedVersions(store: DesignerStoreApi, trusted: ReadonlySet<number>): boolean {
  const state = store.getState()
  let version = state.serverVersion
  while (trusted.has(version + 1)) version += 1
  if (version === state.serverVersion) return false
  state.actions.adoptServerVersion(version)
  return true
}

const isClean = (state: DesignerState) => state.saveState === 'idle' || state.saveState === 'saved'

/**
 * Real-time collaboration on the open screen, like Figma: every editor of the
 * screen sees the others' cursors, selections and edits as they happen.
 *
 * - Local edits are diffed field by field and relayed through the socket.
 *   Remote edits are applied without an undo step and without saving; the
 *   editor who made them saves them. Values this editor changed and the
 *   server has not acknowledged yet win over relayed ones, so all editors
 *   converge on the order in which the server relayed the changes.
 * - Saves stay whole-document saves with a design version. A version stored
 *   by a collaborator whose changes this editor shows is adopted without a
 *   reload; any other newer version (AI apply, another language, a peer that
 *   was editing before this editor joined) reloads a clean editor or ends in
 *   the usual conflict.
 */
export function useDesignerCollaboration(
  screenId: string,
  locale: string | undefined,
  socket: ScreenCollaborationSocket = screenCollaborationSocket,
  /**
   * Called when the AI designer or an MCP client stored a newer version;
   * returns true when it loads that version itself (instead of a plain reload).
   */
  onAgentSaved?: (designVersion: number) => boolean,
): DesignerCollaboration {
  const store = useDesignerStoreApi()
  const onAgentSavedRef = useRef(onAgentSaved)
  useEffect(() => {
    onAgentSavedRef.current = onAgentSaved
  }, [onAgentSaved])
  const queryClient = useQueryClient()
  const localeRef = useRef<string | null>(locale ?? null)
  const flushRef = useRef<(() => void) | null>(null)
  const selfPeerIdRef = useRef<string | null>(null)
  /** Versions stored by collaborators whose changes this editor shows. */
  const trustedVersionsRef = useRef(new Set<number>())

  useEffect(() => {
    localeRef.current = locale ?? null
    socket.setLocale(locale ?? null)
  }, [locale, socket])

  useEffect(() => {
    const collaboration = useCollaborationStore.getState()
    const { actions } = store.getState()
    let baseline = snapshotOf(store.getState())
    let canEdit = false
    let applyingRemote = false
    let changesTimer: ReturnType<typeof setTimeout> | undefined
    let selectionTimer: ReturnType<typeof setTimeout> | undefined
    let projectTimer: ReturnType<typeof setTimeout> | undefined
    let projectChanges: ProjectChange[] = []
    let joinedBefore = false
    const refetchProjectChanges = () => {
      projectTimer = undefined
      const changes = projectChanges
      projectChanges = []
      const projectId = store.getState().screen?.projectId
      if (!projectId) return
      for (const filters of mergeInvalidations(
        changes.map((change) => projectChangeInvalidations(change, projectId, screenId)),
      ))
        void queryClient.invalidateQueries(filters)
    }
    /** Changed keys sent but not acknowledged yet → sequence number of their last send. */
    const pending = new Map<string, number>()
    /** Other editors in the room and their locales. */
    const peers = new Map<string, CollaborationPeer>()
    /** Peers whose saves contain only changes this editor received. */
    const trustedPeers = new Set<string>()
    /** Peers whose relayed changes have not been saved by them yet. */
    const unsavedFrom = new Set<string>()
    /**
     * Relayed changes, in arrival order, that may be missing from the stored
     * design. A design loaded from the server is brought up to date by applying
     * them again (in order, so the last relayed value wins). Trimmed when a
     * save is known to contain them: this editor's own saves, and saves of
     * peers whose changes match what this editor shows.
     */
    let relayLog: Array<{ locale: string | null; changes: DesignChanges; arrival: number }> = []
    let arrivals = 0
    /** Arrival counter when this editor's current save started: older entries are in that save. */
    let arrivalsAtSaveStart = 0

    /** Applies remote changes as such: no undo step, no save, not relayed again. */
    const applyRemote = (changes: DesignChanges) => {
      applyingRemote = true
      try {
        actions.applyRemoteChanges(changes)
      } finally {
        applyingRemote = false
      }
    }
    const trustedVersions = trustedVersionsRef.current
    trustedVersions.clear()

    const refreshScreen = () => void queryClient.invalidateQueries({ queryKey: screenKeys.detail(screenId) })

    const sendChanges = () => {
      clearTimeout(changesTimer)
      changesTimer = undefined
      // Offline: keep the baseline, so everything is sent once the room is joined again.
      if (!socket.isJoined()) return
      const current = snapshotOf(store.getState())
      const changes = diffDocument(baseline, current)
      baseline = current
      if (!changes || !canEdit) return
      const seq = socket.sendChanges(changes)
      if (seq === null) return
      for (const key of changedKeys(changes)) pending.set(key, seq)
    }

    const sendSelection = () => {
      clearTimeout(selectionTimer)
      selectionTimer = undefined
      socket.sendSelection(store.getState().selectedIds)
    }

    const unsubscribeStore = store.subscribe((state, previous) => {
      if (state.documentEpoch !== previous.documentEpoch) {
        // A stored design replaced the document: nothing to relay. It lacks
        // the changes peers relayed but did not save yet; apply them again so
        // this editor shows what the peers show.
        clearTimeout(changesTimer)
        changesTimer = undefined
        pending.clear()
        relayLog = relayLog.filter((entry) => entry.locale === localeRef.current)
        for (const entry of relayLog) applyRemote(entry.changes)
        baseline = snapshotOf(store.getState())
        return
      }
      if (state.saveState === 'saving' && previous.saveState !== 'saving') arrivalsAtSaveStart = arrivals
      if (applyingRemote) return
      if ((state.widgets !== previous.widgets || state.screen !== previous.screen) && !changesTimer)
        changesTimer = setTimeout(sendChanges, COLLAB_CHANGES_FLUSH_MS)
      if (state.selectedIds !== previous.selectedIds && !selectionTimer)
        selectionTimer = setTimeout(sendSelection, SELECTION_FLUSH_MS)
    })

    const leave = socket.join(screenId, localeRef.current, {
      onJoined: ({ peerId, canEdit: editable, peers: joinedPeers }) => {
        canEdit = editable
        selfPeerIdRef.current = peerId
        pending.clear()
        trustedPeers.clear()
        unsavedFrom.clear()
        relayLog = []
        peers.clear()
        for (const peer of joinedPeers) peers.set(peer.peerId, peer)
        useCollaborationStore.getState().setJoined(peerId, joinedPeers)
        // Edits made while offline, then where this editor points.
        sendChanges()
        sendSelection()
        // Saves missed while offline show up as a newer design version.
        refreshScreen()
        // Project changes missed while offline: refetch everything shown.
        if (joinedBefore) for (const scope of ALL_PROJECT_SCOPES) projectChanges.push({ scope, screenId: null })
        joinedBefore = true
        if (projectChanges.length) projectTimer ??= setTimeout(refetchProjectChanges, PROJECT_CHANGES_FLUSH_MS)
      },
      onPeerJoined: (peer) => {
        peers.set(peer.peerId, peer)
        useCollaborationStore.getState().upsertPeer(peer)
        // It loaded the stored design after this editor joined, and sees every change from now on.
        trustedPeers.add(peer.peerId)
        // Store pending edits now, so the newcomer does not start from an older design.
        if (!isClean(store.getState())) flushRef.current?.()
      },
      onPeerUpdated: (peer) => {
        peers.set(peer.peerId, peer)
        useCollaborationStore.getState().upsertPeer(peer)
      },
      onPeerLeft: (peerId) => {
        peers.delete(peerId)
        useCollaborationStore.getState().removePeer(peerId)
        trustedPeers.delete(peerId)
        // It left before saving what it relayed: this editor stores it.
        if (unsavedFrom.delete(peerId) && canEdit) actions.markDirty()
      },
      onCursor: (peerId, cursor) => useCollaborationStore.getState().setCursor(peerId, cursor),
      onSelection: (peerId, ids) => useCollaborationStore.getState().setSelection(peerId, ids),
      onChanges: (peerId, changes, changeLocale) => {
        // Texts of another language must not land in this document; its save reloads us instead.
        if (changeLocale !== localeRef.current) return
        unsavedFrom.add(peerId)
        arrivals += 1
        relayLog.push({ locale: changeLocale, changes, arrival: arrivals })
        if (relayLog.length > MAX_RELAY_LOG) relayLog = relayLog.slice(-MAX_RELAY_LOG)
        // Local edits first: the baseline must not contain remote values as local ones.
        sendChanges()
        const applicable = withoutPending(changes, pending)
        if (!applicable) return
        applyRemote(applicable)
        baseline = applyDesignChanges(baseline, applicable)
        const state = store.getState()
        if (baseline.widgets !== state.widgets || baseline.screen !== state.screen) baseline = snapshotOf(state)
      },
      onAck: (clientSeq) => {
        for (const [key, seq] of pending) if (seq <= clientSeq) pending.delete(key)
      },
      onSaved: ({ designVersion, locale: savedLocale, clientId, source }) => {
        if (clientId && clientId === selfPeerIdRef.current) {
          trustedVersions.add(designVersion)
          // This save stored what peers had relayed before it started.
          const stored = arrivalsAtSaveStart
          relayLog = relayLog.filter((entry) => entry.arrival > stored)
          return
        }
        const fromPeer = clientId ? peers.get(clientId) : undefined
        if (fromPeer && clientId) unsavedFrom.delete(clientId)
        if (fromPeer && clientId && trustedPeers.has(clientId) && savedLocale === localeRef.current) {
          trustedVersions.add(designVersion)
          adoptTrustedVersions(store, trustedVersions)
          // Its design matched this one: what was relayed so far is stored.
          relayLog = []
          return
        }
        // From now on this peer's design is stored; its next saves can be adopted.
        if (fromPeer && clientId && savedLocale === localeRef.current) trustedPeers.add(clientId)
        // AI changes are loaded as an undoable step when the editor is clean.
        if (source === 'agent' && onAgentSavedRef.current?.(designVersion)) return
        // Not explained by relayed changes: a clean editor reloads (useDesignerRemoteSync).
        refreshScreen()
      },
      onProjectChanged: (scope, changedScreenId) => {
        projectChanges.push({ scope, screenId: changedScreenId })
        projectTimer ??= setTimeout(refetchProjectChanges, PROJECT_CHANGES_FLUSH_MS)
      },
      onDisconnected: () => {
        selfPeerIdRef.current = null
        pending.clear()
        trustedPeers.clear()
        unsavedFrom.clear()
        relayLog = []
        peers.clear()
        useCollaborationStore.getState().reset()
      },
    })

    return () => {
      clearTimeout(changesTimer)
      clearTimeout(selectionTimer)
      clearTimeout(projectTimer)
      unsubscribeStore()
      leave()
      selfPeerIdRef.current = null
      collaboration.reset()
    }
  }, [queryClient, screenId, socket, store])

  return useMemo<DesignerCollaboration>(
    () => ({
      clientId: () => (socket.isJoined() ? (selfPeerIdRef.current ?? undefined) : undefined),
      resolveConflict: async (rejectedVersion) => {
        const advanced = () => {
          adoptTrustedVersions(store, trustedVersionsRef.current)
          return store.getState().serverVersion > rejectedVersion
        }
        if (!socket.isJoined()) return false
        if (advanced()) return true
        // The rejected save may have raced the collaborator's `saved` notice.
        await new Promise((resolve) => setTimeout(resolve, CONFLICT_SETTLE_MS))
        return socket.isJoined() && advanced()
      },
      registerFlush: (flush) => {
        flushRef.current = flush
      },
    }),
    [socket, store],
  )
}
