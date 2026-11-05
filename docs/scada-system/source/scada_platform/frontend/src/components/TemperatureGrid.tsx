import type { TemperaturePoint } from '../types/scada';

export function TemperatureGrid({ points }: { points: TemperaturePoint[] }) {
  return (
    <div className="temperature-grid">
      {points.map((point) => (
        <div key={point.id} className="temp-cell">
          <div className="temp-cell-header"><span>{point.label}</span><small>&deg;C</small></div>
          <strong className={point.value != null && Math.abs(point.value) >= 100 ? 'wide-value' : undefined}>{point.value == null ? '--' : point.value.toFixed(1)}</strong>
        </div>
      ))}
    </div>
  );
}
