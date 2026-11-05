import { ArrowRight, Building2, Factory, Grid2X2, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { plant, scadaProjects, workshops } from '../data/platformData';

export function PlantOverviewPage() {
  const activeProjects = scadaProjects.filter((project) => project.status === 'RUNNING').length;
  const alarms = scadaProjects.reduce((total, project) => total + project.activeAlarms, 0);

  return <>
    <div className="page-title"><div><span className="eyebrow">PLANT OVERVIEW</span><h1>{plant.name}</h1><p>Select a workshop to view its SCADA projects</p></div><div className="live-pill"><i/> PLATFORM ONLINE</div></div>
    <section className="summary-strip">
      <div><Factory/><span>Workshops</span><strong>{workshops.length}</strong></div>
      <div><Grid2X2/><span>SCADA projects</span><strong>{scadaProjects.length}</strong></div>
      <div><Building2/><span>Running projects</span><strong>{activeProjects}</strong></div>
      <div><TriangleAlert/><span>Active alarms</span><strong>{alarms}</strong></div>
    </section>
    <section className="platform-grid">
      {workshops.map((workshop) => {
        const projects = scadaProjects.filter((project) => project.workshopId === workshop.id);
        const running = projects.filter((project) => project.status === 'RUNNING').length;
        return <Link key={workshop.id} to={`/workshops/${workshop.id}`} className="platform-card">
          <div><span className="eyebrow">WORKSHOP</span><h2>{workshop.name}</h2><p>{workshop.description}</p></div>
          <div className="platform-stats"><span><b>{projects.length}</b> projects</span><span><b>{running}</b> running</span></div>
          <ArrowRight className="platform-arrow" size={24}/>
        </Link>;
      })}
    </section>
  </>;
}
