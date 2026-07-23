import React from 'react';
import { Cpu, Activity, ExternalLink, ShieldCheck, Zap } from 'lucide-react';

export default function Header({ systemStatus }) {
  const isHealthy = systemStatus?.healthWorker?.overallStatus === 'healthy' || systemStatus?.redis?.status === 'healthy';

  return (
    <header className="glass-panel main-header">
      <div className="logo-group">
        <div className="logo-icon">
          <Zap className="w-5 h-5 text-white" size={22} />
        </div>
        <div className="logo-title">
          <h1>Rate-Limited AI Gateway</h1>

        </div>
      </div>

      <div className="header-actions">
        {/* System Overall Health Badge */}
        <div className={`badge ${isHealthy ? 'badge-success' : 'badge-warning'}`}>
          <span className="status-dot"></span>
          <span>{isHealthy ? 'System Operational' : 'Degraded State'}</span>
        </div>

        {/* Redis Status */}
        <div className="badge badge-purple">
          <Cpu size={14} />
          <span>Redis: {systemStatus?.redis?.status || 'Ready'}</span>
        </div>



      </div>
    </header>
  );
}
