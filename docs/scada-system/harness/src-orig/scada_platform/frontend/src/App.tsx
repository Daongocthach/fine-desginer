import { useEffect, useMemo, useState } from 'react';
import { Activity, BarChart3, Boxes, Database, Factory, History, LayoutDashboard, LogOut, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from '../../../projects/aluminium_casting/frontend/pages/OverviewPage';
import { PlantOverviewPage } from './pages/PlantOverviewPage';
import { ProjectPlaceholderPage } from './pages/ProjectPlaceholderPage';
import { SecurityPage } from './pages/SecurityPage';
import { SandcorePage } from '../../../projects/sandcore/frontend/pages/SandcorePage';
import { SetDetailPage } from '../../../projects/aluminium_casting/frontend/pages/SetDetailPage';
import { WorkshopOverviewPage } from './pages/WorkshopOverviewPage';
import { getProject, getWorkshopProjects, workshops } from './data/platformData';

const disabled = ['Alarm', 'Trend', 'History'];

export default function App() {
  const { hasPermission, logout, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const pathParts = location.pathname.split('/');
  const currentProjectId = location.pathname.startsWith('/projects/') ? pathParts[2] : undefined;
  const currentProject = currentProjectId ? getProject(currentProjectId) : undefined;
  const currentWorkshopId = location.pathname.startsWith('/workshops/')
    ? pathParts[2]
    : currentProject?.workshopId;
  const isAluminiumProject = currentProjectId === 'aluminium-casting';
  const isSandcoreProject = currentProjectId === 'sandcore';
  const [openWorkshopIds, setOpenWorkshopIds] = useState<string[]>(() => currentWorkshopId ? [currentWorkshopId] : []);
  const canViewPlant = hasPermission('plant.view');
  const canViewWorkshops = hasPermission('workshop.view');
  const canViewProjects = hasPermission('project.view');
  const canViewSecurity = hasPermission('user.view');
  const visibleWorkshops = useMemo(() => canViewWorkshops ? workshops : [], [canViewWorkshops]);

  useEffect(() => {
    if (!currentProject?.workshopId) return;
    setOpenWorkshopIds((openIds) => openIds.includes(currentProject.workshopId) ? openIds : [...openIds, currentProject.workshopId]);
  }, [currentProject?.workshopId]);

  function toggleWorkshop(workshopId: string) {
    setOpenWorkshopIds((openIds) => openIds.includes(workshopId)
      ? openIds.filter((id) => id !== workshopId)
      : [...openIds, workshopId]);
    navigate(`/workshops/${workshopId}`);
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (location.pathname === '/login') {
    return <Routes><Route path="/login" element={<LoginPage/>}/></Routes>;
  }

  return <ProtectedRoute>
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><img src="/images/logo.png" alt="FINEPRO company logo"/></div>
        <nav>
          {canViewPlant && <NavLink to="/" end><LayoutDashboard/>Plant</NavLink>}
          {visibleWorkshops.map((workshop) => {
            const expanded = openWorkshopIds.includes(workshop.id);
            const projects = canViewProjects ? getWorkshopProjects(workshop.id) : [];
            return <div key={workshop.id} className={`nav-group ${expanded ? 'expanded' : ''}`}>
              <button type="button" className={`workshop-toggle ${workshop.id === currentWorkshopId ? 'active' : ''}`} onClick={() => toggleWorkshop(workshop.id)}><Factory/> {workshop.name}</button>
              {expanded && <div className="nav-children">
                {projects.map((project) => <NavLink key={project.id} to={project.route}><Boxes/> {project.name}</NavLink>)}
              </div>}
            </div>;
          })}
          {isAluminiumProject && canViewProjects && <>
            <div className="nav-divider"/>
            {[1,2,3,4,5].map(n => <NavLink key={n} to={`/projects/aluminium-casting/set-${n}`}><span className="set-dot">{n}</span>Set {n}</NavLink>)}
            <div className="nav-divider"/>
            {disabled.map((label, i) => <button key={label} disabled>{i===0?<TriangleAlert/>:i===1?<BarChart3/>:<History/>}{label}<small>soon</small></button>)}
          </>}
          {isSandcoreProject && canViewProjects && <>
            <div className="nav-divider"/>
            {[1,2,3,4].map(n => <NavLink key={n} to={`/projects/sandcore/set-${n}`}><span className="set-dot">{n}</span>Set {n}</NavLink>)}
          </>}
          {canViewSecurity && <>
            <div className="nav-divider"/>
            <NavLink to="/security"><ShieldCheck/>Security</NavLink>
          </>}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-chip"><ShieldCheck/><span>{user?.fullName}</span><b>{user?.roles[0] ?? 'USER'}</b></div>
          <button type="button" className="logout-button" onClick={handleLogout}><LogOut/>Sign Out</button>
          <div><Database/><span>SQL Server</span><b>Online</b></div>
          <div><Activity/><span>Backend</span><b>FastAPI</b></div>
        </div>
      </aside>
      <main className="main-content">
        <Routes>
          <Route path="/" element={canViewPlant ? <PlantOverviewPage/> : <AccessDeniedPage/>}/>
          <Route path="/workshops/:workshopId" element={canViewWorkshops ? <WorkshopOverviewPage/> : <AccessDeniedPage/>}/>
          <Route path="/projects/aluminium-casting" element={canViewProjects ? <OverviewPage/> : <AccessDeniedPage/>}/>
          <Route path="/projects/aluminium-casting/:setId" element={canViewProjects ? <SetDetailPage/> : <AccessDeniedPage/>}/>
          <Route path="/projects/sandcore" element={canViewProjects ? <SandcorePage/> : <AccessDeniedPage/>}/>
          <Route path="/projects/sandcore/:setId" element={canViewProjects ? <SandcorePage/> : <AccessDeniedPage/>}/>
          <Route path="/projects/:projectId" element={canViewProjects ? <ProjectPlaceholderPage/> : <AccessDeniedPage/>}/>
          <Route path="/security" element={canViewSecurity ? <SecurityPage/> : <AccessDeniedPage/>}/>
          <Route path="*" element={<Navigate to="/" replace/>}/>
        </Routes>
      </main>
    </div>
  </ProtectedRoute>;
}
