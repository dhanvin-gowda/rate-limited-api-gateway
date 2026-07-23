import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import EnlargedChatbot from './components/EnlargedChatbot';
import MetricsDashboard from './components/MetricsDashboard';
import PrometheusGrafanaGraph from './components/PrometheusGrafanaGraph';
import HealthWorkerStatus from './components/HealthWorkerStatus';
import './index.css';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || 'http://zippy-joy-production-0dcf.up.railway.app';

export default function App() {
  const [systemStatus, setSystemStatus] = useState(null);
  const [metrics, setMetrics] = useState({
    totalRequests: 0,
    avgLatency: 0,
    successCount: 0,
    rateLimitedCount: 0,
    remaining: 10,
  });

  const fetchSystemStatus = async () => {
    try {
      const res = await fetch(`${GATEWAY_URL}/api/system-status`);
      if (res.ok) {
        const data = await res.json();
        setSystemStatus(data);
      }
    } catch (e) {
      // Gateway status check fallback
    }
  };

  useEffect(() => {
    fetchSystemStatus();
    const interval = setInterval(fetchSystemStatus, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleMetricsUpdate = ({ status, latency, remaining }) => {
    setMetrics((prev) => {
      const total = prev.totalRequests + 1;
      const avg = Math.round((prev.avgLatency * prev.totalRequests + latency) / total);
      const isSuccess = status === 200;
      const isRateLimited = status === 429;

      return {
        totalRequests: total,
        avgLatency: avg,
        successCount: isSuccess ? prev.successCount + 1 : prev.successCount,
        rateLimitedCount: isRateLimited ? prev.rateLimitedCount + 1 : prev.rateLimitedCount,
        remaining,
      };
    });
  };

  return (
    <div className="app-container">
      <Header systemStatus={systemStatus} />

      {/* Main Dashboard Layout */}
      <main className="dashboard-grid">
        {/* Enlarged Chatbot Section */}
        <EnlargedChatbot onMetricsUpdate={handleMetricsUpdate} systemStatus={systemStatus} />

        {/* Sidebar Monitoring & Prometheus / Grafana Visualizer */}
        <div className="sidebar-column">
          <MetricsDashboard metrics={metrics} systemStatus={systemStatus} />
          <PrometheusGrafanaGraph metrics={metrics} />
          <HealthWorkerStatus systemStatus={systemStatus} />
        </div>
      </main>
    </div>
  );
}
