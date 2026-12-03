/** Một tài khoản một máy (migration 000037). "Máy" = trình duyệt: mã lưu ở localStorage nên các tab cùng trình duyệt dùng chung. */
const DEVICE_KEY = 'device-id'
const FRESH_KEY = 'claim-session-on-login'
let memoryId: string | null = null // localStorage bị chặn → mã chỉ sống trong tab này

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(DEVICE_KEY, id) }
    return id
  } catch { return (memoryId ??= crypto.randomUUID()) }
}

/** Trang đăng nhập đánh dấu trước khi gọi signInWithPassword: SessionGuard thấy cờ này thì giành phiên thay vì tự đăng xuất. */
export function markFreshLogin(on: boolean) {
  try { if (on) sessionStorage.setItem(FRESH_KEY, '1'); else sessionStorage.removeItem(FRESH_KEY) } catch { /* bỏ qua */ }
}
export function isFreshLogin(): boolean { // chỉ đọc: StrictMode chạy effect hai lần, cờ được xóa sau khi giành phiên xong
  try { return sessionStorage.getItem(FRESH_KEY) === '1' } catch { return false }
}
