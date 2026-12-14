import {
  Bot,
  Cable,
  Globe,
  LifeBuoy,
  PenTool,
  Rocket,
  ServerCog,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface GuideArticleMeta {
  slug: string
  title: string
  description: string
}

export interface GuideChapter {
  id: string
  title: string
  description: string
  icon: LucideIcon
  articles: GuideArticleMeta[]
}

/**
 * Table of contents of the user guide. Each article's body is `<slug>.md` in this folder.
 * The guide is written in Vietnamese only, whatever the UI language.
 */
export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'getting-started',
    title: 'Bắt đầu',
    description: 'Tài khoản, dự án đầu tiên và các khu vực của trình thiết kế.',
    icon: Sparkles,
    articles: [
      { slug: 'account', title: 'Tài khoản và tuỳ chọn cá nhân', description: 'Đăng nhập, hồ sơ, mật khẩu, ngôn ngữ và giao diện.' },
      { slug: 'projects', title: 'Tạo và quản lý dự án', description: 'Tạo mới, nhập từ file, lưu trữ và xoá dự án.' },
      { slug: 'designer-tour', title: 'Làm quen trình thiết kế', description: 'Thanh công cụ, canvas, Layers, Inspector và các panel.' },
      { slug: 'shortcuts', title: 'Phím tắt', description: 'Các tổ hợp phím giúp thiết kế nhanh hơn.' },
    ],
  },
  {
    id: 'collaboration',
    title: 'Cộng tác và phân quyền',
    description: 'Mời thành viên, quản lý người dùng, vai trò và cùng chỉnh sửa.',
    icon: Users,
    articles: [
      { slug: 'project-members', title: 'Thêm thành viên vào dự án', description: 'Mời đồng nghiệp và chọn quyền trong dự án.' },
      { slug: 'users-roles', title: 'Người dùng và vai trò', description: 'Tạo tài khoản hệ thống và phân quyền theo vai trò.' },
      { slug: 'realtime-collaboration', title: 'Cùng chỉnh sửa thời gian thực', description: 'Nhiều người cùng làm trên một màn hình.' },
      { slug: 'audit-logs', title: 'Nhật ký hoạt động', description: 'Xem ai đã làm gì, lúc nào.' },
    ],
  },
  {
    id: 'ai',
    title: 'AI và MCP',
    description: 'Thiết kế bằng trò chuyện và điều khiển FineDesign từ công cụ AI bên ngoài.',
    icon: Bot,
    articles: [
      { slug: 'ai-agent-chat', title: 'Trò chuyện với AI Agent', description: 'Nhờ AI dựng màn hình, gắn tag và chỉnh widget.' },
      { slug: 'mcp-connect', title: 'Kết nối MCP', description: 'Gắn FineDesign vào Claude Code, Codex, Cursor bằng token truy cập.' },
      { slug: 'ai-router', title: 'Bảng điều khiển AI (9Router)', description: 'Chọn nhà cung cấp, model và khoá API cho AI.' },
    ],
  },
  {
    id: 'connections',
    title: 'Kết nối truyền thông',
    description: 'Lấy dữ liệu từ PLC, broker, cơ sở dữ liệu và API.',
    icon: Cable,
    articles: [
      { slug: 'connections-overview', title: 'Tổng quan kết nối và tag', description: 'Kết nối, tag và các giao thức được hỗ trợ.' },
      { slug: 'opc-ua', title: 'Kết nối OPC UA', description: 'Thêm endpoint, duyệt node và tạo tag.' },
      { slug: 'modbus-tcp', title: 'Kết nối Modbus', description: 'Modbus TCP/RTU, Unit ID, vùng thanh ghi và kiểu dữ liệu.' },
      { slug: 'mqtt', title: 'Kết nối MQTT', description: 'Broker, topic, payload JSON và tuỳ chọn nâng cao.' },
      { slug: 'database-query', title: 'Tag từ cơ sở dữ liệu (SQL)', description: 'Lấy giá trị tag bằng câu truy vấn.' },
      { slug: 'http-rest-api', title: 'HTTP API và REST API', description: 'Lưu request HTTP thành hàm REST, dùng trong script và bảng HTTP.' },
      { slug: 'variables-tags', title: 'Biến nội bộ, xem và ép giá trị tag', description: 'Biến, theo dõi giá trị trực tiếp và Force Value.' },
    ],
  },
  {
    id: 'design',
    title: 'Thiết kế màn hình',
    description: 'Widget, gắn dữ liệu, biểu đồ, 3D, sự kiện và script.',
    icon: PenTool,
    articles: [
      { slug: 'widgets-basics', title: 'Thêm và sắp xếp widget', description: 'Kéo thả, căn chỉnh, nhóm, auto layout.' },
      { slug: 'data-binding', title: 'Gắn dữ liệu cho widget', description: 'Binding, biến đổi giá trị, gắn hàng loạt, đổi màu theo giá trị.' },
      { slug: 'screens-navigation', title: 'Màn hình, master, popup và điều hướng', description: 'Tổ chức màn hình và chuyển trang.' },
      { slug: 'symbols-pipes', title: 'Symbol, icon và đường ống', description: 'Icon, symbol SCADA, lưu symbol dùng lại và đường ống.' },
      { slug: 'charts', title: 'Biểu đồ và xu hướng', description: 'Chart, Realtime Trend, Pie, Scatter.' },
      { slug: 'tables', title: 'Bảng dữ liệu', description: 'Data Table, Tag Table, HTTP Table, Repeater.' },
      { slug: 'controls', title: 'Nút bấm và điều khiển nhập liệu', description: 'Button, Switch, Input… và ghi giá trị xuống tag.' },
      { slug: 'model-3d', title: 'Mô hình 3D', description: 'Tải mô hình, xoay, phóng to và gắn dữ liệu.' },
      { slug: 'media', title: 'Ảnh, video và HTML', description: 'Nhúng hình ảnh, video và mã HTML.' },
      { slug: 'alarms', title: 'Cảnh báo', description: 'Hiển thị và theo dõi cảnh báo.' },
      { slug: 'events-scripts', title: 'Sự kiện và script', description: 'Hành động theo sự kiện và code của dự án.' },
      { slug: 'simulator-preview', title: 'Giả lập và xem trước', description: 'Thử màn hình với dữ liệu giả trước khi xuất bản.' },
    ],
  },
  {
    id: 'localization',
    title: 'Đa ngôn ngữ',
    description: 'Hiển thị màn hình bằng nhiều ngôn ngữ.',
    icon: Globe,
    articles: [
      { slug: 'project-languages', title: 'Đa ngôn ngữ cho dự án', description: 'Ngôn ngữ, bảng thuật ngữ và widget chọn ngôn ngữ.' },
    ],
  },
  {
    id: 'publish',
    title: 'Xuất bản và Runtime',
    description: 'Đưa dự án vào chạy thật cho người vận hành.',
    icon: Rocket,
    articles: [
      { slug: 'publish-runtime', title: 'Xuất bản và chạy Runtime', description: 'Publish, cổng runtime và mở từ máy khác.' },
      { slug: 'releases', title: 'Bản phát hành (Releases)', description: 'Đóng gói, theo dõi tiến trình và tải bản build.' },
      { slug: 'project-database', title: 'Cơ sở dữ liệu dự án', description: 'Xem và quản lý dữ liệu Runtime của dự án.' },
    ],
  },
  {
    id: 'operations',
    title: 'Vận hành hệ thống',
    description: 'Cài đặt, cập nhật, sao lưu và khôi phục trên máy chủ.',
    icon: ServerCog,
    articles: [
      { slug: 'windows-operations', title: 'Vận hành trên Windows', description: 'Cài đặt, cập nhật nhanh, chuyển dữ liệu, sao lưu, khôi phục.' },
    ],
  },
  {
    id: 'support',
    title: 'Hỗ trợ',
    description: 'Câu hỏi thường gặp, xử lý sự cố và liên hệ.',
    icon: LifeBuoy,
    articles: [
      { slug: 'faq', title: 'Câu hỏi thường gặp', description: 'Giải đáp nhanh các thắc mắc phổ biến.' },
      { slug: 'troubleshooting', title: 'Xử lý sự cố', description: 'Không kết nối được, tag không lên giá trị, lỗi 401…' },
      { slug: 'feedback-support', title: 'Góp ý và liên hệ hỗ trợ', description: 'Gửi phản hồi kèm thông tin thiết bị.' },
    ],
  },
]
