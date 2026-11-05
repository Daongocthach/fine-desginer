import { Activity, Factory, Flame, Gauge } from 'lucide-react';
import { SetOverviewCard } from '../components/SetOverviewCard';
import { useAluminiumRealtime } from '../hooks/useAluminiumRealtime';

export function OverviewPage() {
  const castingSets = useAluminiumRealtime();
  const active = castingSets.filter((set) => set.status === 'ACTIVE');
  const machines = active.flatMap((set) => set.castingMachines);
  return <>
    <div className="page-title"><div><span className="eyebrow">WORKSHOP 9 - ALUMINIUM CASTING PRODUCTION</span><h1>Aluminium Casting Monitoring System</h1><p>Realtime furnace temperature, mold temperature and machine status monitoring</p></div><div className="live-pill"><i/> LIVE MONITORING</div></div>
    <section className="summary-strip">
      <div><Factory/><span>Active sets</span><strong>3 / 5</strong></div>
      <div><Activity/><span>Running machines</span><strong>{machines.filter(m => m.status === 'RUNNING').length} / 6</strong></div>
      <div><Flame/><span>Supplying furnaces</span><strong>3</strong></div>
      <div><Gauge/><span>Active alarms</span><strong>{machines.filter(m => m.status === 'ALARM').length}</strong></div>
    </section>
    <section className="sets-grid">{castingSets.map((set) => <SetOverviewCard key={set.id} set={set}/>)}</section>
  </>;
}
