// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const signIn = vi.fn()
const updateUser = vi.fn()
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: (a: unknown) => signIn(a), updateUser: (a: unknown) => updateUser(a) } } }))

import { ChangePasswordModal } from './UserModals'
import { ToastProvider } from './ui/Toast'

beforeAll(() => { HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') } })
afterEach(() => { cleanup(); vi.clearAllMocks() })

const setup = () => {
  const onClose = vi.fn()
  render(<ToastProvider><ChangePasswordModal email="bao.lt@kho-an-ha.local" onClose={onClose} /></ToastProvider>)
  const type = async (cur: string, pw: string, pw2: string) => {
    if (cur) await userEvent.type(screen.getByTestId('change-pw-current'), cur)
    if (pw) await userEvent.type(screen.getByTestId('change-pw-new'), pw)
    if (pw2) await userEvent.type(screen.getByTestId('change-pw-again'), pw2)
    await userEvent.click(screen.getByTestId('change-pw-submit'))
  }
  return { onClose, type }
}

describe('ChangePasswordModal (người dùng tự đổi mật khẩu)', () => {
  it('kiểm tra trước khi gửi: thiếu mật khẩu hiện tại, mới quá ngắn, nhập lại không khớp → không gọi máy chủ', async () => {
    const { type } = setup()
    await type('', '123', '456')
    expect(screen.getByTestId('change-pw').textContent).toContain('Nhập mật khẩu hiện tại.')
    expect(screen.getByTestId('change-pw').textContent).toContain('ít nhất 6 ký tự')
    expect(screen.getByTestId('change-pw').textContent).toContain('Mật khẩu nhập lại không khớp.')
    expect(signIn).not.toHaveBeenCalled()
  })

  it('mật khẩu mới trùng mật khẩu hiện tại → báo, không gọi máy chủ', async () => {
    const { type } = setup()
    await type('abcdef', 'abcdef', 'abcdef')
    expect(screen.getByTestId('change-pw').textContent).toContain('khác mật khẩu hiện tại')
    expect(signIn).not.toHaveBeenCalled()
  })

  it('sai mật khẩu hiện tại → báo, KHÔNG đổi', async () => {
    signIn.mockResolvedValue({ error: { status: 400, message: 'Invalid login credentials' } })
    const { type, onClose } = setup()
    await type('saimk1', 'moi12345', 'moi12345')
    expect(signIn).toHaveBeenCalledWith({ email: 'bao.lt@kho-an-ha.local', password: 'saimk1' })
    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeTruthy()
    expect(updateUser).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('đúng mật khẩu hiện tại → đổi sang mật khẩu mới rồi đóng', async () => {
    signIn.mockResolvedValue({ error: null })
    updateUser.mockResolvedValue({ error: null })
    const { type, onClose } = setup()
    await type('cu123456', 'moi12345', 'moi12345')
    expect(updateUser).toHaveBeenCalledWith({ password: 'moi12345' })
    expect(onClose).toHaveBeenCalled()
  })
})
