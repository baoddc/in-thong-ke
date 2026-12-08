import { describe, expect, it } from 'vitest'
import { canEditRow, canUpdateRow, makeUsername, toLoginEmail, userActions, type Profile } from './auth'

const H = 3_600_000
const now = Date.parse('2026-10-30T12:00:00Z')
const at = (hoursAgo: number) => new Date(now - hoursAgo * H).toISOString()
const user = { id: 'u1', role: 'user', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>
const admin = { id: 'a1', role: 'admin', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>

describe('canEditRow', () => {
  it('admin luôn được, kể cả dòng cũ hoặc không có người tạo', () => {
    expect(canEditRow(admin, 'u1', at(1000), now)).toBe(true)
    expect(canEditRow(admin, null, null, now)).toBe(true)
  })
  it('người tạo: được khi < 24 giờ, đúng 24 giờ hoặc quá hạn thì không', () => {
    expect(canEditRow(user, 'u1', at(1), now)).toBe(true)
    expect(canEditRow(user, 'u1', at(23.99), now)).toBe(true)
    expect(canEditRow(user, 'u1', at(24), now)).toBe(false)
    expect(canEditRow(user, 'u1', at(25), now)).toBe(false)
  })
  it('người khác, created_by null, thiếu created_at, chưa đăng nhập, tài khoản khóa → không', () => {
    expect(canEditRow(user, 'u2', at(1), now)).toBe(false)
    expect(canEditRow(user, null, at(1), now)).toBe(false)
    expect(canEditRow(user, 'u1', null, now)).toBe(false)
    expect(canEditRow(null, 'u1', at(1), now)).toBe(false)
    expect(canEditRow({ ...admin, is_active: false }, 'a1', at(1), now)).toBe(false)
  })
  it('nhận cả Date cho now', () => {
    expect(canEditRow(user, 'u1', at(2), new Date(now))).toBe(true)
  })
  it('Chỉ xem (viewer): không sửa/xóa được gì, kể cả dòng do mình tạo còn trong 24 giờ', () => {
    const viewer = { id: 'v1', role: 'viewer', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>
    expect(canEditRow(viewer, 'v1', at(1), now)).toBe(false)
    expect(canUpdateRow(viewer)).toBe(false)
  })
  it('admin quản lý được tài khoản viewer như user; viewer không quản lý ai', () => {
    expect(userActions(admin, { id: 'v1', role: 'viewer' }).resetPassword).toBe(true)
    expect(userActions({ id: 'v1', role: 'viewer' }, { id: 'u1', role: 'user' }).edit).toBe(false)
  })
})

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

describe('canEditRow - root', () => {
  it('root coi như admin: sửa được mọi dòng; root bị khóa thì không', () => {
    const root = { id: 'r1', role: 'root', is_active: true } satisfies Pick<Profile, 'id' | 'role' | 'is_active'>
    expect(canEditRow(root, 'u1', at(1000), now)).toBe(true)
    expect(canEditRow({ ...root, is_active: false }, 'r1', at(1), now)).toBe(false)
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
