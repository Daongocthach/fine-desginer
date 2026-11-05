import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { scadaProjects } from '../data/platformData';
import { StatusBadge } from '../components/StatusBadge';

export function ProjectPlaceholderPage() {
  const { projectId } = useParams();
  const project = scadaProjects.find((item) => item.id === projectId);
  if (!project) return <Navigate to="/" replace/>;

  return <div className="empty-state">
    <span className="eyebrow">SCADA PROJECT</span>
    <h1>{project.name}</h1>
    <StatusBadge value="NOT_COMMISSIONED"/>
    <p>{project.description}</p>
    <Link to={`/workshops/${project.workshopId}`}><ArrowLeft size={17}/> Back to workshop</Link>
  </div>;
}
