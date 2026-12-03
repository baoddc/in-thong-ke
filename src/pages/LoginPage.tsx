import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { toLoginEmail } from '../lib/auth'
import { markFreshLogin } from '../lib/singleSession'
import Button from '../components/ui/Button'
import { Field, Input } from '../components/ui/Input'

/** Lỗi đăng nhập của Supabase Auth -> thông báo tiếng Việt. */
export function loginErrorMessage(err: { status?: number; code?: string; message?: string }): string {
  if (err.code === 'user_banned' || /banned/i.test(err.message ?? '')) return 'Tài khoản đang chờ duyệt hoặc đã bị khóa, liên hệ quản trị viên'
  if (err.code === 'invalid_credentials' || err.status === 400) return 'Sai tên đăng nhập hoặc mật khẩu'
  if (err.status === 429) return 'Bạn thử quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.'
  if (!err.status || /fetch|network/i.test(err.message ?? '')) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
  return `Không đăng nhập được: ${err.message ?? 'không rõ nguyên nhân'}`
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    markFreshLogin(true) // SessionGuard giành phiên ngay sau khi đăng nhập (đá máy đang dùng tài khoản này)
    const { error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(email), password })
    setBusy(false)
    if (error) { markFreshLogin(false); setError(loginErrorMessage(error)) }
  }

  return (
    <div className="app-bg relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-primary/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-sky-600/30 blur-3xl" />
      <form onSubmit={submit} className="glass relative w-full max-w-md animate-pop-in overflow-hidden rounded-3xl">
        <img src="/header-daidung.png" alt="Công ty Cổ phần Cơ khí Xây dựng Thương mại Đại Dũng" className="m-3 block w-[calc(100%-1.5rem)] rounded-2xl bg-white" />
        <div className="space-y-4 p-4 sm:p-6">
          <div className="space-y-1 text-center">
            <h1 className="text-xl font-bold text-white" data-testid="login-title">In thống kê — Kho An Hạ</h1>
            <p className="text-sm text-slate-200">Đăng nhập để tiếp tục</p>
          </div>
        <Field label="Tên đăng nhập hoặc email" className="!text-slate-100">
          <Input type="text" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email" />
        </Field>
        <div className="relative">
          <Field label="Mật khẩu" className="!text-slate-100">
            <Input type={show ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="pr-20" data-testid="login-password" />
          </Field>
          <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label="Hiện mật khẩu" data-testid="login-toggle-password"
            className="absolute bottom-0 right-0 h-[44px] rounded-card px-3 text-sm font-medium text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {show ? 'Ẩn' : 'Hiện'}
          </button>
        </div>
        {error && <p role="alert" className="rounded-card border border-danger-line bg-danger-soft p-2 text-danger" data-testid="login-error">{error}</p>}
        <Button type="submit" variant="primary" disabled={busy} className="w-full" data-testid="login-submit">
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>
        <p className="text-center text-sm text-slate-100">
          Chưa có tài khoản?{' '}
          <Link to="/dang-ky" className="rounded font-semibold text-white underline underline-offset-2 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" data-testid="login-register-link">Đăng ký</Link>
        </p>
        </div>
      </form>
    </div>
  )
}
