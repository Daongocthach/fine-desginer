import { ArrowLeft, ArrowRight, Boxes, TriangleAlert } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { getWorkshopProjects, workshops } from '../data/platformData';
import { StatusBadge } from '../components/StatusBadge';

export function WorkshopOverviewPage() {
  const { workshopId } = useParams();
  const workshop = workshops.find((item) => item.id === workshopId);
  if (!workshop) return <Navigate to="/" replace/>;

  const projects = getWorkshopProjects(workshop.id);
  const alarms = projects.reduce((total, project) => total + project.activeAlarms, 0);

  return <>
    <div className="page-title"><div><Link className="back-button" to="/"><ArrowLeft size={18}/> Plant overview</Link><span className="eyebrow">WORKSHOP OVERVIEW</span><h1>{workshop.name}</h1><p>{workshop.description}</p></div><div className="live-pill"><i/> WORKSHOP ONLINE</div></div>
    <section className="summary-strip">
      <div><Boxes/><span>SCADA projects</span><strong>{projects.length}</strong></div>
      <div><Boxes/><span>Running</span><strong>{projects.filter((project) => project.status === 'RUNNING').length}</strong></div>
      <div><Boxes/><span>In development</span><strong>{projects.filter((project) => project.status === 'DEVELOPMENT').length}</strong></div>
      <div><TriangleAlert/><span>Active alarms</span><strong>{alarms}</strong></div>
    </section>
    <section className="project-grid">
      {projects.map((project) => <Link key={project.id} to={project.route} className="project-card">
        <div className="project-card-top"><div><span className="eyebrow">SCADA PROJECT</span><h2>{project.name}</h2></div><StatusBadge value={project.status === 'RUNNING' ? 'RUNNING' : 'NOT_COMMISSIONED'}/></div>
        <p>{project.description}</p>
        <div className="platform-stats"><span><b>{project.activeSets}</b> active sets</span><span><b>{project.totalSets}</b> total sets</span><span><b>{project.activeAlarms}</b> alarms</span></div>
        <ArrowRight className="platform-arrow" size={24}/>
      </Link>)}
    </section>
  </>;
}
