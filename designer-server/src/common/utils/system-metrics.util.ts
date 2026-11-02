import * as os from 'node:os';
import * as fs from 'node:fs/promises';

export interface SystemMemoryMetrics {
  systemTotalBytes: number;
  systemFreeBytes: number;
  systemUsedBytes: number;
  systemUsagePercent: number;
  processRssBytes: number;
  processHeapUsedBytes: number;
  processHeapTotalBytes: number;
}

export interface SystemStorageMetrics {
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  usagePercent: number;
}

export interface SystemCpuMetrics {
  cores: number;
  model: string;
  loadAvg: number[];
}

export interface SystemUptimeMetrics {
  processSeconds: number;
  systemSeconds: number;
}

export interface SystemPlatformMetrics {
  os: string;
  arch: string;
  nodeVersion: string;
}

export interface SystemMetrics {
  memory: SystemMemoryMetrics;
  storage?: SystemStorageMetrics;
  cpu: SystemCpuMetrics;
  uptime: SystemUptimeMetrics;
  platform: SystemPlatformMetrics;
}

export async function getSystemMetrics(): Promise<SystemMetrics> {
  const memTotal = os.totalmem();
  const memFree = os.freemem();
  const memUsed = memTotal - memFree;
  const memUsage = process.memoryUsage();

  let storage: SystemStorageMetrics | undefined;
  try {
    const stat = await fs.statfs(process.cwd());
    const total = stat.bsize * stat.blocks;
    const free = stat.bsize * stat.bavail;
    const used = total - free;
    storage = {
      totalBytes: total,
      freeBytes: free,
      usedBytes: used,
      usagePercent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    };
  } catch {
    // statfs may not be available on all filesystems or virtual environments
  }

  const cpus = os.cpus();

  return {
    memory: {
      systemTotalBytes: memTotal,
      systemFreeBytes: memFree,
      systemUsedBytes: memUsed,
      systemUsagePercent:
        memTotal > 0 ? Math.round((memUsed / memTotal) * 1000) / 10 : 0,
      processRssBytes: memUsage.rss,
      processHeapUsedBytes: memUsage.heapUsed,
      processHeapTotalBytes: memUsage.heapTotal,
    },
    ...(storage ? { storage } : {}),
    cpu: {
      cores: cpus.length,
      model: cpus[0]?.model || 'Unknown',
      loadAvg: os.loadavg(),
    },
    uptime: {
      processSeconds: Math.round(process.uptime()),
      systemSeconds: Math.round(os.uptime()),
    },
    platform: {
      os: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
    },
  };
}
