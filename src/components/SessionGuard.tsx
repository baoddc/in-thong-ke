import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { getDeviceId, isFreshLogin, markFreshLogin } from '../lib/singleSession'
import Button from './ui/Button'

export const KICK_SECONDS = 10

/**
 * Một tài khoản một máy. Vừa đăng nhập bằng mật khẩu → giành phiên (rpc claim_session) và thu hồi phiên các máy khác;
 * ngược lại (mở lại trang / nghe Realtime) thấy máy giữ phiên khác mình → báo đã đăng nhập ở nơi khác, đếm ngược rồi đăng xuất.
 * Đăng xuất dùng scope 'local': mặc định (global) sẽ đá luôn cả máy mới.
 */
export default function SessionGuard({ userId }: { userId: string }) {
  const [left, setLeft] = useState<number | null>(null) // null = bình thường

  useEffect(() => {
    const me = getDeviceId()
    let alive = true
    const check = (device?: string) => { if (alive && device && device !== me) setLeft((l) => l ?? KICK_SECONDS) }
    const claim = async () => {
      const { error } = await supabase.rpc('claim_session', { p_device: me })
      markFreshLogin(false)
      if (!error) void supabase.auth.signOut({ scope: 'others' }) // thu hồi refresh token máy cũ: bỏ qua thông báo cũng không vào lại được
    }
    // Nghe trước rồi mới đọc: không lỡ thay đổi chen giữa.
    const ch = supabase.channel(`single-session-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_sessions', filter: `user_id=eq.${userId}` },
        (p) => check((p.new as { device_id?: string } | null)?.device_id))
      .subscribe()
    if (isFreshLogin()) void claim()
    else {
      void supabase.from('user_sessions').select('device_id').eq('user_id', userId).maybeSingle().then(({ data, error }) => {
        if (!alive || error) return
        if (data) check(data.device_id)
        else void claim() // phiên có từ trước khi bật tính năng: máy mở trước giữ phiên
      })
    }
    return () => { alive = false; void supabase.removeChannel(ch) }
  }, [userId])

  useEffect(() => {
    if (left === null) return
    if (left <= 0) { void supabase.auth.signOut({ scope: 'local' }); return }
    const t = setTimeout(() => setLeft((l) => (l === null ? l : l - 1)), 1000)
    return () => clearTimeout(t)
  }, [left])

  if (left === null) return null
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 p-4" data-testid="session-kicked">
      <div role="alertdialog" aria-modal="true" aria-labelledby="kick-title" aria-describedby="kick-desc" className="w-full max-w-sm animate-pop-in rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="kick-title" className="text-lg font-bold text-gray-900">Tài khoản đã đăng nhập ở nơi khác</h2>
        <p id="kick-desc" className="mt-2 text-sm text-gray-700">
          Tài khoản của bạn vừa được đăng nhập trên một máy khác. Mỗi tài khoản chỉ dùng được trên một máy,
          nên bạn sẽ bị đăng xuất sau <b data-testid="kick-seconds">{left}</b> giây.
        </p>
        <div className="mt-4 flex justify-end">
          <Button variant="primary" onClick={() => setLeft(0)} data-testid="kick-now">Đăng xuất ngay</Button>
        </div>
      </div>
    </div>
  )
}
