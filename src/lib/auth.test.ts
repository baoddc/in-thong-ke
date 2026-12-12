import { describe, expect, it } from 'vitest'
import { canUpdateRow, makeUsername, toLoginEmail, userActions, type Profile } from './auth'

const user = { id: 'u1', role: 'user', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>
const admin = { id: 'a1', role: 'admin', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>

describe('canUpdateRow (bỏ khóa phiếu)', () => {
  it('mọi tài khoản đang hoạt động (user, admin, root) sửa được mọi phiếu/dòng, không cần là người tạo', () => {
    expect(canUpdateRow(user)).toBe(true)
    expect(canUpdateRow(admin)).toBe(true)
    expect(canUpdateRow({ role: 'root', is_active: true })).toBe(true)
  })
  it('Chỉ xem, tài khoản bị khóa, chưa đăng nhập → không sửa được', () => {
    expect(canUpdateRow({ role: 'viewer', is_active: true })).toBe(false)
    expect(canUpdateRow({ ...user, is_active: false })).toBe(false)
    expect(canUpdateRow(null)).toBe(false)
  })
})

describe('userActions (D-014)', () => {
  const R = { id: 'r', role: 'root' } as const
  const A = { id: 'a', role: 'admin' } as const
  const A2 = { id: 'a2', role: 'admin' } as const
  const U = { id: 'u', role: 'user' } as const
  const none = { edit: false, resetPassword: false, toggleActive: false, changeRole: false, approve: false, reject: false }
  const all = { ...none, edit: true, resetPassword: true, toggleActive: true, changeRole: true }
  it.each([
    ['root → user', R, U, all],
    ['root → admin', R, A, all],
    ['root → chính mình: không khóa, không đổi vai trò', R, R, { ...all, toggleActive: false, changeRole: false }],
    ['admin → user: đổi vai trò được (Người dùng ↔ Chỉ xem)', A, U, all],
    ['admin → chính mình: sửa tên + đặt lại mật khẩu, không khóa', A, A, { ...all, toggleActive: false, changeRole: false }],
    ['admin → admin khác', A, A2, none],
    ['admin → root', A, R, none],
    ['user → bất kỳ', U, A, none],
  ])('%s', (_n, me, target, expected) => {
    expect(userActions(me, target)).toEqual(expected)
  })
  it('chưa có hồ sơ → không được gì', () => {
    expect(userActions(null, U)).toEqual(none)
  })
  it('tài khoản chờ duyệt (D-015): admin/root chỉ Duyệt + Từ chối; user thường không được gì', () => {
    const P = { id: 'p', role: 'user', is_pending: true } as const
    const only = { ...none, approve: true, reject: true }
    expect(userActions(R, P)).toEqual(only)
    expect(userActions(A, P)).toEqual(only)
    expect(userActions(U, P)).toEqual(none)
    expect(userActions(A, { ...P, is_pending: false })).toEqual(all)
  })
})

describe('makeUsername (D-013)', () => {
  it.each([
    ['Lê Thái Bão', 'bao.lt'],
    ['Nguyễn Văn Đức', 'duc.nv'],
    ['Lê Thái Quốc', 'quoc.lt'],
    ['Bão', 'bao'],
    ['  đỗ   văn  ĐẠT ', 'dat.dv'],
    ['', ''],
  ])('%s → %s', (name, expected) => {
    expect(makeUsername(name)).toBe(expected)
  })
})

describe('toLoginEmail', () => {
  it('không có @ → gắn email nội bộ, chữ thường, trim; có @ → giữ nguyên', () => {
    expect(toLoginEmail(' Bao.LT ')).toBe('bao.lt@kho-an-ha.local')
    expect(toLoginEmail('a@b.vn')).toBe('a@b.vn')
  })
})
