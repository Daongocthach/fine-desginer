// Chỉ dùng cho tùy chọn giao diện không nhạy cảm. Không lưu token hoặc bí mật.
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Storage có thể bị chặn trong chế độ riêng tư hoặc embedded runtime.
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key)
    } catch {
      // Ignore unavailable storage.
    }
  },
}
