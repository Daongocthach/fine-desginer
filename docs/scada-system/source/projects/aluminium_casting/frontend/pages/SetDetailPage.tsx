import { ArrowLeft, CheckCircle2, Clock3, Cpu, Waves } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { FurnaceCard } from '../components/FurnaceCard';
import { MachineCard } from '../components/MachineCard';
import { LiquidLevelIndicator, PouringTimerDisplay } from '../components/ProcessIndicators';
import { StatusBadge } from '../../../../scada_platform/frontend/src/components/StatusBadge';
import { useAluminiumRealtime } from '../hooks/useAluminiumRealtime';
import { useAuth } from '../../../../scada_platform/frontend/src/auth/AuthContext';
import { LiquidLevelCalibration } from '../components/LiquidLevelCalibration';

function formatUpdatedAt(value?: string) {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function SetDetailPage() {
  const castingSets = useAluminiumRealtime();
  const { token, hasPermission } = useAuth();
  const { setId } = useParams();
  const set = castingSets.find((item) => item.id === setId);
  if (!set) return <Navigate to="/projects/aluminium-casting" replace/>;
  if (set.status === 'NOT_COMMISSIONED') return <div className="empty-state"><h1>{set.name}</h1><StatusBadge value="NOT_COMMISSIONED"/><p>This production set is reserved for future implementation.</p><Link to="/projects/aluminium-casting"><ArrowLeft size={17}/> Back to overview</Link></div>;
  const supplying = set.furnaces.find((item) => item.isSupplying);
  return <div className="set-detail-page">
    <div className="detail-toolbar"><Link to="/projects/aluminium-casting" className="back-button"><ArrowLeft size={18}/> Project overview</Link><div className="detail-title"><h1>{set.name}</h1></div><div className="toolbar-status"><span><Cpu size={15}/>{set.plcType}</span><StatusBadge value={set.connection}/><span><Clock3 size={15}/>Updated {formatUpdatedAt(set.lastUpdate)}</span></div></div>
    <section className="set-kpis process-kpis">
      <div className="liquid-kpi"><LiquidLevelIndicator furnace={supplying?.id} level={set.liquidLevel} rawMm={set.liquidLevelRawMm}/>{set.id === 'set-3' && <LiquidLevelCalibration token={token} canEdit={hasPermission('config.edit')}/>}</div>
      <div className={`gbf-kpi ${set.gbf?.isComplete ? 'is-complete' : ''}`}><span>GBF batch</span><strong>{set.gbf?.code}</strong><small><i className="process-beacon"><CheckCircle2 size={13}/></i>{set.gbf?.isComplete ? 'GBF batch complete' : set.gbf?.status}</small></div>
      <div className="timer-kpi"><PouringTimerDisplay timer={set.pouring}/></div>
      <div><span>Machines running</span><strong>{set.castingMachines.filter(m => m.status === 'RUNNING').length} / 2</strong><small>Production state</small></div>
      <div><span>Data quality</span><strong>GOOD</strong><small><Waves size={14}/> Realtime PLC stream</small></div>
    </section>
    <section className={`furnace-grid count-${set.furnaces.length}`}>{set.furnaces.map((furnace) => <FurnaceCard key={furnace.id} furnace={furnace}/>)}</section>
    <section className="machines-grid">{set.castingMachines.map((machine) => <MachineCard key={machine.id} machine={machine}/>)}</section>
  </div>;
}
