import React, { useState, useEffect } from 'react';
import { Activity, RefreshCw, BarChart3, LineChart } from 'lucide-react';

const GATEWAY_METRICS_URL = (import.meta.env.VITE_GATEWAY_URL || 'http://zippy-joy-production-0dcf.up.railway.app') + '/metrics';

export default function PrometheusGrafanaGraph({ metrics }) {
  const [activeTab, setActiveTab] = useState('liveChart'); // 'liveChart' | 'rawPrometheus'
  const [history, setHistory] = useState([]);
  const [rawPrometheusText, setRawPrometheusText] = useState('');
  const [rawLoading, setRawLoading] = useState(false);

  // Maintain a rolling history of latency and request counts for time-series graph
  useEffect(() => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setHistory((prev) => {
      const updated = [
        ...prev,
        {
          time: timestamp,
          total: metrics.totalRequests || 0,
          success: metrics.successCount || 0,
          rateLimited: metrics.rateLimitedCount || 0,
          latency: metrics.avgLatency || 0,
        }
      ];
      // Keep last 15 data points
      return updated.slice(-15);
    });
  }, [metrics.totalRequests, metrics.avgLatency, metrics.successCount, metrics.rateLimitedCount]);

  const fetchRawMetrics = async () => {
    setRawLoading(true);
    try {
      const res = await fetch(GATEWAY_METRICS_URL);
      if (res.ok) {
        const text = await res.text();
        setRawPrometheusText(text);
      } else {
        setRawPrometheusText('# Error fetching /metrics from Gateway');
      }
    } catch (err) {
      setRawPrometheusText(`# Unable to connect to ${GATEWAY_METRICS_URL}\n# Ensure Gateway backend is running on port 8001.`);
    } finally {
      setRawLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'rawPrometheus') {
      fetchRawMetrics();
    }
  }, [activeTab]);

  // Compute graph bounds for SVG sparkline
  const maxLatency = Math.max(...history.map((h) => h.latency), 100);
  const maxRequests = Math.max(...history.map((h) => h.total), 10);

  return (
    <div className="glass-panel" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header with View Toggle Tabs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div className="card-title" style={{ margin: 0 }}>
          <LineChart size={18} style={{ color: 'var(--accent-cyan)' }} />
          <span>Graph &  Live Metrics</span>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            className={`prompt-chip ${activeTab === 'liveChart' ? 'active' : ''}`}
            onClick={() => setActiveTab('liveChart')}
            style={{
              background: activeTab === 'liveChart' ? 'var(--primary)' : 'var(--bg-subtle)',
              borderColor: activeTab === 'liveChart' ? 'var(--primary)' : 'var(--border-color)',
              color: activeTab === 'liveChart' ? '#ffffff' : 'var(--text-muted)',
              fontWeight: 600,
            }}
          >
            <BarChart3 size={12} style={{ marginRight: '4px' }} /> Live Graph
          </button>

          <button
            className={`prompt-chip ${activeTab === 'rawPrometheus' ? 'active' : ''}`}
            onClick={() => setActiveTab('rawPrometheus')}
            style={{
              background: activeTab === 'rawPrometheus' ? 'var(--accent-rose)' : 'var(--bg-subtle)',
              borderColor: activeTab === 'rawPrometheus' ? 'var(--accent-rose)' : 'var(--border-color)',
              color: activeTab === 'rawPrometheus' ? '#ffffff' : 'var(--text-muted)',
              fontWeight: 600,
            }}
          >
            <Activity size={12} style={{ marginRight: '4px' }} /> /metrics Stream
          </button>
        </div>
      </div>

      {/* TAB 1: Real-time SVG Time-Series Chart */}
      {activeTab === 'liveChart' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Latency & Throughput SVG Graphs */}
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.5rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                <Activity size={14} /> Response Latency Trend (ms)
              </span>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Max: {maxLatency}ms</span>
            </div>

            {/* Latency Sparkline */}
            <div style={{ height: '90px', width: '100%', position: 'relative' }}>
              <svg width="100%" height="100%" viewBox="0 0 300 80" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="latencyGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Grid Lines */}
                <line x1="0" y1="20" x2="300" y2="20" stroke="var(--border-color)" strokeDasharray="3,3" />
                <line x1="0" y1="50" x2="300" y2="50" stroke="var(--border-color)" strokeDasharray="3,3" />

                {history.length > 1 && (
                  <>
                    <polygon
                      points={
                        `0,80 ` +
                        history
                          .map((h, i) => `${(i / (history.length - 1)) * 300},${80 - (h.latency / maxLatency) * 70}`)
                          .join(' ') +
                        ` 300,80`
                      }
                      fill="url(#latencyGradient)"
                    />
                    <polyline
                      fill="none"
                      stroke="var(--accent-cyan)"
                      strokeWidth="2.5"
                      points={history
                        .map((h, i) => `${(i / (history.length - 1)) * 300},${80 - (h.latency / maxLatency) * 70}`)
                        .join(' ')}
                    />
                    {history.map((h, i) => (
                      <circle
                        key={i}
                        cx={(i / (history.length - 1)) * 300}
                        cy={80 - (h.latency / maxLatency) * 70}
                        r="3"
                        fill="var(--accent-cyan)"
                      />
                    ))}
                  </>
                )}
              </svg>
            </div>
          </div>

          {/* Request Throughput (200 OK vs 429 Rate Limited) */}
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                <span style={{ color: 'var(--accent-emerald)' }}>● HTTP 200 OK</span>
                <span style={{ color: 'var(--accent-amber)', marginLeft: '8px' }}>● HTTP 429 Rate Limited</span>
              </span>
              <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>Total: {metrics.totalRequests} reqs</span>
            </div>

            {/* Request Breakdown Bar */}
            <div style={{ display: 'flex', height: '14px', borderRadius: '6px', overflow: 'hidden', background: 'var(--border-color)' }}>
              <div
                style={{
                  width: metrics.totalRequests > 0 ? `${(metrics.successCount / metrics.totalRequests) * 100}%` : '50%',
                  background: 'var(--accent-emerald)',
                  transition: 'width 0.3s ease',
                }}
                title={`200 OK: ${metrics.successCount}`}
              />
              <div
                style={{
                  width: metrics.totalRequests > 0 ? `${(metrics.rateLimitedCount / metrics.totalRequests) * 100}%` : '50%',
                  background: 'var(--accent-amber)',
                  transition: 'width 0.3s ease',
                }}
                title={`429 Rate Limited: ${metrics.rateLimitedCount}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Prometheus Raw Metrics Stream */}
      {activeTab === 'rawPrometheus' && (
        <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-main)', fontWeight: 600, fontFamily: 'monospace' }}>
              GET /metrics (Prometheus Exporter)
            </span>
            <button
              onClick={fetchRawMetrics}
              disabled={rawLoading}
              className="prompt-chip"
              style={{ padding: '0.25rem 0.6rem', background: 'var(--primary)', color: '#ffffff', borderColor: 'var(--primary)', fontWeight: 600 }}
            >
              <RefreshCw size={11} className={rawLoading ? 'spin' : ''} /> Refresh
            </button>
          </div>

          <pre
            style={{
              fontSize: '0.72rem',
              fontFamily: 'monospace',
              color: '#34d399',
              maxHeight: '180px',
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              background: '#090d16',
              border: '1px solid var(--border-color)',
              padding: '0.65rem',
              borderRadius: '6px',
            }}
          >
            {rawPrometheusText}
          </pre>
        </div>
      )}
    </div>
  );
}
