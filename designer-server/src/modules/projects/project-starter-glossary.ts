/** Default languages created with every new project (and fallback when importing a package without languages). */
export const DEFAULT_PROJECT_LANGUAGES: ReadonlyArray<{
  locale: string;
  displayName: string;
  isDefault: boolean;
}> = [
  { locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
  { locale: 'en', displayName: 'English', isDefault: false },
  { locale: 'zh-TW', displayName: '繁體中文', isDefault: false },
  { locale: 'zh-CN', displayName: '简体中文', isDefault: false },
];

/**
 * Glossary every new project starts with (and that "add starter terms" merges
 * into existing projects): common app words and operation states in the
 * starter languages vi, en, zh-TW and zh-CN. Widgets use them as `{t.key}`.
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
    key: 'open',
    texts: { vi: 'Mở', en: 'Open', 'zh-TW': '開啟', 'zh-CN': '打开' },
  },
  {
    key: 'close',
    texts: { vi: 'Đóng', en: 'Close', 'zh-TW': '關閉', 'zh-CN': '关闭' },
  },
  {
    key: 'export',
    texts: { vi: 'Xuất', en: 'Export', 'zh-TW': '匯出', 'zh-CN': '导出' },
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
    key: 'status',
    texts: { vi: 'Trạng thái', en: 'Status', 'zh-TW': '狀態', 'zh-CN': '状态' },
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
];
