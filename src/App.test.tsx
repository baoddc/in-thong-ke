// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./pages/UsersPage', () => ({ default: () => <p>Trang người dùng</p> }))
const invoke = vi.fn()
vi.mock('./lib/supabase', () => ({
  supabase: {
    channel: () => { const ch = { on: () => ch, subscribe: () => ch, presenceState: () => ({}), track: vi.fn(), untrack: vi.fn() }; return ch }, removeChannel: vi.fn(), // Realtime yêu cầu sửa (D-020) + Presence (D-024)
    rpc: () => Promise.resolve({ data: [], error: null }), // my_incomplete_items (D-027)
    auth: { signOut: vi.fn() }, functions: { invoke: (n: string, o: unknown) => invoke(n, o) },
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ count: 4, error: null }) }) }), // số yêu cầu sửa chờ duyệt (D-019)
  },
}))
const prof: { value: { id: string; full_name: string; role: 'root' | 'admin' | 'user'; is_active: boolean } | null } = { value: null }
vi.mock('./lib/useProfile', () => ({
  ProfileProvider: ({ children }: { children: unknown }) => children,
  useProfile: () => ({ profile: prof.value, isAdmin: prof.value?.role === 'admin' || prof.value?.role === 'root', isRoot: prof.value?.role === 'root', loading: false, error: '' }),
}))

import { AccessGate, AdminOnly, Layout, RootOnly } from './App'
import { ToastProvider } from './components/ui/Toast'

afterEach(() => { cleanup(); localStorage.clear(); prof.value = null })

// Menu mặc định gập hai nhóm Trợ giúp / Admin; test cần thấy mục con thì mở ra.
const openGroups = () => { for (const id of ['nav-help-toggle', 'nav-admin-toggle']) { const b = screen.queryByTestId(id); if (b) fireEvent.click(b) } }

const renderLayout = (expand = false) => { const r = render(
  <MemoryRouter><ToastProvider>
    <Routes><Route element={<Layout email="a@b.vn" />}><Route path="/" element={<p>Nội dung</p>} /></Route></Routes>
  </ToastProvider></MemoryRouter>,
); if (expand) openGroups(); return r }

describe('Quyền người dùng (D-013)', () => {
  it('user thường: sidebar không có "Quản lý người dùng", hiện họ tên + badge "Người dùng"', () => {
    prof.value = { id: 'u', full_name: 'Lê Thái Bão', role: 'user', is_active: true }
    renderLayout()
    expect(screen.queryByRole('link', { name: 'Quản lý người dùng' })).toBeNull()
    expect(screen.getByTestId('user-name').textContent).toBe('Lê Thái Bão')
    expect(screen.getByTestId('user-role').textContent).toBe('Người dùng')
  })

  it('admin: có "Quản lý người dùng" ở cuối danh sách, badge "Admin"', () => {
    prof.value = { id: 'a', full_name: 'Quản trị', role: 'admin', is_active: true }
    renderLayout(true)
    const links = Array.from(screen.getByRole('navigation', { name: 'Menu chính' }).querySelectorAll('a'))
    const last = links[links.length - 1]
    expect(last.textContent).toBe('Quản lý người dùng')
    expect(last.getAttribute('href')).toBe('/nguoi-dung')
    expect(screen.getByTestId('user-role').textContent).toBe('Admin')
  })

  it('root: có "Quản lý người dùng", badge "Root" màu nổi khác admin', () => {
    prof.value = { id: 'r', full_name: 'Bão', role: 'root', is_active: true }
    renderLayout(true)
    expect(screen.getByRole('link', { name: 'Quản lý người dùng' })).toBeTruthy()
    const badge = screen.getByTestId('user-role')
    expect(badge.textContent).toBe('Root')
    expect(badge.className).toContain('bg-amber-400')
  })

  it('admin: badge số tài khoản chờ duyệt ở mục Quản lý người dùng; user thường không gọi list', async () => {
    invoke.mockResolvedValue({ data: [{ is_pending: true }, { is_pending: true }, { is_pending: false }], error: null })
    prof.value = { id: 'a', full_name: 'Quản trị', role: 'admin', is_active: true }
    renderLayout(true)
    expect((await screen.findByTestId('pending-badge')).textContent).toBe('2')
    expect(invoke).toHaveBeenCalledWith('admin-users', { body: { action: 'list' } })
    expect((await screen.findByTestId('edit-pending-badge')).textContent).toBe('4') // mục "Yêu cầu sửa" (D-019)
    expect(screen.getByRole('link', { name: /Yêu cầu sửa/ }).getAttribute('href')).toBe('/yeu-cau-sua')
    cleanup()
    invoke.mockClear()
    prof.value = { id: 'u', full_name: 'A', role: 'user', is_active: true }
    renderLayout(true)
    expect(screen.queryByTestId('pending-badge')).toBeNull()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('"Lịch sử thao tác" chỉ hiện cho root; RootOnly chặn admin', () => {
    prof.value = { id: 'a', full_name: 'Quản trị', role: 'admin', is_active: true }
    renderLayout(true)
    expect(screen.queryByRole('link', { name: 'Lịch sử thao tác' })).toBeNull()
    cleanup()
    prof.value = { id: 'r', full_name: 'Bão', role: 'root', is_active: true }
    renderLayout(true)
    expect(screen.getByRole('link', { name: 'Lịch sử thao tác' }).getAttribute('href')).toBe('/lich-su-thao-tac')
    cleanup()
    const go = () => render(
      <MemoryRouter initialEntries={['/ls']}>
        <Routes>
          <Route path="/" element={<p>Trang chủ</p>} />
          <Route path="/ls" element={<RootOnly><p>Trang nhật ký</p></RootOnly>} />
        </Routes>
      </MemoryRouter>,
    )
    go()
    expect(screen.getByText('Trang nhật ký')).toBeTruthy()
    cleanup()
    prof.value = { id: 'a', full_name: 'A', role: 'admin', is_active: true }
    go()
    expect(screen.queryByText('Trang nhật ký')).toBeNull()
    expect(screen.getByText('Trang chủ')).toBeTruthy()
  })

  it('route /nguoi-dung chặn user thường (chuyển về /), admin vào được', () => {
    const go = () => render(
      <MemoryRouter initialEntries={['/nguoi-dung']}>
        <Routes>
          <Route path="/" element={<p>Trang chủ</p>} />
          <Route path="/nguoi-dung" element={<AdminOnly><p>Trang người dùng</p></AdminOnly>} />
        </Routes>
      </MemoryRouter>,
    )
    prof.value = { id: 'u', full_name: 'A', role: 'user', is_active: true }
    go()
    expect(screen.queryByText('Trang người dùng')).toBeNull()
    expect(screen.getByText('Trang chủ')).toBeTruthy()
    cleanup()
    prof.value = { id: 'a', full_name: 'A', role: 'admin', is_active: true }
    go()
    expect(screen.getByText('Trang người dùng')).toBeTruthy()
    cleanup()
    prof.value = { id: 'r', full_name: 'A', role: 'root', is_active: true }
    go()
    expect(screen.getByText('Trang người dùng')).toBeTruthy()
  })

  it('không có hồ sơ hoặc bị khóa → thông báo + nút Đăng xuất, không hiện menu', () => {
    render(<MemoryRouter><ToastProvider><AccessGate email="x@y.vn" /></ToastProvider></MemoryRouter>)
    expect(screen.getByTestId('access-denied')).toBeTruthy()
    expect(screen.getByTestId('access-signout').textContent).toBe('Đăng xuất')
    cleanup()
    prof.value = { id: 'u', full_name: 'A', role: 'user', is_active: false }
    render(<MemoryRouter><ToastProvider><AccessGate email="x@y.vn" /></ToastProvider></MemoryRouter>)
    expect(screen.getByTestId('access-denied').textContent).toContain('đã bị khóa')
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})

describe('Layout sidebar', () => {
  it('mặc định gập Trợ giúp và Admin (mũi tên, mục con ẩn); bấm để mở', () => {
    prof.value = { id: 'a', full_name: 'Quản trị', role: 'admin', is_active: true }
    renderLayout()
    for (const id of ['nav-help-toggle', 'nav-admin-toggle']) expect(screen.getByTestId(id).getAttribute('aria-expanded')).toBe('false')
    for (const name of ['Giới thiệu', 'Hướng dẫn sử dụng', 'Yêu cầu sửa', 'Quản lý người dùng']) expect(screen.queryByRole('link', { name: new RegExp(name) })).toBeNull()
    fireEvent.click(screen.getByTestId('nav-help-toggle'))
    expect(screen.getByRole('link', { name: 'Giới thiệu' }).getAttribute('href')).toBe('/gioi-thieu')
    expect(screen.queryByRole('link', { name: 'Quản lý người dùng' })).toBeNull()
  })

  it('6 mục chính, rồi nhóm Trợ giúp (Giới thiệu, Hướng dẫn sử dụng)', () => {
    renderLayout(true)
    const labels = screen.getByRole('navigation', { name: 'Menu chính' }).textContent
    expect(labels).toBe('Nhập phiếuBảng kiểmIn thống kêBáo cáoDanh mụcLuồng công việcTrợ giúpGiới thiệuHướng dẫn sử dụng')
  })

  it('khung đúng bằng màn hình từ md (không cuộn cả trang), vẫn cuộn bình thường trên điện thoại và khi in', () => {
    renderLayout()
    const main = screen.getByRole('main')
    const root = main.parentElement!
    expect(root.className).toMatch(/\bmd:h-dvh\b/)
    expect(root.className).toMatch(/\bmd:overflow-hidden\b/)
    expect(root.className).toMatch(/\bprint:h-auto\b/)
    expect(root.className).toMatch(/\bprint:min-h-0\b/) // min-h-screen + lề in tràn ra trang trống
    expect(main.className).toMatch(/\bmd:overflow-y-auto\b/)
    expect(root.className).not.toMatch(/(^|\s)(h-dvh|overflow-hidden)(\s|$)/) // không khóa cuộn ở mobile
  })

  it('đủ 8 liên kết, mỗi mục là liên kết có nhãn đọc được (kể cả mục đang chọn "Nhập phiếu")', () => {
    renderLayout(true)
    const nav = screen.getByRole('navigation', { name: 'Menu chính' })
    const links = Array.from(nav.querySelectorAll('a'))
    expect(links.map((a) => a.textContent)).toEqual(['Nhập phiếu', 'Bảng kiểm', 'In thống kê', 'Báo cáo', 'Danh mục', 'Luồng công việc', 'Giới thiệu', 'Hướng dẫn sử dụng'])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/', '/bang-kiem', '/in-thong-ke', '/bao-cao', '/danh-muc', '/luong-cong-viec', '/gioi-thieu', '/huong-dan'])
    for (const name of ['Nhập phiếu', 'Bảng kiểm', 'In thống kê', 'Báo cáo', 'Danh mục', 'Luồng công việc', 'Giới thiệu', 'Hướng dẫn sử dụng']) expect(within(nav).getByRole('link', { name })).toBeTruthy()
    // mục đang chọn: chữ trắng trên nền sidebar tối, không phụ thuộc nền riêng (lỗi cũ: chữ trắng + nền primary không vẽ → "mất" mục)
    const active = within(nav).getByRole('link', { name: 'Nhập phiếu' })
    expect(active.getAttribute('aria-current')).toBe('page')
    expect(active.className).toContain('text-white')
    expect(active.className).not.toMatch(/\bbg-primary\b/)
    expect(links.every((a) => !/\b(hidden|invisible)\b/.test(a.className))).toBe(true)
  })

  it('thu gọn ẩn nhãn (còn aria-label/title), mở rộng hiện lại và nhớ trạng thái', async () => {
    renderLayout()
    const side = () => screen.getByRole('navigation', { name: 'Menu chính' })
    expect(within(side()).getByText('Bảng kiểm')).toBeTruthy()
    await userEvent.click(screen.getByTestId('toggle-sidebar'))
    expect(within(side()).queryByText('Bảng kiểm')).toBeNull()
    expect(within(side()).getByLabelText('Bảng kiểm').getAttribute('title')).toBe('Bảng kiểm')
    expect(localStorage.getItem('sidebar-collapsed')).toBe('1')
    await userEvent.click(screen.getByTestId('toggle-sidebar'))
    expect(within(side()).getByText('Bảng kiểm')).toBeTruthy()
  })

  it('điện thoại: thanh tab 4 mục + "Thêm" mở ngăn kéo; thanh trên ghi tên trang', async () => {
    renderLayout()
    const tabs = screen.getByRole('navigation', { name: 'Thanh tab' })
    expect(Array.from(tabs.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual(['/', '/bang-kiem', '/in-thong-ke', '/bao-cao'])
    expect(screen.getByTestId('topbar-title').textContent).toBe('Nhập phiếu')
    expect(screen.queryByTestId('drawer-overlay')).toBeNull()
    await userEvent.click(screen.getByLabelText('Mở menu'))
    expect(screen.getByTestId('drawer-overlay')).toBeTruthy()
  })

})
