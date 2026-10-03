/**
 * Điểm khởi động OPC UA simulator.
 *
 * Nối config + simulation + address space + server, chạy một timer duy nhất
 * để tiến mô phỏng, và tắt sạch khi nhận SIGINT/SIGTERM.
 *
 * CẢNH BÁO: Anonymous + SecurityPolicy.None. Chỉ dùng local/dev.
 */

import { buildAddressSpace, createServer } from './address-space.ts';
import { buildEndpointUrl, ConfigError, loadConfig } from './config.ts';
import { Simulation } from './simulation.ts';

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`[config] ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const simulation = new Simulation();
  const server = createServer(config);

  await server.initialize();
  const namespaceIndex = buildAddressSpace(server, config, simulation);
  await server.start();

  const endpoint = buildEndpointUrl(config);
  console.log('FINE Designer OPC UA Simulator đã khởi động.');
  console.log(`  Endpoint       : ${endpoint}`);
  console.log(
    `  Namespace      : ${config.namespaceUri} (ns=${namespaceIndex})`,
  );
  console.log(`  Security       : None / Anonymous (chỉ dùng local/dev)`);
  console.log(`  Cập nhật mỗi   : ${config.simulationIntervalMs} ms`);
  if (config.loadTagCount > 0)
    console.log(
      `  Node tải       : ${config.loadTagCount} (FineSimulator.Load.*, ${
        config.loadGroupSize > 0
          ? `nhóm ${config.loadGroupSize} node`
          : 'không chia nhóm'
      })`,
    );
  console.log('Nhấn Ctrl+C để dừng.');

  // Một timer duy nhất tiến toàn bộ state; getter của các variable phản ánh ngay.
  let lastTick = Date.now();
  const timer = setInterval(() => {
    const now = Date.now();
    simulation.tick(now - lastTick);
    lastTick = now;
  }, config.simulationIntervalMs);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nNhận ${signal}, đang tắt...`);
    clearInterval(timer);
    try {
      await server.shutdown();
      console.log('Đã tắt server.');
    } catch (error) {
      console.error('Lỗi khi tắt server:', error);
      process.exitCode = 1;
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('Không thể khởi động simulator:', error);
  process.exitCode = 1;
});
