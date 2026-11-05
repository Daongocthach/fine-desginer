import { Droplets } from 'lucide-react';
import type { Furnace } from '../../../../scada_platform/frontend/src/types/scada';

export function FurnaceCard({ furnace }: { furnace: Furnace }) {
  return (
    <article className={`furnace-card ${furnace.isSupplying ? 'is-supplying' : ''}`}>
      <div className="card-heading">
        <div><h3>{furnace.id}</h3></div>
        {furnace.isSupplying && <span className="supply-label"><Droplets size={14}/> SUPPLYING</span>}
      </div>
      <div className="temperature-pairs">
        <div className="metric-block"><span>Liquid setting</span><strong>{furnace.liquidSetting.toFixed(1)} <small>&deg;C</small></strong></div>
        <div className="metric-block emphasis"><span>Liquid actual</span><strong>{furnace.liquidActual.toFixed(1)} <small>&deg;C</small></strong></div>
        <div className="metric-block"><span>Heater setting</span><strong>{furnace.heaterSetting.toFixed(1)} <small>&deg;C</small></strong></div>
        <div className="metric-block emphasis"><span>Heater actual</span><strong>{furnace.heaterActual.toFixed(1)} <small>&deg;C</small></strong></div>
      </div>
    </article>
  );
}
