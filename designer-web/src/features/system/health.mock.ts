import type { HealthCheckEvent, SubsystemInfo, SystemResourceMetrics } from './health.types'

export const INITIAL_RESOURCE_METRICS: SystemResourceMetrics = {
  cpuUsagePercent: 24.5,
  memoryUsedMb: 618,
  memoryTotalMb: 2048,
  diskUsedGb: 38.4,
  diskTotalGb: 128,
  uptimeSeconds: 1245600, // ~14 days 10 hours
  networkInboundMbPerSec: 1.84,
  networkOutboundMbPerSec: 3.22,
  activeWebsockets: 18,
  totalTagsPolled: 2450,
}

export const MOCK_SUBSYSTEMS: SubsystemInfo[] = [
  {
    id: 'postgres',
    name: 'PostgreSQL Database',
    category: 'database',
    status: 'operational',
    latencyMs: 3,
    endpoint: 'postgres://fine_prod:5432/scada_db',
    description: 'Lưu trữ thực thể SCADA, users, roles, dự án và cấu hình màn hình HMI.',
    details: {
      'Connection Pool': '12 / 20 active',
      'Max Connections': 100,
      'Database Size': '14.8 GB',
      'Transaction Rate': '420 tps',
      'Auto-Vacuum': 'Hoạt động bình thường',
    },
    lastSync: 'Vừa xong',
  },
  {
    id: 'opc-ua',
    name: 'OPC UA Industrial Gateway',
    category: 'protocol',
    status: 'operational',
    latencyMs: 14,
    endpoint: 'opc.tcp://192.168.1.100:4840/FINE/Server',
    description: 'Kênh thu thập dữ liệu từ PLC Siemens S7-1500 & Allen-Bradley ControlLogix.',
    details: {
      'Active Sessions': 4,
      'Subscribed Tags': '1,420 tags',
      'Scan Cycle': '1,000 ms',
      'Publish Interval': '250 ms',
      Security: 'Basic256Sha256 / Sign & Encrypt',
    },
    lastSync: 'Vừa xong',
  },
  {
    id: 'mqtt-broker',
    name: 'MQTT Telemetry Broker',
    category: 'protocol',
    status: 'operational',
    latencyMs: 8,
    endpoint: 'mqtt://broker.factory.fine.vn:1883',
    description: 'Thu thập tín hiệu cảm biến IoT không dây và gateway phân tán qua giao thức MQTT.',
    details: {
      Clients: '28 online',
      Topics: '86 active',
      Throughput: '340 msg/sec',
      'QoS Level': 'QoS 1 (At least once)',
      Keepalive: '60s',
    },
    lastSync: 'Vừa xong',
  },
  {
    id: 'alarm-engine',
    name: 'Alarm Dispatcher & State Engine',
    category: 'service',
    status: 'operational',
    latencyMs: 5,
    endpoint: 'internal://alarm-worker-01',
    description: 'Đánh giá ngưỡng High/Low, còi báo động phòng điều khiển và gửi thông báo khẩn.',
    details: {
      'Active Alarms': '2 unacknowledged',
      'Total Rules': '320 defined',
      'Dispatch Latency': '45 ms',
      'Notification Queue': '0 pending',
    },
    lastSync: 'Vừa xong',
  },
  {
    id: 'historian',
    name: 'Time-Series Historian Storage',
    category: 'service',
    status: 'operational',
    latencyMs: 12,
    endpoint: 'internal://historian-ingestor',
    description: 'Ghi log chuỗi thời gian liên tục cho đồ thị biểu đồ và nén mẫu dữ liệu cảm biến.',
    details: {
      'Ingest Rate': '2,400 samples/sec',
      'Buffer Queue': '0.2% utilized',
      'Compression Ratio': '4.8 : 1',
      Retention: '90 days raw',
    },
    lastSync: 'Vừa xong',
  },
]

export const MOCK_HEALTH_EVENTS: HealthCheckEvent[] = [
  {
    id: 'evt-1',
    timestamp: '22:05:14',
    component: 'Backend REST API',
    status: 'ok',
    message: 'Health probe HTTP 200 OK phản hồi trong 22ms.',
    responseTimeMs: 22,
  },
  {
    id: 'evt-2',
    timestamp: '21:58:30',
    component: 'PostgreSQL Database',
    status: 'ok',
    message: 'Health query SELECT 1 trả về thành công trong 3ms.',
    responseTimeMs: 3,
  },
  {
    id: 'evt-3',
    timestamp: '21:45:10',
    component: 'OPC UA Industrial Gateway',
    status: 'ok',
    message: 'Đồng bộ 1,420 tag chu kỳ 1000ms ổn định, không mất gói.',
    responseTimeMs: 14,
  },
  {
    id: 'evt-4',
    timestamp: '21:30:00',
    component: 'Alarm Dispatcher',
    status: 'warning',
    message: 'Phát hiện 1 cảnh báo mức HIGH tại Cụm Nấu B102 chưa được xác nhận.',
    responseTimeMs: 6,
  },
  {
    id: 'evt-5',
    timestamp: '21:15:22',
    component: 'MQTT Telemetry Broker',
    status: 'ok',
    message: '28 thiết bị cảm biến duy trì heartbeat và QoS 1 ổn định.',
    responseTimeMs: 8,
  },
  {
    id: 'evt-6',
    timestamp: '20:45:00',
    component: 'Historian Storage',
    status: 'ok',
    message: 'Nén mẫu tự động 1 phút hoàn tất cho 450,000 mẫu dữ liệu.',
    responseTimeMs: 12,
  },
]

export function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / (3600 * 24))
  const hours = Math.floor((seconds % (3600 * 24)) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return `${days} ngày ${hours} giờ ${minutes} phút`
}
