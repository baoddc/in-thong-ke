// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const signOut = vi.fn()
const row = { value: null as { device_id: string } | null }
let onChange: (p: { new: { device_id?: string } | null }) => void = () => {}
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (n: string, a: unknown) => rpc(n, a),
    auth: { signOut: (o: unknown) => signOut(o) },
    channel: () => { const ch = { on: (_t: string, _f: unknown, cb: typeof onChange) => { onChange = cb; return ch }, subscribe: () => ch }; return ch },
    removeChannel: vi.fn(),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: row.value, error: null }) }) }) }),
  },
}))

import SessionGuard, { KICK_SECONDS } from './SessionGuard'
import { getDeviceId, markFreshLogin } from '../lib/singleSession'

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

beforeEach(() => { rpc.mockResolvedValue({ error: null }); signOut.mockResolvedValue({}) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); row.value = null; markFreshLogin(false); localStorage.clear() })

describe('SessionGuard (một tài khoản một máy)', () => {
  it('chưa có ai giữ phiên → máy này giữ, không báo gì', async () => {
    render(<SessionGuard userId="u1" />); await flush()
    expect(rpc).toHaveBeenCalledWith('claim_session', { p_device: getDeviceId() })
    expect(screen.queryByTestId('session-kicked')).toBeNull()
  })

  it('máy khác đang giữ phiên (mở lại trang) → báo, đếm ngược rồi đăng xuất chỉ máy này (scope local)', async () => {
    vi.useFakeTimers()
    row.value = { device_id: 'may-khac-123' }
    render(<SessionGuard userId="u1" />); await flush()
    expect(screen.getByTestId('session-kicked').textContent).toContain('đăng nhập ở nơi khác')
    expect(screen.getByTestId('kick-seconds').textContent).toBe(String(KICK_SECONDS))
    expect(signOut).not.toHaveBeenCalled()
    const tick = async (n: number) => { for (let i = 0; i < n; i++) await act(async () => { vi.advanceTimersByTime(1000) }) } // mỗi giây một lần render mới
    await tick(KICK_SECONDS - 1)
    expect(screen.getByTestId('kick-seconds').textContent).toBe('1')
    expect(signOut).not.toHaveBeenCalled()
    await tick(1)
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' }) // không global: sẽ đá cả máy mới
  })

  it('đang dùng mà máy khác đăng nhập (Realtime) → báo; bấm "Đăng xuất ngay" thì thoát liền', async () => {
    row.value = { device_id: getDeviceId() }
    render(<SessionGuard userId="u1" />); await flush()
    act(() => onChange({ new: { device_id: getDeviceId() } })) // chính máy này vừa giành → không báo
    expect(screen.queryByTestId('session-kicked')).toBeNull()
    act(() => onChange({ new: { device_id: 'may-khac-123' } }))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    await userEvent.click(screen.getByTestId('kick-now'))
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('vừa đăng nhập bằng mật khẩu → giành phiên và thu hồi các máy khác, không tự đá mình', async () => {
    markFreshLogin(true)
    row.value = { device_id: 'may-khac-123' } // dòng cũ chưa kịp đổi
    render(<SessionGuard userId="u1" />); await flush()
    expect(rpc).toHaveBeenCalledWith('claim_session', { p_device: getDeviceId() })
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' })
    expect(screen.queryByTestId('session-kicked')).toBeNull()
  })
})
