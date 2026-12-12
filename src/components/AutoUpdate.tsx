import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

const CHECK_MS = 5 * 60 * 1000
const SCRIPT_RE = /<script[^>]*\ssrc="([^"]*\/assets\/[^"]+)"/ // gói chính có tên băm: đổi mỗi lần triển khai bản mới

/**
 * Có bản mới thì tự nạp lại khi người dùng CHUYỂN TRANG — lúc đó dòng nhập dở của trang cũ vốn đã mất nên không mất thêm gì,
 * và không ai phải bấm F5. Không nạp lại giữa lúc đang gõ.
 * So tên gói chính của trang đang chạy với index.html mới nhất trên máy chủ (kiểm tra mỗi 5 phút và khi quay lại tab).
 */
export default function AutoUpdate() {
  const stale = useRef(false)
  const { pathname, search } = useLocation()
  const first = useRef(true)

  useEffect(() => {
    if (!import.meta.env.PROD) return // dev: Vite tự nạp lại
    const current = [...document.scripts].find((s) => s.src.includes('/assets/'))?.getAttribute('src')
    if (!current) return
    const check = async () => {
      try {
        const html = await (await fetch('/index.html', { cache: 'no-store' })).text()
        const latest = SCRIPT_RE.exec(html)?.[1]
        if (latest && latest !== current) stale.current = true
      } catch { /* mất mạng: lần sau kiểm tra lại */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    const timer = setInterval(() => void check(), CHECK_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [])

  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (stale.current) window.location.assign(pathname + search)
  }, [pathname, search])

  return null
}
