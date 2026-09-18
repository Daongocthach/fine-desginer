// Chỉ dùng cho tùy chọn giao diện không nhạy cảm. Không lưu token hoặc bí mật.
export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    localStorage.setItem(key, value)
  },
  remove(key) {
    localStorage.removeItem(key)
  },
}
