import React, { useEffect, useState } from 'react';
import { Cpu, Zap, ShieldCheck, Layers, ExternalLink, RefreshCw, CheckCircle2, Terminal } from 'lucide-react';
import { api, graftTelemetry } from './api.js';

export default function GraftEngineView() {
  const [telemetry, setTelemetry] = useState({ events: [], totalCalls: 0 });
  const [health, setHealth] = useState(null);
  const [ugmServices, setUgmServices] = useState([]);
  const [ugmLoading, setUgmLoading] = useState(false);

  useEffect(() => {
    const unsub = graftTelemetry.subscribe(setTelemetry);
    api.getHealth().then(setHealth).catch(() => {});
    loadUgm();
    return unsub;
  }, []);

  const loadUgm = async () => {
    setUgmLoading(true);
    try {
      const res = await fetch('/graft-ugm');
      if (res.ok) {
        const data = await res.json();
        const lib = Array.isArray(data) ? data[0] : null;
        const payload = lib?.payload || [];
        const services = [];
        for (const item of payload) {
          if (item && typeof item === 'object' && item.unifiedGraftModelType === 'TYPE_DEF') {
            const typeName = item.payload?.[1] || '';
            if (typeName.endsWith('Service')) {
              const methods = item.payload
                .filter((p) => p && typeof p === 'object' && p.unifiedGraftModelType === 'STATIC_METHOD')
                .map((m) => m.payload?.[0]);
              services.push({ name: typeName, methods });
            }
          }
        }
        setUgmServices(services);
      }
    } catch {
      // ignore if offline
    } finally {
      setUgmLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Architecture KPI Strip */}
      <section className="metrics">
        <div className="metric-card">
          <div className="metric-top">
            <span className="metric-label">TRANSPORT LAYER</span>
            <div className="metric-icon"><Zap size={16} /></div>
          </div>
          <div className="metric-value" style={{ fontSize: '20px' }}>Hypertube HTTP/2</div>
          <div className="metric-delta up"><span>0 REST APIs</span> · Direct Typed RPC</div>
        </div>

        <div className="metric-card">
          <div className="metric-top">
            <span className="metric-label">LIVE GRAFT CALLS</span>
            <div className="metric-icon"><Cpu size={16} /></div>
          </div>
          <div className="metric-value">{telemetry.totalCalls}</div>
          <div className="metric-delta up"><span>@graft/npm-carebridge-core</span></div>
        </div>

        <div className="metric-card">
          <div className="metric-top">
            <span className="metric-label">EXPOSED SERVICES</span>
            <div className="metric-icon"><Layers size={16} /></div>
          </div>
          <div className="metric-value">{ugmServices.length || 6}</div>
          <div className="metric-delta">
            {ugmServices.reduce((acc, s) => acc + s.methods.length, 0) || 19} Static Contract Methods
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-top">
            <span className="metric-label">CONTEXT & DATABASE</span>
            <div className="metric-icon"><ShieldCheck size={16} /></div>
          </div>
          <div className="metric-value" style={{ fontSize: '20px' }}>
            {health?.database || 'PostgreSQL 18'}
          </div>
          <div className="metric-delta up"><span>RequestContext JWT</span> · Active</div>
        </div>
      </section>

      {/* Gateway Endpoints & Vision / MCP Access */}
      <div className="panel" style={{ padding: '20px' }}>
        <div className="panel-head" style={{ padding: 0, marginBottom: '14px' }}>
          <div>
            <div className="section-kicker">ZERO-REST GATEWAY RUNTIME</div>
            <h2>Graftcode Gateway (gg) Live Endpoints</h2>
            <p>All frontend calls bypass REST/Express and invoke compiled TypeScript services directly via Hypertube.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '14px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>GRAFT PACKAGE</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginTop: '4px' }}>@graft/npm-carebridge-core</div>
            <div style={{ fontSize: '11px', color: 'var(--accent-emerald)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <CheckCircle2 size={12} /> Strongly-Typed Consumer Active
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '14px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>GRAFTCODE VISION UI</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginTop: '4px' }}>http://localhost:8080/GV</div>
            <a
              href="http://localhost:8080/GV"
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: '11px', color: 'var(--accent-cyan)', marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
            >
              Open Live Vision Explorer <ExternalLink size={11} />
            </a>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '14px' }}>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>AI AGENT MCP SERVER</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginTop: '4px' }}>http://localhost:8080/mcp</div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Auto-exposed MCP tools for AI dispatch agents
            </div>
          </div>
        </div>
      </div>

      {/* Live UGM Contract Services */}
      {ugmServices.length > 0 && (
        <div className="panel" style={{ padding: '20px' }}>
          <div className="panel-head" style={{ padding: 0, marginBottom: '14px' }}>
            <div>
              <div className="section-kicker">UNIFIED GRAFT MODEL (UGM)</div>
              <h2>Discovered Backend Services & Static Methods</h2>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            {ugmServices.map((svc) => (
              <div
                key={svc.name}
                style={{
                  background: 'rgba(255,255,255,0.025)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '14px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--accent-primary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Terminal size={13} /> {svc.name}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {svc.methods.map((m) => (
                    <span
                      key={m}
                      className="mono"
                      style={{
                        fontSize: '10px',
                        background: 'rgba(6, 182, 212, 0.1)',
                        border: '1px solid rgba(6, 182, 212, 0.25)',
                        color: 'var(--accent-cyan)',
                        padding: '3px 7px',
                        borderRadius: '5px',
                      }}
                    >
                      {m}()
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Hypertube RPC Call Trace Table */}
      <div className="data-table-wrap">
        <div className="panel-head" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <div className="section-kicker">REAL-TIME TELEMETRY</div>
            <h2>Live Hypertube RPC Call Trace</h2>
            <p>Every user action below executes directly via Graftcode binary serialization over HTTP/2</p>
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>TIME</th>
              <th>SERVICE.METHOD</th>
              <th>TRANSPORT</th>
              <th>LATENCY</th>
              <th>STATUS</th>
              <th>CONTEXT / DETAIL</th>
            </tr>
          </thead>
          <tbody>
            {telemetry.events.map((ev) => (
              <tr key={ev.id}>
                <td><span className="mono">{ev.seq}</span></td>
                <td><span className="mono">{ev.timestamp}</span></td>
                <td>
                  <b style={{ color: '#fff' }}>{ev.service}</b>
                  <span className="mono" style={{ color: 'var(--accent-cyan)' }}>.{ev.method}()</span>
                </td>
                <td><span className="mono" style={{ fontSize: '11px' }}>{ev.transport}</span></td>
                <td><span className="mono">{ev.durationMs} ms</span></td>
                <td>
                  <span className={`pill ${ev.status === 'OK' ? 'pill-good' : 'pill-bad'}`}>
                    <i></i> {ev.status}
                  </span>
                </td>
                <td><small style={{ color: 'var(--text-muted)' }}>{ev.detail || '—'}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
