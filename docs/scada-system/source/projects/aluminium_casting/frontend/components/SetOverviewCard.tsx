import { CheckCircle2, ChevronRight, Factory, RadioTower } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CastingSet } from '../../../../scada_platform/frontend/src/types/scada';
import { LiquidLevelIndicator, PouringTimerDisplay } from './ProcessIndicators';
import { StatusBadge } from '../../../../scada_platform/frontend/src/components/StatusBadge';

export function SetOverviewCard({ set }: { set: CastingSet }) {
  if (set.status === 'NOT_COMMISSIONED') {
    return <article className="set-card not-commissioned"><Factory size={32}/><h2>{set.name}</h2><StatusBadge value="NOT_COMMISSIONED"/><p>Equipment and data source have not been configured.</p></article>;
  }

  const supply = set.furnaces.find((item) => item.isSupplying);
  const running = set.castingMachines.filter((item) => item.status === 'RUNNING').length;

  return (
    <Link to={`/projects/aluminium-casting/${set.id}`} className="set-card active-set">
      <div className="set-card-top"><div><span className="eyebrow">PRODUCTION AREA</span><h2>{set.name}</h2></div><StatusBadge value={set.connection}/></div>
      <div className="protocol"><RadioTower size={16}/>{set.plcType}</div>
      <div className="set-process-overview">
        <LiquidLevelIndicator furnace={supply?.id} level={set.liquidLevel} rawMm={set.liquidLevelRawMm} compact/>
        <div className={`gbf-indicator ${set.gbf?.isComplete ? 'is-complete' : ''}`}><i><CheckCircle2 size={14}/></i><div><span>GBF batch</span><strong>{set.gbf?.code ?? '--'}</strong><small>{set.gbf?.isComplete ? 'Batch complete' : set.gbf?.status ?? 'Unknown'}</small></div></div>
        <PouringTimerDisplay timer={set.pouring} compact/>
      </div>
      <div className="overview-furnaces">{set.furnaces.map((furnace) => <div key={furnace.id} className={furnace.isSupplying ? 'active' : ''}><span>{furnace.id}</span><strong>{furnace.liquidActual.toFixed(1)}&deg;</strong></div>)}</div>
      <div className="overview-machines">{set.castingMachines.map((machine) => <div key={machine.id}><span>{machine.name.replace('CASTING ', '')}</span><StatusBadge value={machine.status}/><strong>{machine.productCode}</strong><small>{machine.cycleCount.toLocaleString()} cycles &times; {machine.cavityCount} cavities = <b>{machine.productionQuantity.toLocaleString()} pcs</b></small></div>)}</div>
      <div className="set-footer"><span>Machines running: <b>{running}/2</b> &middot; Products: <b>{new Set(set.castingMachines.map((machine) => machine.productCode)).size}</b></span><ChevronRight size={22}/></div>
    </Link>
  );
}
