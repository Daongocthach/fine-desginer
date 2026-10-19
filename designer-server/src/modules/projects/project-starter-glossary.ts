/**
 * Glossary every new project starts with: common SCADA/HMI words in the
 * starter languages (vi, en, zh-TW, zh-CN). Widgets use them as `{t.key}`.
 */
export const STARTER_GLOSSARY: ReadonlyArray<{
  key: string;
  texts: Record<string, string>;
}> = [
  {
    key: 'start',
    texts: { vi: 'Khởi động', en: 'Start', 'zh-TW': '啟動', 'zh-CN': '启动' },
  },
  {
    key: 'stop',
    texts: { vi: 'Dừng', en: 'Stop', 'zh-TW': '停止', 'zh-CN': '停止' },
  },
  {
    key: 'running',
    texts: {
      vi: 'Đang chạy',
      en: 'Running',
      'zh-TW': '運行中',
      'zh-CN': '运行中',
    },
  },
  {
    key: 'stopped',
    texts: {
      vi: 'Đã dừng',
      en: 'Stopped',
      'zh-TW': '已停止',
      'zh-CN': '已停止',
    },
  },
  { key: 'on', texts: { vi: 'Bật', en: 'On', 'zh-TW': '開', 'zh-CN': '开' } },
  { key: 'off', texts: { vi: 'Tắt', en: 'Off', 'zh-TW': '關', 'zh-CN': '关' } },
  {
    key: 'open',
    texts: { vi: 'Mở', en: 'Open', 'zh-TW': '開啟', 'zh-CN': '打开' },
  },
  {
    key: 'close',
    texts: { vi: 'Đóng', en: 'Close', 'zh-TW': '關閉', 'zh-CN': '关闭' },
  },
  {
    key: 'auto',
    texts: { vi: 'Tự động', en: 'Auto', 'zh-TW': '自動', 'zh-CN': '自动' },
  },
  {
    key: 'manual',
    texts: { vi: 'Thủ công', en: 'Manual', 'zh-TW': '手動', 'zh-CN': '手动' },
  },
  {
    key: 'reset',
    texts: { vi: 'Đặt lại', en: 'Reset', 'zh-TW': '復位', 'zh-CN': '复位' },
  },
  {
    key: 'ack',
    texts: {
      vi: 'Xác nhận',
      en: 'Acknowledge',
      'zh-TW': '確認',
      'zh-CN': '确认',
    },
  },
  {
    key: 'status',
    texts: { vi: 'Trạng thái', en: 'Status', 'zh-TW': '狀態', 'zh-CN': '状态' },
  },
  {
    key: 'normal',
    texts: {
      vi: 'Bình thường',
      en: 'Normal',
      'zh-TW': '正常',
      'zh-CN': '正常',
    },
  },
  {
    key: 'alarm',
    texts: { vi: 'Báo động', en: 'Alarm', 'zh-TW': '警報', 'zh-CN': '报警' },
  },
  {
    key: 'warning',
    texts: { vi: 'Cảnh báo', en: 'Warning', 'zh-TW': '警告', 'zh-CN': '警告' },
  },
  {
    key: 'fault',
    texts: { vi: 'Sự cố', en: 'Fault', 'zh-TW': '故障', 'zh-CN': '故障' },
  },
  {
    key: 'setpoint',
    texts: {
      vi: 'Giá trị đặt',
      en: 'Setpoint',
      'zh-TW': '設定值',
      'zh-CN': '设定值',
    },
  },
  {
    key: 'temperature',
    texts: {
      vi: 'Nhiệt độ',
      en: 'Temperature',
      'zh-TW': '溫度',
      'zh-CN': '温度',
    },
  },
  {
    key: 'pressure',
    texts: { vi: 'Áp suất', en: 'Pressure', 'zh-TW': '壓力', 'zh-CN': '压力' },
  },
  {
    key: 'level',
    texts: { vi: 'Mức', en: 'Level', 'zh-TW': '液位', 'zh-CN': '液位' },
  },
  {
    key: 'flow',
    texts: { vi: 'Lưu lượng', en: 'Flow', 'zh-TW': '流量', 'zh-CN': '流量' },
  },
  {
    key: 'speed',
    texts: { vi: 'Tốc độ', en: 'Speed', 'zh-TW': '速度', 'zh-CN': '速度' },
  },
  {
    key: 'pump',
    texts: { vi: 'Bơm', en: 'Pump', 'zh-TW': '泵', 'zh-CN': '泵' },
  },
  {
    key: 'valve',
    texts: { vi: 'Van', en: 'Valve', 'zh-TW': '閥門', 'zh-CN': '阀门' },
  },
  {
    key: 'motor',
    texts: { vi: 'Động cơ', en: 'Motor', 'zh-TW': '馬達', 'zh-CN': '电机' },
  },
  {
    key: 'tank',
    texts: { vi: 'Bồn chứa', en: 'Tank', 'zh-TW': '儲槽', 'zh-CN': '储罐' },
  },
];
