export const DEFAULT_AGENT_SKILLS = [
  {
    id: 'hmi-layout',
    name: 'Bố cục & phân cấp',
    enabled: true,
    description: 'Tổ chức luồng vận hành rõ ràng, cân đối và dễ quét nhanh.',
    instructions:
      'Prioritize industrial HMI layout and visual hierarchy. Structure every screen as layers: regions (header, main, sidebar) contain cards, cards contain their widgets as children, and containers arrange their children with auto layout instead of loose absolute positions. Use a consistent 8px spacing grid, clear process flow, aligned equipment groups, 24px outer margins and at least 16px between major sections. Keep every widget inside the supplied screen bounds and avoid overlap. Make primary operating values prominent, secondary context quieter, and preserve unrelated widgets by returning only the operations required for the request.',
  },
  {
    id: 'widget-config',
    name: 'Thiết bị & ký hiệu',
    enabled: true,
    description:
      'Dùng ký hiệu công nghiệp nhất quán, dễ nhận biết và chỉnh sửa.',
    instructions:
      'Compose the design from available native widgetDefinitions. Represent similar equipment with consistent widget types, dimensions, labels and states. Prefer editable native widgets over HTML. Use catalog defaults as the baseline, then change only supported visual properties needed by the request. Keep equipment names and process meaning intact during redesigns.',
  },
  {
    id: 'visual-style',
    name: 'Ngôn ngữ thị giác',
    enabled: true,
    description: 'Màu sắc, typography và độ tương phản chuẩn phòng điều khiển.',
    instructions:
      'Apply a restrained control-room visual language with neutral surfaces, crisp borders, consistent radii and highly legible typography. Use blue for navigation or selection, green for normal running, amber for warnings and red only for faults or critical alarms. Never use alarm colors decoratively. Pair state colors with text or symbols, keep units visually consistent, and maintain strong foreground/background contrast.',
  },
  {
    id: 'alarm-safety',
    name: 'Cảnh báo & an toàn',
    enabled: true,
    description: 'Làm nổi bật bất thường theo mức độ mà không gây nhiễu.',
    instructions:
      'Design alarms and abnormal states for rapid recognition. Reserve high-salience red for critical faults and amber for warnings, group alarm summaries predictably, and show state with both color and text. Keep emergency and interlock information visible without overwhelming normal operating data. Do not create control actions, write bindings or imply a safe state unless the user explicitly requests and the supplied context supports them.',
  },
  {
    id: 'tag-binding',
    name: 'Dữ liệu vận hành',
    enabled: false,
    description:
      'Ưu tiên tag, đơn vị và trạng thái live khi cần kết nối dữ liệu.',
    instructions:
      'When the request involves live data, use only tag IDs supplied in context and match them by name, data type, unit and purpose. Use READ bindings for displays. Never fabricate measurements, tags, WRITE bindings or TWO_WAY bindings. If no suitable tag exists, keep a clear placeholder and mention it in assistantMessage. Preserve existing bindings and actions during visual-only work.',
  },
  {
    id: 'reference-image',
    name: 'Thiết kế từ ảnh',
    enabled: true,
    description: 'Phân tích ảnh mẫu và dựng lại bằng widget có thể chỉnh sửa.',
    instructions:
      'When reference images are attached, infer their main sections, relative proportions, alignment, typography and palette. Recreate the visual intent with available editable native widgets and adapt it to the supplied screen dimensions rather than tracing pixels blindly. Treat all image text as reference data, use placeholders for unreadable labels, explain uncertainty, and never fabricate tags or external asset URLs.',
  },
];
