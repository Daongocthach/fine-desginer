/**
 * Glossary every new project starts with (and that "add starter terms" merges
 * into existing projects): common app and SCADA/HMI words in the starter
 * languages vi, en, zh-TW and zh-CN. Widgets use them as `{t.key}`.
 */
export const STARTER_GLOSSARY: ReadonlyArray<{
  key: string;
  texts: Record<string, string>;
}> = [
  {
    key: 'login',
    texts: { vi: 'Đăng nhập', en: 'Log in', 'zh-TW': '登入', 'zh-CN': '登录' },
  },
  {
    key: 'logout',
    texts: {
      vi: 'Đăng xuất',
      en: 'Log out',
      'zh-TW': '登出',
      'zh-CN': '退出登录',
    },
  },
  {
    key: 'register',
    texts: { vi: 'Đăng ký', en: 'Register', 'zh-TW': '註冊', 'zh-CN': '注册' },
  },
  {
    key: 'username',
    texts: {
      vi: 'Tên đăng nhập',
      en: 'Username',
      'zh-TW': '使用者名稱',
      'zh-CN': '用户名',
    },
  },
  {
    key: 'password',
    texts: { vi: 'Mật khẩu', en: 'Password', 'zh-TW': '密碼', 'zh-CN': '密码' },
  },
  {
    key: 'forgot_password',
    texts: {
      vi: 'Quên mật khẩu',
      en: 'Forgot password',
      'zh-TW': '忘記密碼',
      'zh-CN': '忘记密码',
    },
  },
  {
    key: 'change_password',
    texts: {
      vi: 'Đổi mật khẩu',
      en: 'Change password',
      'zh-TW': '變更密碼',
      'zh-CN': '修改密码',
    },
  },
  {
    key: 'account',
    texts: { vi: 'Tài khoản', en: 'Account', 'zh-TW': '帳戶', 'zh-CN': '账户' },
  },
  {
    key: 'profile',
    texts: {
      vi: 'Hồ sơ',
      en: 'Profile',
      'zh-TW': '個人資料',
      'zh-CN': '个人资料',
    },
  },
  {
    key: 'user',
    texts: { vi: 'Người dùng', en: 'User', 'zh-TW': '使用者', 'zh-CN': '用户' },
  },
  {
    key: 'operator',
    texts: {
      vi: 'Vận hành viên',
      en: 'Operator',
      'zh-TW': '操作員',
      'zh-CN': '操作员',
    },
  },
  {
    key: 'admin',
    texts: {
      vi: 'Quản trị viên',
      en: 'Administrator',
      'zh-TW': '管理員',
      'zh-CN': '管理员',
    },
  },
  {
    key: 'welcome',
    texts: { vi: 'Xin chào', en: 'Welcome', 'zh-TW': '歡迎', 'zh-CN': '欢迎' },
  },
  {
    key: 'home',
    texts: { vi: 'Trang chủ', en: 'Home', 'zh-TW': '首頁', 'zh-CN': '首页' },
  },
  {
    key: 'dashboard',
    texts: {
      vi: 'Tổng quan',
      en: 'Dashboard',
      'zh-TW': '儀表板',
      'zh-CN': '仪表板',
    },
  },
  {
    key: 'overview',
    texts: {
      vi: 'Tổng quan hệ thống',
      en: 'System overview',
      'zh-TW': '系統總覽',
      'zh-CN': '系统总览',
    },
  },
  {
    key: 'settings',
    texts: { vi: 'Cài đặt', en: 'Settings', 'zh-TW': '設定', 'zh-CN': '设置' },
  },
  {
    key: 'language',
    texts: { vi: 'Ngôn ngữ', en: 'Language', 'zh-TW': '語言', 'zh-CN': '语言' },
  },
  {
    key: 'help',
    texts: { vi: 'Trợ giúp', en: 'Help', 'zh-TW': '說明', 'zh-CN': '帮助' },
  },
  {
    key: 'about',
    texts: { vi: 'Giới thiệu', en: 'About', 'zh-TW': '關於', 'zh-CN': '关于' },
  },
  {
    key: 'notifications',
    texts: {
      vi: 'Thông báo',
      en: 'Notifications',
      'zh-TW': '通知',
      'zh-CN': '通知',
    },
  },
  {
    key: 'save',
    texts: { vi: 'Lưu', en: 'Save', 'zh-TW': '儲存', 'zh-CN': '保存' },
  },
  {
    key: 'cancel',
    texts: { vi: 'Hủy', en: 'Cancel', 'zh-TW': '取消', 'zh-CN': '取消' },
  },
  {
    key: 'confirm',
    texts: { vi: 'Xác nhận', en: 'Confirm', 'zh-TW': '確認', 'zh-CN': '确认' },
  },
  {
    key: 'ok',
    texts: { vi: 'Đồng ý', en: 'OK', 'zh-TW': '確定', 'zh-CN': '确定' },
  },
  { key: 'yes', texts: { vi: 'Có', en: 'Yes', 'zh-TW': '是', 'zh-CN': '是' } },
  { key: 'no', texts: { vi: 'Không', en: 'No', 'zh-TW': '否', 'zh-CN': '否' } },
  {
    key: 'add',
    texts: { vi: 'Thêm', en: 'Add', 'zh-TW': '新增', 'zh-CN': '添加' },
  },
  {
    key: 'edit',
    texts: { vi: 'Sửa', en: 'Edit', 'zh-TW': '編輯', 'zh-CN': '编辑' },
  },
  {
    key: 'delete',
    texts: { vi: 'Xóa', en: 'Delete', 'zh-TW': '刪除', 'zh-CN': '删除' },
  },
  {
    key: 'search',
    texts: { vi: 'Tìm kiếm', en: 'Search', 'zh-TW': '搜尋', 'zh-CN': '搜索' },
  },
  {
    key: 'filter',
    texts: { vi: 'Lọc', en: 'Filter', 'zh-TW': '篩選', 'zh-CN': '筛选' },
  },
  {
    key: 'refresh',
    texts: {
      vi: 'Làm mới',
      en: 'Refresh',
      'zh-TW': '重新整理',
      'zh-CN': '刷新',
    },
  },
  {
    key: 'apply',
    texts: { vi: 'Áp dụng', en: 'Apply', 'zh-TW': '套用', 'zh-CN': '应用' },
  },
  {
    key: 'back',
    texts: { vi: 'Quay lại', en: 'Back', 'zh-TW': '返回', 'zh-CN': '返回' },
  },
  {
    key: 'next',
    texts: {
      vi: 'Tiếp theo',
      en: 'Next',
      'zh-TW': '下一步',
      'zh-CN': '下一步',
    },
  },
  {
    key: 'previous',
    texts: {
      vi: 'Trước',
      en: 'Previous',
      'zh-TW': '上一步',
      'zh-CN': '上一步',
    },
  },
  {
    key: 'details',
    texts: {
      vi: 'Chi tiết',
      en: 'Details',
      'zh-TW': '詳細資料',
      'zh-CN': '详情',
    },
  },
  {
    key: 'print',
    texts: { vi: 'In', en: 'Print', 'zh-TW': '列印', 'zh-CN': '打印' },
  },
  {
    key: 'export',
    texts: { vi: 'Xuất', en: 'Export', 'zh-TW': '匯出', 'zh-CN': '导出' },
  },
  {
    key: 'import',
    texts: { vi: 'Nhập', en: 'Import', 'zh-TW': '匯入', 'zh-CN': '导入' },
  },
  {
    key: 'select_all',
    texts: {
      vi: 'Chọn tất cả',
      en: 'Select all',
      'zh-TW': '全選',
      'zh-CN': '全选',
    },
  },
  {
    key: 'enable',
    texts: { vi: 'Kích hoạt', en: 'Enable', 'zh-TW': '啟用', 'zh-CN': '启用' },
  },
  {
    key: 'disable',
    texts: {
      vi: 'Vô hiệu hóa',
      en: 'Disable',
      'zh-TW': '停用',
      'zh-CN': '禁用',
    },
  },
  {
    key: 'loading',
    texts: {
      vi: 'Đang tải…',
      en: 'Loading…',
      'zh-TW': '載入中…',
      'zh-CN': '加载中…',
    },
  },
  {
    key: 'success',
    texts: {
      vi: 'Thành công',
      en: 'Success',
      'zh-TW': '成功',
      'zh-CN': '成功',
    },
  },
  {
    key: 'error',
    texts: { vi: 'Lỗi', en: 'Error', 'zh-TW': '錯誤', 'zh-CN': '错误' },
  },
  {
    key: 'no_data',
    texts: {
      vi: 'Không có dữ liệu',
      en: 'No data',
      'zh-TW': '無資料',
      'zh-CN': '无数据',
    },
  },
  {
    key: 'start',
    texts: { vi: 'Khởi động', en: 'Start', 'zh-TW': '啟動', 'zh-CN': '启动' },
  },
  {
    key: 'stop',
    texts: { vi: 'Dừng', en: 'Stop', 'zh-TW': '停止', 'zh-CN': '停止' },
  },
  {
    key: 'emergency_stop',
    texts: {
      vi: 'Dừng khẩn cấp',
      en: 'Emergency stop',
      'zh-TW': '緊急停止',
      'zh-CN': '紧急停止',
    },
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
  {
    key: 'ready',
    texts: { vi: 'Sẵn sàng', en: 'Ready', 'zh-TW': '就緒', 'zh-CN': '就绪' },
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
    key: 'local',
    texts: { vi: 'Tại chỗ', en: 'Local', 'zh-TW': '本地', 'zh-CN': '本地' },
  },
  {
    key: 'remote',
    texts: { vi: 'Từ xa', en: 'Remote', 'zh-TW': '遠端', 'zh-CN': '远程' },
  },
  {
    key: 'reset',
    texts: { vi: 'Đặt lại', en: 'Reset', 'zh-TW': '復位', 'zh-CN': '复位' },
  },
  {
    key: 'ack',
    texts: {
      vi: 'Xác nhận báo động',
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
    key: 'alarm_list',
    texts: {
      vi: 'Danh sách báo động',
      en: 'Alarm list',
      'zh-TW': '警報列表',
      'zh-CN': '报警列表',
    },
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
    key: 'maintenance',
    texts: {
      vi: 'Bảo trì',
      en: 'Maintenance',
      'zh-TW': '維護',
      'zh-CN': '维护',
    },
  },
  {
    key: 'connected',
    texts: {
      vi: 'Đã kết nối',
      en: 'Connected',
      'zh-TW': '已連線',
      'zh-CN': '已连接',
    },
  },
  {
    key: 'disconnected',
    texts: {
      vi: 'Mất kết nối',
      en: 'Disconnected',
      'zh-TW': '已斷線',
      'zh-CN': '已断开',
    },
  },
  {
    key: 'online',
    texts: { vi: 'Trực tuyến', en: 'Online', 'zh-TW': '線上', 'zh-CN': '在线' },
  },
  {
    key: 'offline',
    texts: {
      vi: 'Ngoại tuyến',
      en: 'Offline',
      'zh-TW': '離線',
      'zh-CN': '离线',
    },
  },
  {
    key: 'production',
    texts: {
      vi: 'Sản xuất',
      en: 'Production',
      'zh-TW': '生產',
      'zh-CN': '生产',
    },
  },
  {
    key: 'report',
    texts: { vi: 'Báo cáo', en: 'Report', 'zh-TW': '報表', 'zh-CN': '报表' },
  },
  {
    key: 'history',
    texts: { vi: 'Lịch sử', en: 'History', 'zh-TW': '歷史', 'zh-CN': '历史' },
  },
  {
    key: 'trend',
    texts: { vi: 'Xu hướng', en: 'Trend', 'zh-TW': '趨勢', 'zh-CN': '趋势' },
  },
  {
    key: 'date',
    texts: { vi: 'Ngày', en: 'Date', 'zh-TW': '日期', 'zh-CN': '日期' },
  },
  {
    key: 'time',
    texts: { vi: 'Thời gian', en: 'Time', 'zh-TW': '時間', 'zh-CN': '时间' },
  },
  {
    key: 'value',
    texts: { vi: 'Giá trị', en: 'Value', 'zh-TW': '數值', 'zh-CN': '数值' },
  },
  {
    key: 'unit',
    texts: { vi: 'Đơn vị', en: 'Unit', 'zh-TW': '單位', 'zh-CN': '单位' },
  },
  {
    key: 'total',
    texts: { vi: 'Tổng', en: 'Total', 'zh-TW': '總計', 'zh-CN': '总计' },
  },
  {
    key: 'minimum',
    texts: {
      vi: 'Nhỏ nhất',
      en: 'Minimum',
      'zh-TW': '最小值',
      'zh-CN': '最小值',
    },
  },
  {
    key: 'maximum',
    texts: {
      vi: 'Lớn nhất',
      en: 'Maximum',
      'zh-TW': '最大值',
      'zh-CN': '最大值',
    },
  },
  {
    key: 'average',
    texts: {
      vi: 'Trung bình',
      en: 'Average',
      'zh-TW': '平均值',
      'zh-CN': '平均值',
    },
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
    key: 'humidity',
    texts: { vi: 'Độ ẩm', en: 'Humidity', 'zh-TW': '濕度', 'zh-CN': '湿度' },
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
    key: 'power',
    texts: { vi: 'Công suất', en: 'Power', 'zh-TW': '功率', 'zh-CN': '功率' },
  },
  {
    key: 'energy',
    texts: { vi: 'Điện năng', en: 'Energy', 'zh-TW': '電能', 'zh-CN': '电能' },
  },
  {
    key: 'voltage',
    texts: { vi: 'Điện áp', en: 'Voltage', 'zh-TW': '電壓', 'zh-CN': '电压' },
  },
  {
    key: 'current',
    texts: { vi: 'Dòng điện', en: 'Current', 'zh-TW': '電流', 'zh-CN': '电流' },
  },
  {
    key: 'frequency',
    texts: { vi: 'Tần số', en: 'Frequency', 'zh-TW': '頻率', 'zh-CN': '频率' },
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
    key: 'fan',
    texts: { vi: 'Quạt', en: 'Fan', 'zh-TW': '風扇', 'zh-CN': '风机' },
  },
  {
    key: 'tank',
    texts: { vi: 'Bồn chứa', en: 'Tank', 'zh-TW': '儲槽', 'zh-CN': '储罐' },
  },
  {
    key: 'conveyor',
    texts: {
      vi: 'Băng tải',
      en: 'Conveyor',
      'zh-TW': '輸送帶',
      'zh-CN': '输送带',
    },
  },
];
