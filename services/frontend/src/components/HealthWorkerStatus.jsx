import React from 'react';
import { ShieldCheck, Database, Layers, Cpu, Server, CheckCircle2, AlertCircle, AlertTriangle } from 'lucide-react';

export default function HealthWorkerStatus({ systemStatus }) {
  const healthWorker = systemStatus?.healthWorker || {};
  const circuitBreakers = systemStatus?.circuitBreakers || {};
  const redis = systemStatus?.redis || {};

  const providers = [
    { name: 'Groq (llama-3.3)', key: 'groq', status: circuitBreakers.groq || 'CLOSED' },
    { name: 'Gemini 2.5 Flash', key: 'gemini', status: circuitBreakers.gemini || 'CLOSED' },
    { name: 'Gemma 4 26B', key: 'gemma', status: circuitBreakers.gemma || 'CLOSED' },
    { name: 'DeepSeek Chat', key: 'deepseek', status: circuitBreakers.deepseek || 'CLOSED' },
    { name: 'OpenRouter Fallbacks', key: 'openrouter', status: 'CLOSED' },
  ];

  const getStatusBadge = (state) => {
    if (state === 'CLOSED' || state === 'healthy') {
      return (
        <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
          <CheckCircle2 size={11} />
          <span>Healthy (CLOSED)</span>
        </span>
      );
    }
    if (state === 'HALF-OPEN' || state === 'degraded') {
      return (
        <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
          <AlertTriangle size={11} />
          <span>Degraded (HALF-OPEN)</span>
        </span>
      );
    }
    return (
      <span className="badge badge-danger" style={{ fontSize: '0.7rem' }}>
        <AlertCircle size={11} />
        <span>Open Circuit (Fast-Fail)</span>
      </span>
    );
  };

  return (
    <div className="glass-panel" style={{ padding: '1.15rem' }}>
      <div className="card-title">
        <ShieldCheck size={18} style={{ color: 'var(--accent-emerald)' }} />
        <span>Health Worker & Circuit Breakers</span>
      </div>

      {/* Infrastructure Probes */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
        {/* Redis Probe */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-subtle)', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600 }}>
            <Database size={15} style={{ color: 'var(--accent-purple)' }} />
            <span>Redis Rate Limit Store</span>
          </div>
          {getStatusBadge(redis.status || 'healthy')}
        </div>

        {/* BullMQ Probe */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-subtle)', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600 }}>
            <Layers size={15} style={{ color: 'var(--accent-cyan)' }} />
            <span>BullMQ Job Queue</span>
          </div>
          {getStatusBadge('healthy')}
        </div>
      </div>

      {/* Provider Circuit Breaker Probes */}
      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
        Model Provider Circuit Breakers
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {providers.map((p) => (
          <div key={p.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-subtle)', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 500 }}>
              <Cpu size={14} style={{ color: 'var(--accent-emerald)' }} />
              <span>{p.name}</span>
            </div>
            {getStatusBadge(p.status)}
          </div>
        ))}
      </div>
    </div>
  );
}
