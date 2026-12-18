import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, Clock3, Cpu, HardDrive, MemoryStick, Server } from 'lucide-react';
import type { SystemInfo } from '../types';
import { formatBytes, formatSpeed, formatUptime } from '../utils';

interface Props {
  system: SystemInfo | null;
}

export default function MonitorView({ system }: Props) {
  const [hist, setHist] = useState<number[]>([]);
  const lastTs = useRef(0);

  useEffect(() => {
    if (!system || system.timestamp === lastTs.current) return;
    lastTs.current = system.timestamp;
    setHist((h) => [...h.slice(-59), system.cpu.usagePercent]);
  }, [system]);

  const points = hist.length
    ? hist.map((v, i) => `${(i / Math.max(1, hist.length - 1)) * 200},${54 - (Math.min(100, Math.max(0, v)) / 100) * 50}`).join(' ')
    : '';
  const area = points ? `0,56 ${points} 200,56` : '';

  return (
    <div className="monitor">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)' }}>
        <Activity size={14} />
        <span>
          实时监控 · <b style={{ color: 'var(--text)' }}>{system?.hostname ?? '—'}</b>
        </span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <i style={{ width: 6, height: 6, borderRadius: '50%', background: system ? '#30d158' : '#9a9aa0', display: 'inline-block' }} />
          {system ? '每 3 秒刷新' : '等待数据…'}
        </span>
      </div>

      <div className="mon-grid">
        <div className="mon-card wide">
          <div className="mon-card-head">
            <Cpu size={14} /> CPU
            <span style={{ marginLeft: 'auto', fontWeight: 400 }}>{system?.cpu.model ?? ''}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
            <div className="mon-big">
              {system ? system.cpu.usagePercent.toFixed(1) : '—'}
              <small>%</small>
            </div>
            <div className="mon-sub" style={{ marginBottom: 3 }}>
              {system ? `${system.cpu.cores} 核 · 负载 ${system.load.join(' / ')}` : ''}
            </div>
          </div>
          <svg viewBox="0 0 200 56" preserveAspectRatio="none" style={{ width: '100%', height: 60, marginTop: 10, display: 'block' }} aria-hidden>
            <defs>
              <linearGradient id="monCpuFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.38" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <g style={{ color: 'var(--accent)' }}>
              <line x1="0" y1="54" x2="200" y2="54" stroke="var(--separator)" strokeWidth="0.5" />
              <line x1="0" y1="29" x2="200" y2="29" stroke="var(--separator)" strokeWidth="0.4" strokeDasharray="2 3" />
              {hist.length > 1 ? (
                <>
                  <polygon points={area} fill="url(#monCpuFill)" />
                  <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </>
              ) : null}
            </g>
          </svg>
        </div>

        <div className="mon-card">
          <div className="mon-card-head">
            <MemoryStick size={14} /> 内存
          </div>
          <div className="mon-big">
            {system ? system.memory.percent.toFixed(1) : '—'}
            <small>%</small>
          </div>
          <div className="mon-sub">
            {system ? `${formatBytes(system.memory.usedBytes)} / ${formatBytes(system.memory.totalBytes)}` : '—'}
          </div>
          <div className="mon-bar">
            <i style={{ width: `${system?.memory.percent ?? 0}%`, background: (system?.memory.percent ?? 0) > 85 ? '#ff453a' : 'var(--accent)' }} />
          </div>
        </div>

        <div className="mon-card">
          <div className="mon-card-head">
            <HardDrive size={14} /> 磁盘
          </div>
          <div className="mon-big">
            {system ? system.disk.percent.toFixed(1) : '—'}
            <small>%</small>
          </div>
          <div className="mon-sub">
            {system ? `${formatBytes(system.disk.usedBytes)} / ${formatBytes(system.disk.totalBytes)}` : '—'}
          </div>
          <div className="mon-bar">
            <i style={{ width: `${system?.disk.percent ?? 0}%`, background: '#bf5af2' }} />
          </div>
        </div>

        <div className="mon-card" style={{ gridColumn: 'span 2' }}>
          <div className="mon-card-head">
            <ArrowDown size={14} /> 网络吞吐
          </div>
          <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
            <div>
              <div className="mon-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <ArrowDown size={13} style={{ color: '#30d158' }} /> 下行
              </div>
              <div className="mon-big" style={{ fontSize: 22 }}>
                {system ? formatSpeed(system.network.rxPerSec) : '—'}
              </div>
            </div>
            <div>
              <div className="mon-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <ArrowUp size={13} style={{ color: '#64d2ff' }} /> 上行
              </div>
              <div className="mon-big" style={{ fontSize: 22 }}>
                {system ? formatSpeed(system.network.txPerSec) : '—'}
              </div>
            </div>
            <div style={{ marginLeft: 'auto', alignSelf: 'flex-end', fontSize: 12, color: 'var(--text-2)' }}>
              {system ? `累计 ↓ ${formatBytes(system.network.rxTotalBytes)} · ↑ ${formatBytes(system.network.txTotalBytes)}` : ''}
            </div>
          </div>
        </div>

        <div className="mon-card" style={{ gridColumn: 'span 2' }}>
          <div className="mon-card-head">
            <Server size={14} /> 主机与进程
          </div>
          <div className="mon-kv">
            <div>
              <span>主机名</span>
              <b>{system?.hostname ?? '—'}</b>
            </div>
            <div>
              <span>内核</span>
              <b>{system ? `${system.platform} ${system.kernel}` : '—'}</b>
            </div>
            <div>
              <span>
                <Clock3 size={12} style={{ verticalAlign: -2, marginRight: 3 }} />
                已运行
              </span>
              <b>{system ? formatUptime(system.uptimeSec) : '—'}</b>
            </div>
            <div>
              <span>平均负载</span>
              <b>{system ? system.load.join(' / ') : '—'}</b>
            </div>
            <div>
              <span>服务进程</span>
              <b>
                PID {system?.process.pid ?? '—'} · Node {system?.process.nodeVersion ?? '—'}
              </b>
            </div>
            <div>
              <span>进程内存</span>
              <b>{system ? formatBytes(system.process.rssBytes) : '—'}</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
