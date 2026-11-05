import { Timer } from 'lucide-react';
import type { PouringTimer } from '../../../../scada_platform/frontend/src/types/scada';

export function formatDuration(totalSeconds: number) {
  const seconds = Math.abs(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((value) => String(value).padStart(2, '0')).join(':');
}

export function LiquidLevelIndicator({ furnace, level, rawMm, compact = false }: { furnace?: string; level?: number | null; rawMm?: number | null; compact?: boolean }) {
  const hasData = typeof level === 'number';
  const safeLevel = hasData ? Math.max(0, Math.min(level, 100)) : 0;
  return <div className={`liquid-indicator ${compact ? 'is-compact' : ''}`}>
    <div className="furnace-level" role="img" aria-label={hasData ? `${safeLevel}% molten aluminium level for ${furnace ?? 'active furnace'}` : 'Molten aluminium level unavailable'}>
      <i className="furnace-rim" />
      <div className="furnace-chamber">
        <div className="molten-aluminum" style={{ height: `${safeLevel}%` }}><i /></div>
        <span className="level-mark mark-75" />
        <span className="level-mark mark-50" />
        <span className="level-mark mark-25" />
      </div>
      <i className="furnace-base" />
    </div>
    <div><span>Active furnace</span><strong>{furnace ?? '--'} <b>{hasData ? `${safeLevel}%` : '--'}</b></strong><small>{typeof rawMm === 'number' ? `Sensor ${rawMm.toFixed(0)} mm` : hasData ? 'Actual aluminium level' : 'Level data unavailable'}</small></div>
  </div>;
}

export function PouringTimerDisplay({ timer, compact = false }: { timer?: PouringTimer; compact?: boolean }) {
  const status = timer?.status ?? 'IDLE';
  const value = timer?.remainingSeconds ?? 0;
  return <div className={`pouring-timer status-${status.toLowerCase()} ${compact ? 'is-compact' : ''}`}>
    <i className="process-beacon"><Timer size={compact ? 13 : 16}/></i>
    <div><span>{status === 'OVERDUE' ? 'Pouring overdue' : 'Pouring time left'}</span><strong>{formatDuration(value)}</strong><small>{status === 'IDLE' ? 'Waiting for cycle' : `${Math.round((timer?.durationSeconds ?? 14400) / 3600)} hour cycle`}</small></div>
  </div>;
}
