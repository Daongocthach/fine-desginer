import { ShieldX } from 'lucide-react';

export function AccessDeniedPage() {
  return <div className="empty-state">
    <ShieldX size={42}/>
    <span className="eyebrow">ACCESS DENIED</span>
    <h1>Insufficient Permission</h1>
    <p>Your account does not have the required permission for this SCADA area.</p>
  </div>;
}
