import React, { useState } from 'react';
import { Activity, Gauge, Zap, BarChart2, ShieldCheck, Play, CheckCircle2, AlertOctagon } from 'lucide-react';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || 'http://zippy-joy-production-0dcf.up.railway.app';

export default function MetricsDashboard({ metrics, systemStatus }) {
  const [burstLoading, setBurstLoading] = useState(false);
  const [burstResults, setBurstResults] = useState(null);

  const tokenCapacity = systemStatus?.rateLimiter?.capacity || 10;
  const currentTokens = metrics.remaining !== undefined ? metrics.remaining : tokenCapacity;
  const bucketPercentage = Math.max(0, Math.min(100, (currentTokens / tokenCapacity) * 100));

  const runBurstLoadTest = async () => {
    setBurstLoading(true);
    setBurstResults(null);

    const promises = [];
    for (let i = 0; i < 12; i++) {
      promises.push(
        fetch(`${GATEWAY_URL}/api/completion`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': 'burst-tester' },
          body: JSON.stringify({ message: `Burst test request #${i + 1}` }),
        })
          .then((res) => ({ index: i + 1, status: res.status, ok: res.ok }))
          .catch((err) => ({ index: i + 1, status: 500, ok: false, error: err.message }))
      );
    }

    const results = await Promise.all(promises);
    const successCount = results.filter((r) => r.status === 200).length;
    const rateLimitedCount = results.filter((r) => r.status === 429).length;

    setBurstResults({
      total: results.length,
      success: successCount,
      rateLimited: rateLimitedCount,
    });

    setBurstLoading(false);
  };

  return (
    <div className="glass-panel" style={{ padding: '1.15rem' }}>
      <div className="card-title">
        <Activity size={18} className="text-cyan" style={{ color: 'var(--accent-cyan)' }} />
        <span>Traffic & Load Metrics</span>
      </div>

      {/* Metric Cards Grid */}
      <div className="metric-grid" style={{ marginBottom: '1rem' }}>
        <div className="metric-card">
          <div className="metric-label">Total Requests</div>
          <div className="metric-value" style={{ color: 'var(--primary)' }}>{metrics.totalRequests}</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Avg Latency</div>
          <div className="metric-value" style={{ color: 'var(--accent-cyan)' }}>{metrics.avgLatency} ms</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">HTTP 200 Success</div>
          <div className="metric-value" style={{ color: 'var(--accent-emerald)' }}>{metrics.successCount}</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">HTTP 429 Rate Limited</div>
          <div className="metric-value" style={{ color: 'var(--accent-amber)' }}>{metrics.rateLimitedCount}</div>
        </div>
      </div>

      {/* Token Bucket Live Gauge */}
      <div style={{ background: 'var(--bg-subtle)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--border-color)', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-main)', fontWeight: 600 }}>
            <Zap size={15} style={{ color: 'var(--accent-amber)' }} />
            <span>Redis Token Bucket Capacity</span>
          </span>
          <span style={{ fontWeight: 700, fontSize: '0.85rem', color: currentTokens <= 2 ? 'var(--accent-rose)' : 'var(--accent-emerald)' }}>
            {currentTokens} / {tokenCapacity} tokens remaining
          </span>
        </div>

        <div className="bucket-progress">
          <div 
            className={`bucket-bar ${currentTokens <= 2 ? 'low' : ''}`}
            style={{ width: `${bucketPercentage}%` }}
          />
        </div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem', fontWeight: 500 }}>
          Refill Rate: 1 token / sec (Capacity: {tokenCapacity})
        </div>
      </div>

      {/* Concurrency & Load Tester */}
      <div style={{ background: 'var(--bg-subtle)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Gauge size={15} style={{ color: 'var(--accent-purple)' }} />
            <span>Rate Limit Burst Simulator</span>
          </span>
          <button
            onClick={runBurstLoadTest}
            disabled={burstLoading}
            className="btn-external"
            style={{ background: 'var(--primary)', color: '#ffffff', borderColor: 'var(--primary)', padding: '0.35rem 0.75rem', fontWeight: 600 }}
          >
            <Play size={12} />
            <span>{burstLoading ? 'Testing...' : 'Fire 12 Requests'}</span>
          </button>
        </div>

        {burstResults && (
          <div style={{ fontSize: '0.78rem', marginTop: '0.6rem', display: 'flex', gap: '0.85rem', fontWeight: 600 }}>
            <span style={{ color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <CheckCircle2 size={13} /> {burstResults.success} Allowed (200)
            </span>
            <span style={{ color: 'var(--accent-rose)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <AlertOctagon size={13} /> {burstResults.rateLimited} Rate Limited (429)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
