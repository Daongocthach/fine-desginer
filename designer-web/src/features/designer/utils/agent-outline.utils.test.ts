import { describe, expect, it } from 'vitest'
import { isAgentOutline } from './agent-outline.utils'

describe('isAgentOutline', () => {
  it('detects outlines written by the server', () => {
    expect(isAgentOutline('Dàn ý: Trạm bơm\n1. Header: tên trạm\n2. KPI: lưu lượng')).toBe(true)
    expect(isAgentOutline('Dàn ý: chưa có vùng')).toBe(false)
    expect(isAgentOutline('Đã dựng màn hình.')).toBe(false)
    expect(isAgentOutline(null)).toBe(false)
  })
})
