import { useEffect, useState } from 'react';
import { useAuth } from '../../../../scada_platform/frontend/src/auth/AuthContext';
import { castingSets } from '../data/mockData';
import type { CastingSet } from '../../../../scada_platform/frontend/src/types/scada';

interface Snapshot {
  sets?: CastingSet[];
}

interface MoldResponse {
  molds: Record<string, string>;
}

const STALE_AFTER_MS = 10_000;

function machineWithoutLiveData(machine: CastingSet['castingMachines'][number]) {
  return {
    ...machine,
    status: 'UNKNOWN' as const,
    mode: machine.mode ? 'UNKNOWN' as const : undefined,
    cycleCount: 0,
    productionQuantity: 0,
    temperatures: machine.temperatures.map((point) => ({ ...point, value: null, status: 'NO_DATA' as const })),
    temperatureSource: 'NO_DATA' as const,
  };
}

function setWithoutLiveData(fallback: CastingSet, lastUpdate?: string): CastingSet {
  return {
    ...fallback,
    connection: 'DISCONNECTED',
    lastUpdate,
    liquidLevel: null,
    liquidLevelRawMm: null,
    furnaces: [],
    gbf: { code: '', status: 'UNKNOWN', isComplete: false },
    pouring: { durationSeconds: 14400, remainingSeconds: null, status: 'IDLE' },
    castingMachines: fallback.castingMachines.map(machineWithoutLiveData),
  };
}

function mergeSnapshot(snapshot: Snapshot): CastingSet[] {
  return castingSets.map((fallback, setIndex) => {
    if (setIndex > 2) return fallback;
    const live = snapshot.sets?.find((candidate) => candidate.id === fallback.id);
    if (!live || live.connection !== 'CONNECTED') return setWithoutLiveData(fallback, live?.lastUpdate);
    return {
      ...fallback,
      connection: live.connection,
      lastUpdate: live.lastUpdate,
      liquidLevel: live.liquidLevel ?? null,
      liquidLevelRawMm: live.liquidLevelRawMm ?? null,
      gbf: live.gbf ?? fallback.gbf,
      pouring: live.pouring ?? fallback.pouring,
      furnaces: live.furnaces ?? [],
      castingMachines: fallback.castingMachines.map((machine, index) => {
        const liveMachine = live.castingMachines?.[index];
        if (!liveMachine) return machineWithoutLiveData(machine);
        const temperatures = Array.isArray(liveMachine.temperatures)
          ? liveMachine.temperatures
          : machine.temperatures.map((point) => ({ ...point, value: null, status: 'NO_DATA' as const }));
        return {
          ...machine,
          ...liveMachine,
          name: machine.name,
          moldId: machine.moldId,
          status: liveMachine.status ?? 'UNKNOWN',
          productCode: liveMachine.productCode ?? machine.productCode,
          cycleCount: liveMachine.cycleCount ?? 0,
          cavityCount: liveMachine.cavityCount ?? 0,
          productionQuantity: liveMachine.productionQuantity ?? 0,
          temperatures,
          temperatureSource: temperatures.some((point) => point.value !== null) ? 'LIVE' as const : 'NO_DATA' as const,
        };
      }),
    };
  });
}

export function useAluminiumRealtime() {
  const { token } = useAuth();
  const [sets, setSets] = useState<CastingSet[]>(() => castingSets.map((set, index) =>
    index <= 2 ? setWithoutLiveData(set) : set));

  useEffect(() => {
    if (!token) return;
    const accessToken: string = token;
    let stopped = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let moldTimer: number | null = null;
    let staleTimer: number | null = null;
    let lastSnapshotAt = 0;

    function applySnapshot(snapshot: Snapshot) {
      lastSnapshotAt = Date.now();
      if (!stopped) setSets((current) => {
        const knownMolds = new Map(current.flatMap((set) =>
          set.castingMachines.map((machine) => [machine.name, machine.moldId] as const)));
        return mergeSnapshot(snapshot).map((set) => ({
          ...set,
          castingMachines: set.castingMachines.map((machine) => ({
            ...machine,
            moldId: knownMolds.get(machine.name) ?? machine.moldId,
          })),
        }));
      });
    }

    function markDisconnected() {
      if (!stopped) setSets((current) => current.map((set, index) =>
        index <= 2 ? { ...set, connection: 'DISCONNECTED' } : set));
    }

    async function loadLatest() {
      try {
        const response = await fetch('/api/aluminium-casting/realtime', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (response.ok) applySnapshot(await response.json() as Snapshot);
      } catch {
        markDisconnected();
      }
    }

    async function loadMolds() {
      const names = castingSets.slice(0, 3).flatMap((set) => set.castingMachines.map((machine) => machine.name));
      try {
        const response = await fetch(`/api/device-molds?names=${encodeURIComponent(names.join(','))}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok) return;
        const payload = await response.json() as MoldResponse;
        if (!stopped) setSets((current) => current.map((set) => ({
          ...set,
          castingMachines: set.castingMachines.map((machine) => ({
            ...machine,
            moldId: payload.molds[machine.name] ?? machine.moldId,
          })),
        })));
      } catch {
        // Keep the last known mold code until the device API recovers.
      }
    }

    function connect() {
      if (stopped) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/aluminium-casting?token=${encodeURIComponent(accessToken)}`,
      );
      socket.onmessage = (event) => {
        try {
          applySnapshot(JSON.parse(event.data) as Snapshot);
        } catch {
          // Ignore malformed frames; the next valid MQTT snapshot replaces them.
        }
      };
      socket.onclose = () => {
        markDisconnected();
        if (!stopped) reconnectTimer = window.setTimeout(connect, 3000);
      };
      socket.onerror = () => socket?.close();
    }

    void loadLatest();
    void loadMolds();
    moldTimer = window.setInterval(() => void loadMolds(), 30000);
    staleTimer = window.setInterval(() => {
      if (lastSnapshotAt > 0 && Date.now() - lastSnapshotAt > STALE_AFTER_MS) markDisconnected();
    }, 2000);
    connect();
    return () => {
      stopped = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (moldTimer !== null) window.clearInterval(moldTimer);
      if (staleTimer !== null) window.clearInterval(staleTimer);
      socket?.close();
    };
  }, [token]);

  return sets;
}
