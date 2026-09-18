import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

export const defaultResources = {
  vi: {
    translation: {
      common: {
        save: 'Lưu',
        cancel: 'Hủy',
        delete: 'Xóa',
        edit: 'Chỉnh sửa',
        loading: 'Đang tải...',
        success: 'Thành công',
        error: 'Đã có lỗi xảy ra',
        logout: 'Đăng xuất',
        confirm: 'Xác nhận',
        search: 'Tìm kiếm...',
      },
      nav: {
        dashboard: 'Tổng quan',
        projects: 'Dự án',
        designer: 'Thiết kế SCADA',
        settings: 'Cài đặt',
        users: 'Người dùng',
      },
      auth: {
        login: 'Đăng nhập',
        register: 'Đăng ký',
        username: 'Tên đăng nhập',
        password: 'Mật khẩu',
      },
      designer: {
        title: 'FINE SCADA / HMI Designer',
        run: 'Chạy',
        stop: 'Dừng',
        saveProject: 'Lưu dự án',
        zoomIn: 'Phóng to',
        zoomOut: 'Thu nhỏ',
      },
    },
  },
  en: {
    translation: {
      common: {
        save: 'Save',
        cancel: 'Cancel',
        delete: 'Delete',
        edit: 'Edit',
        loading: 'Loading...',
        success: 'Success',
        error: 'An error occurred',
        logout: 'Logout',
        confirm: 'Confirm',
        search: 'Search...',
      },
      nav: {
        dashboard: 'Dashboard',
        projects: 'Projects',
        designer: 'SCADA Designer',
        settings: 'Settings',
        users: 'Users',
      },
      auth: {
        login: 'Login',
        register: 'Register',
        username: 'Username',
        password: 'Password',
      },
      designer: {
        title: 'FINE SCADA / HMI Designer',
        run: 'Run',
        stop: 'Stop',
        saveProject: 'Save Project',
        zoomIn: 'Zoom In',
        zoomOut: 'Zoom Out',
      },
    },
  },
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: defaultResources,
    fallbackLng: 'vi',
    supportedLngs: ['vi', 'en'],
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
  })

export default i18n
