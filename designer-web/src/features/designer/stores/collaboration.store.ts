import { create } from 'zustand'
import type { CollaborationPeer, CollaborationPeerState } from '../types/collaboration.types'

interface CollaborationState {
  /** This tab's peer id while in the room of the open screen. */
  selfPeerId: string | null
  /** Other editors of the open screen, by peer id. */
  peers: Record<string, CollaborationPeerState>
  setJoined: (selfPeerId: string, peers: CollaborationPeer[]) => void
  upsertPeer: (peer: CollaborationPeer) => void
  removePeer: (peerId: string) => void
  setCursor: (peerId: string, cursor: { x: number; y: number } | null) => void
  setSelection: (peerId: string, ids: string[]) => void
  reset: () => void
}

const toState = (peer: CollaborationPeer, previous?: CollaborationPeerState): CollaborationPeerState => ({
  ...peer,
  cursor: previous?.cursor ?? null,
  selectedIds: previous?.selectedIds ?? [],
})

/**
 * Who else edits the open screen and where they point. Only one screen is
 * open per tab, so one store serves the designer; it is reset when the
 * screen closes.
 */
export const useCollaborationStore = create<CollaborationState>()((set) => ({
  selfPeerId: null,
  peers: {},
  setJoined: (selfPeerId, peers) =>
    set({ selfPeerId, peers: Object.fromEntries(peers.map((peer) => [peer.peerId, toState(peer)])) }),
  upsertPeer: (peer) =>
    set((state) => ({ peers: { ...state.peers, [peer.peerId]: toState(peer, state.peers[peer.peerId]) } })),
  removePeer: (peerId) =>
    set((state) => {
      if (!state.peers[peerId]) return state
      const peers = { ...state.peers }
      delete peers[peerId]
      return { peers }
    }),
  setCursor: (peerId, cursor) =>
    set((state) => {
      const peer = state.peers[peerId]
      return peer ? { peers: { ...state.peers, [peerId]: { ...peer, cursor } } } : state
    }),
  setSelection: (peerId, selectedIds) =>
    set((state) => {
      const peer = state.peers[peerId]
      return peer ? { peers: { ...state.peers, [peerId]: { ...peer, selectedIds } } } : state
    }),
  reset: () => set({ selfPeerId: null, peers: {} }),
}))

export const selectCollaborationPeers = (state: CollaborationState) => state.peers
