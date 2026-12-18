/** 系统监控：读取 /proc 获取 CPU / 内存 / 磁盘 / 网络速率（非 Linux 环境自动降级） */
import fs from 'node:fs';
import os from 'node:os';

function readProc(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function parseCpuStat(text) {
  if (!text) return null;
  const line = text.split('\n').find((l) => l.startsWith('cpu '));
  if (!line) return null;
  const parts = line.trim().split(/\s+/).slice(1).map(Number);
  const [user = 0, nice = 0, system = 0, idle = 0, iowait = 0, irq = 0, softirq = 0, steal = 0] = parts;
  const idleAll = idle + iowait;
  const total = user + nice + system + idle + iowait + irq + softirq + steal;
  return { idle: idleAll, total };
}

function parseMeminfo(text) {
  if (!text) return null;
  const map = {};
  for (const line of text.split('\n')) {
    const m = /^(\w+):\s+(\d+)\s+kB/.exec(line);
    if (m) map[m[1]] = Number(m[2]) * 1024;
  }
  if (!map.MemTotal) return null;
  const available = map.MemAvailable ?? map.MemFree ?? 0;
  return { totalBytes: map.MemTotal, usedBytes: map.MemTotal - available };
}

function parseNetDev(text) {
  if (!text) return null;
  let rx = 0;
  let tx = 0;
  for (const line of text.split('\n').slice(2)) {
    const m = /^\s*([^:]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    const iface = m[1].trim();
    if (iface === 'lo') continue;
    const cols = m[2].trim().split(/\s+/).map(Number);
    if (cols.length < 9) continue;
    rx += cols[0];
    tx += cols[8];
  }
  return { rx, tx };
}

export function createSystemService({ dataDir }) {
  let prevCpu = parseCpuStat(readProc('/proc/stat'));
  let prevNetSample = null;
  let prevOsCpu = os.cpus().map((c) => ({ ...c.times }));

  return {
    overview() {
      // ---- CPU ----
      const procStat = parseCpuStat(readProc('/proc/stat'));
      let usagePercent = 0;
      if (procStat && prevCpu) {
        const idleDelta = procStat.idle - prevCpu.idle;
        const totalDelta = procStat.total - prevCpu.total;
        usagePercent = totalDelta > 0 ? Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100)) : 0;
      } else {
        const cpus = os.cpus();
        let idle = 0;
        let total = 0;
        cpus.forEach((c, i) => {
          const prev = prevOsCpu[i] || { idle: 0, total: 0 };
          const t = Object.values(c.times).reduce((a, b) => a + b, 0);
          idle += c.times.idle - prev.idle;
          total += t - prev.total;
        });
        usagePercent = total > 0 ? Math.max(0, Math.min(100, (1 - idle / total) * 100)) : 0;
        prevOsCpu = cpus.map((c) => ({ ...c.times }));
      }
      if (procStat) prevCpu = procStat;

      // ---- 内存 ----
      const meminfo = parseMeminfo(readProc('/proc/meminfo'));
      const memory = meminfo ?? { totalBytes: os.totalmem(), usedBytes: os.totalmem() - os.freemem() };

      // ---- 磁盘 ----
      let disk = { totalBytes: 0, usedBytes: 0, percent: 0 };
      try {
        const st = fs.statfsSync(dataDir || '/');
        const total = st.blocks * st.bsize;
        const free = st.bavail * st.bsize;
        disk = { totalBytes: total, usedBytes: total - free, percent: total > 0 ? ((total - free) / total) * 100 : 0 };
      } catch {
        /* ignore */
      }

      // ---- 网络速率 ----
      const netNow = parseNetDev(readProc('/proc/net/dev'));
      let network = { rxPerSec: 0, txPerSec: 0, rxTotalBytes: 0, txTotalBytes: 0 };
      if (netNow) {
        const t = Date.now();
        if (prevNetSample) {
          const dt = Math.max(0.001, (t - prevNetSample.t) / 1000);
          network = {
            rxPerSec: Math.max(0, (netNow.rx - prevNetSample.rx) / dt),
            txPerSec: Math.max(0, (netNow.tx - prevNetSample.tx) / dt),
            rxTotalBytes: netNow.rx,
            txTotalBytes: netNow.tx,
          };
        } else {
          network = { rxPerSec: 0, txPerSec: 0, rxTotalBytes: netNow.rx, txTotalBytes: netNow.tx };
        }
        prevNetSample = { ...netNow, t };
      }

      const cpus = os.cpus();
      return {
        hostname: os.hostname(),
        platform: process.platform,
        kernel: os.release(),
        uptimeSec: Math.floor(os.uptime()),
        load: os.loadavg().map((n) => Math.round(n * 100) / 100),
        cpu: {
          usagePercent: Math.round(usagePercent * 10) / 10,
          cores: cpus.length,
          model: (cpus[0]?.model || 'Unknown CPU').trim(),
        },
        memory: {
          totalBytes: memory.totalBytes,
          usedBytes: Math.max(0, memory.usedBytes),
          percent: memory.totalBytes > 0 ? Math.round((memory.usedBytes / memory.totalBytes) * 1000) / 10 : 0,
        },
        disk: {
          totalBytes: disk.totalBytes,
          usedBytes: Math.max(0, disk.usedBytes),
          percent: Math.round(disk.percent * 10) / 10,
        },
        network,
        process: {
          pid: process.pid,
          rssBytes: process.memoryUsage().rss,
          nodeVersion: process.version,
        },
        timestamp: Date.now(),
      };
    },
  };
}
