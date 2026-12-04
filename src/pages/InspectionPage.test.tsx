// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const lookups = [
  { id: 5, kind: 'delivery_unit', name: 'An Hạ', code: null },
  { id: 6, kind: 'delivery_unit', name: 'Khác', code: null },
]

// Dòng cũ: không có phiếu TK (plan_id null) nên các cột theo phiếu trống.
const oldRow = { id: 9, plan_id: null, tk_number: null, transport_order_no: null, export_date: '2026-09-30', product_name: 'Thép tấm', quantity: 1234.5, total_weight_kg: 5422 }

// Mọi chuỗi gọi trả về chính nó và có thể await; lookup_items và inspection_details_view có dữ liệu.
// countCalls: tham số mỗi lần gọi RPC count_inspection_details (D-021)
// rpcCalls: tham số mỗi lần gọi RPC list_inspection_details (dữ liệu trang, D-017)
const h = vi.hoisted(() => ({ rpcCalls: [] as Record<string, unknown>[], countCalls: [] as Record<string, unknown>[], count: 41800 as number | null, countError: null as { message: string } | null, rows: [] as unknown[], editRows: [] as unknown[], editRpc: [] as [string, unknown][], inserted: [] as Record<string, unknown>[], updated: [] as Record<string, unknown>[], updatedIds: [] as unknown[] }))
// Phiếu TK mà ô Số phiếu TK của dòng nhập tìm thấy / tra cứu (D-023)
const tkPlan = { id: 3, tk_number: 'TK0003', export_date: '2026-10-02', transport_order_no: 'L3', vehicle: { name: '51D-1' }, driver: { name: 'Tài xế A' }, fg_exporter: null, material_exporters: [] }
vi.mock('../lib/supabase', () => {
  const chain = (data: unknown) => {
    const c: Record<string, unknown> = { then: (r: (v: unknown) => unknown) => r({ data, error: null }) }
    for (const m of ['select', 'order', 'limit', 'range', 'in', 'or', 'gte', 'lte']) c[m] = () => c
    c.eq = (col: string, v: unknown) => { if (col === 'id') h.updatedIds.push(v); return c }
    c.update = (p: Record<string, unknown>) => { h.updated.push(p); return c }
    c.maybeSingle = () => Promise.resolve({ data: tkPlan, error: null }) // tra phiếu của dòng
    c.insert = (p: Record<string, unknown>) => { h.inserted.push(p); return Promise.resolve({ error: null }) }
    return c
  }
  return {
    supabase: {
      from: (t: string) => chain(t === 'lookup_items' ? lookups : t === 'edit_requests' ? h.editRows : t === 'inspection_details' ? [{ id: 9 }] : []),
      rpc: (fn: string, args: Record<string, unknown>) => {
        if (fn === 'request_detail_edit') { h.editRpc.push([fn, args]); return Promise.resolve({ data: 5, error: null }) }
        if (fn === 'count_inspection_details') { h.countCalls.push(args); return Promise.resolve(h.countError ? { data: null, error: h.countError } : { data: h.count, error: null }) }
        if (fn === 'list_inspection_details') { h.rpcCalls.push(args); return Promise.resolve({ data: h.rows.length ? h.rows : [oldRow], error: null }) }
        if (fn === 'search_plan_numbers') return Promise.resolve({ data: [{ id: 3, tk_number: 'TK0003', export_date: '2026-10-02' }], error: null })
        return Promise.resolve({ data: fn === 'get_lookup_items' ? [{ id: 77, kind: 'construction', name: 'Nhà máy Bình Dương', code: 'CT77' }] : [], error: null })
      },
    },
  }
})

const me = vi.hoisted(() => ({ id: 'u1', role: 'user', is_active: true }))
vi.mock('../lib/useProfile', () => ({ useProfile: () => ({ profile: me, isAdmin: false, loading: false, error: '' }) }))

import InspectionPage from './InspectionPage'
import { ToastProvider } from '../components/ui/Toast'
import { clearListCache } from '../lib/listCache'

const renderPage = (url = '/?from=&to=') => render(<MemoryRouter initialEntries={[url]}><ToastProvider><InspectionPage /></ToastProvider></MemoryRouter>)

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
})
const realMatchMedia = window.matchMedia
const narrow = () => { window.matchMedia = ((q: string) => ({ matches: true, media: q })) as unknown as typeof window.matchMedia } // < md: Thêm mở modal
beforeEach(() => { h.inserted.length = 0; h.updated.length = 0; h.updatedIds.length = 0; localStorage.clear(); clearListCache(); h.rpcCalls.length = 0; h.countCalls.length = 0; h.count = 41800; h.countError = null; h.rows = []; h.editRows = []; h.editRpc.length = 0 })
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

describe('InspectionPage', () => {
  it('dòng không có số TK vẫn hiện: Số TK là "—", số kiểu VN căn phải', async () => {
    renderPage()
    const row = await screen.findByTestId('row-9')
    expect(row.textContent).toContain('—')
    expect(row.textContent).toContain('30/09/2026')
    expect(row.textContent).toContain('1.234,5')
    expect(row.textContent).toContain('5.422')
    expect(screen.getByTestId('page-count').textContent).toBe('/836') // 41.800 / 50
    expect(screen.getByTestId('page-total').textContent).toBe('· tổng 41.800 dòng')
  })

  it('đếm và dữ liệu trang đều qua RPC; lỗi đếm vẫn hiện dòng, chỉ "Trang x"', async () => {
    h.countError = { message: 'boom' }
    renderPage()
    await screen.findByTestId('row-9')
    expect(h.rpcCalls[0]).toMatchObject({ p_sort: 'export_date', p_desc: true, p_limit: 50, p_offset: 0 })
    expect(h.countCalls[0]).toEqual({ p_q: null, p_from: null, p_to: null })
    expect(screen.queryByTestId('page-total')).toBeNull()
    expect(screen.queryByTestId('page-count')).toBeNull()
    expect((screen.getByTestId('page-input') as HTMLInputElement).value).toBe('1')
    expect((screen.getByTestId('page-next') as HTMLButtonElement).disabled).toBe(true) // trang chưa đầy (1/50 dòng)
  })

  it('T-073: không có ngày trên URL → mặc định hôm nay (giờ VN); Xóa bộ lọc → xem tất cả, không bị đặt lại; URL có ngày khác → giữ', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-31T18:00:00Z')) // 01/11/2026 01:00 giờ VN
    try {
      renderPage('/')
      await screen.findByTestId('row-9')
      expect(h.rpcCalls[0]).toMatchObject({ p_from: '2026-11-01', p_to: '2026-11-01' })
      expect(h.countCalls[0]).toMatchObject({ p_from: '2026-11-01', p_to: '2026-11-01' })
      expect((screen.getByTestId('filter-from') as HTMLInputElement).value).toBe('01/11/2026')
      await userEvent.click(screen.getByTestId('clear-filters'))
      await waitFor(() => expect(h.rpcCalls[h.rpcCalls.length - 1]).toMatchObject({ p_from: null, p_to: null }))
      expect(screen.queryByTestId('clear-filters')).toBeNull()
      cleanup(); h.rpcCalls.length = 0; clearListCache()
      renderPage('/?from=2026-10-05&to=2026-10-06')
      await screen.findByTestId('row-9')
      expect(h.rpcCalls[0]).toMatchObject({ p_from: '2026-10-05', p_to: '2026-10-06' })
    } finally { vi.useRealTimers() }
  })

  it('trang hiện tại đầy → nút Sau bật dù số đếm nói đã hết trang', async () => {
    h.count = 50 // chỉ 1 trang theo số đếm
    h.rows = Array.from({ length: 50 }, (_, i) => ({ ...oldRow, id: i + 1 }))
    renderPage()
    await screen.findByTestId('row-1')
    expect(screen.getByTestId('page-count').textContent).toBe('/1')
    expect((screen.getByTestId('page-next') as HTMLButtonElement).disabled).toBe(false)
  })

  it('T-075: chỉ còn tìm nhanh + khoảng ngày; không còn lọc loại hình xuất/mặt hàng/công trình/đơn vị nhận; tham số cũ trên URL bị bỏ qua', async () => {
    renderPage('/?q=49001&type=3&product=5&cons=77&recv=8&from=&to=')
    await screen.findByTestId('row-9')
    expect(h.rpcCalls[0]).toEqual({ p_q: '49001', p_from: null, p_to: null, p_sort: 'export_date', p_desc: true, p_limit: 50, p_offset: 0 })
    expect(h.countCalls[0]).toEqual({ p_q: '49001', p_from: null, p_to: null })
    for (const id of ['filter-type', 'filter-product', 'filter-construction', 'filter-receiving']) expect(screen.queryByTestId(id)).toBeNull()
    await userEvent.click(screen.getByTestId('toggle-filters')) // ẩn bộ lọc → hiện số bộ lọc đang bật
    expect(screen.getByTestId('toggle-filters').textContent).toContain('1') // chỉ q
    expect(screen.getByTestId('toggle-filters').textContent).not.toContain('2')
  })

  it('Thêm dòng trên màn nhỏ mở modal, Đơn vị giao hàng mặc định "An Hạ"', async () => {
    narrow()
    renderPage()
    await userEvent.click(await screen.findByTestId('add-inspection'))
    expect(screen.getByTestId('inspection-modal').hasAttribute('open')).toBe(true)
    await waitFor(() => expect((screen.getByTestId('delivery-unit') as HTMLInputElement).value).toBe('An Hạ'))
    expect((screen.getByTestId('receiving-unit') as HTMLInputElement).value).toBe('')
  })

  it('chưa chọn số phiếu TK thì chặn lưu', async () => {
    narrow()
    renderPage()
    await userEvent.click(await screen.findByTestId('add-inspection'))
    await userEvent.click(screen.getByTestId('inspection-save'))
    expect((await screen.findByTestId('inspection-error')).textContent).toContain('số phiếu thống kê')
  })

  describe('Dòng nhập trên bảng (D-023)', () => {
    const open = async () => {
      renderPage()
      await userEvent.click(await screen.findByTestId('add-inspection'))
    }
    const field = (id: string) => screen.getByTestId(id) as HTMLInputElement
    const pickTk = async () => {
      await userEvent.type(field('inline-tk'), 'TK')
      await userEvent.click(await screen.findByRole('option', { name: /TK0003/ }))
    }

    it('Thêm dòng chèn dòng nhập đầu bảng (không modal), focus ô Số phiếu TK; ô khác khóa kèm gợi ý "Chọn Số phiếu TK trước"', async () => {
      await open()
      expect(screen.queryByTestId('inspection-modal')).toBeNull()
      expect(screen.getByTestId('inspection-table').querySelector('tbody')!.firstElementChild).toBe(screen.getByTestId('inspection-inline-row'))
      expect(document.activeElement).toBe(field('inline-tk'))
      for (const id of ['inline-export-date', 'inline-product', 'inline-quantity', 'inline-weight', 'inline-slip-no', 'inline-note']) expect(field(id).disabled).toBe(true)
      expect(field('inline-quantity').placeholder).toBe('Chọn Số phiếu TK trước')
      expect(field('inline-quantity').closest('td')!.title).toBe('Chọn Số phiếu TK trước')
    })

    it('chọn số TK → mở khóa các ô, tự điền số lệnh VC, xe, tài xế, ngày xuất', async () => {
      await open()
      await pickTk()
      await waitFor(() => expect(field('inline-ro-order-no').value).toBe('L3'))
      expect(field('inline-ro-vehicle').value).toBe('51D-1')
      expect(field('inline-ro-driver').value).toBe('Tài xế A')
      expect(field('inline-product').disabled).toBe(false)
      expect(field('inline-quantity').disabled).toBe(false)
      expect(field('inline-export-date').value).toBe('02/10/2026')
    })

    it('Enter lưu bằng insert như modal; lưu xong dòng nhập đóng lại, không tự mở dòng mới', async () => {
      await open()
      await pickTk()
      await waitFor(() => expect(field('inline-quantity').disabled).toBe(false))
      await userEvent.type(field('inline-quantity'), '2{Enter}')
      expect((await screen.findByTestId('toast-success')).textContent).toContain('Đã lưu dòng')
      expect(h.inserted[0]).toMatchObject({ plan_id: 3, export_date: '2026-10-02', quantity: 2, delivery_unit_id: 5 })
      await waitFor(() => expect(screen.queryByTestId('inspection-inline-row')).toBeNull())
      expect(screen.queryByTestId('header-save')).toBeNull()
    })

    it('chưa chọn số TK mà Enter → báo lỗi dưới dòng, không insert', async () => {
      await open()
      await userEvent.keyboard('{Enter}')
      expect((await screen.findByTestId('inspection-inline-row-error')).textContent).toContain('Vui lòng chọn số phiếu thống kê.')
      expect(h.inserted).toHaveLength(0)
    })

    it('Esc hủy dòng nhập', async () => {
      await open()
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByTestId('inspection-inline-row')).toBeNull()
    })

    it('nút "Lưu dòng" trên header insert như Enter, lưu xong đóng dòng; "Hủy" đóng dòng; ẩn khi không có dòng nhập', async () => {
      renderPage()
      await screen.findByTestId('add-inspection')
      expect(screen.queryByTestId('header-save')).toBeNull()
      await userEvent.click(screen.getByTestId('add-inspection'))
      expect(screen.getByTestId('header-save').textContent).toBe('Lưu dòng')
      await pickTk()
      await waitFor(() => expect(field('inline-quantity').disabled).toBe(false))
      await userEvent.type(field('inline-quantity'), '2')
      await userEvent.click(screen.getByTestId('header-save'))
      expect((await screen.findByTestId('toast-success')).textContent).toContain('Đã lưu dòng')
      expect(h.inserted[0]).toMatchObject({ plan_id: 3, quantity: 2 })
      await waitFor(() => expect(screen.queryByTestId('inspection-inline-row')).toBeNull()) // lưu xong đóng, không tự mở dòng mới
      expect(screen.queryByTestId('header-save')).toBeNull()
      // mở lại, gõ dở rồi "Hủy": hỏi xác nhận trước khi bỏ
      await userEvent.click(screen.getByTestId('add-inspection'))
      await pickTk()
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      await userEvent.click(screen.getByTestId('header-cancel'))
      expect(screen.queryByTestId('inspection-inline-row')).toBeNull()
      expect(screen.queryByTestId('header-save')).toBeNull()
    })

    describe('thêm nhiều dòng cùng lúc', () => {
      const rows = () => screen.getAllByTestId('inspection-inline-row')
      const cell = (i: number, id: string) => within(rows()[i]).getByTestId(id) as HTMLInputElement
      const addBelow = async () => userEvent.click(screen.getAllByTestId('inspection-inline-row-add')[0])
      // dòng đầu: chọn số TK + nhập số lượng, rồi bấm "+" để thêm dòng bên dưới
      const firstRowThenAdd = async (qty: string) => {
        await open()
        await pickTk()
        await waitFor(() => expect(field('inline-quantity').disabled).toBe(false))
        await userEvent.type(field('inline-quantity'), qty)
        await addBelow()
      }

      it('"+" thêm dòng nhập mới bên dưới, điền sẵn số phiếu/ngày, trống mặt hàng/số lượng, nhảy tới ô Mặt hàng; header thành "Lưu tất cả (2)"', async () => {
        await firstRowThenAdd('2')
        expect(rows()).toHaveLength(2)
        expect(cell(1, 'inline-tk').value).toBe('TK0003')
        expect(cell(1, 'inline-quantity').value).toBe('') // số lượng của dòng trước không chép sang
        expect(cell(1, 'inline-quantity').disabled).toBe(false)
        expect(cell(0, 'inline-quantity').value).toBe('2') // dòng trước giữ nguyên
        await waitFor(() => expect(document.activeElement).toBe(cell(1, 'inline-product')))
        expect(screen.getByTestId('header-save').textContent).toBe('Lưu tất cả (2)')
        expect(screen.getByTestId('header-cancel').textContent).toBe('Hủy tất cả')
      })

      it('bấm "Thêm dòng" khi đang mở dòng nhập thì thêm tiếp một dòng (điền sẵn số phiếu của dòng cuối), không cần lưu dòng trước', async () => {
        await open()
        await pickTk()
        await waitFor(() => expect(field('inline-quantity').disabled).toBe(false))
        await userEvent.click(screen.getByTestId('add-inspection'))
        expect(rows()).toHaveLength(2)
        expect(cell(1, 'inline-tk').value).toBe('TK0003')
        expect(cell(1, 'inline-quantity').value).toBe('')
        expect(screen.getByTestId('header-save').textContent).toBe('Lưu tất cả (2)')
      })

      it('"Lưu tất cả" lưu lần lượt từ trên xuống; dòng đã lưu biến khỏi danh sách nhập, lưu hết thì không còn dòng nhập nào (không tự mở dòng mới)', async () => {
        await firstRowThenAdd('2')
        await userEvent.type(cell(1, 'inline-quantity'), '3')
        await userEvent.click(screen.getByTestId('header-save'))
        await waitFor(() => expect(h.inserted).toHaveLength(2))
        expect(h.inserted.map((p) => p.quantity)).toEqual([2, 3]) // đúng thứ tự trên màn hình
        expect(h.inserted.every((p) => p.plan_id === 3)).toBe(true)
        await waitFor(() => expect(screen.queryByTestId('inspection-inline-row')).toBeNull())
        expect(screen.queryByTestId('header-save')).toBeNull()
      })

      it('dòng đầu thiếu số phiếu: "Lưu tất cả" dừng ngay ở dòng đó, báo lỗi, không lưu dòng nào', async () => {
        await open()
        await addBelow() // hai dòng trống
        expect(rows()).toHaveLength(2)
        await userEvent.click(screen.getByTestId('header-save'))
        await waitFor(() => expect(screen.getAllByTestId('inspection-inline-row-error')).toHaveLength(1)) // chỉ dòng đầu báo lỗi: dừng, chưa xét dòng sau
        expect(screen.getByTestId('inspection-inline-row-error').textContent).toContain('Vui lòng chọn số phiếu thống kê.')
        expect(h.inserted).toHaveLength(0)
      })

      it('X đóng riêng từng dòng; "Hủy tất cả" đóng hết (hỏi trước nếu đang gõ dở)', async () => {
        await firstRowThenAdd('2')
        await userEvent.click(within(rows()[1]).getByTestId('inspection-inline-row-cancel')) // dòng 2 chưa gõ gì → đóng luôn
        expect(rows()).toHaveLength(1)
        expect(cell(0, 'inline-quantity').value).toBe('2') // dòng 1 còn nguyên
        await addBelow()
        const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
        await userEvent.click(screen.getByTestId('header-cancel'))
        expect(ask).toHaveBeenCalled() // dòng 1 đang gõ dở
        expect(screen.queryByTestId('inspection-inline-row')).toBeNull()
        expect(screen.queryByTestId('header-save')).toBeNull()
      })

      it('giữ lại dòng khi người dùng không đồng ý bỏ dữ liệu đang gõ', async () => {
        await firstRowThenAdd('2')
        vi.spyOn(window, 'confirm').mockReturnValue(false)
        await userEvent.click(screen.getByTestId('header-cancel'))
        expect(rows()).toHaveLength(2) // không mất gì
        expect(cell(0, 'inline-quantity').value).toBe('2')
      })
    })
  })

  it('mobile (375px) chưa có trạng thái lưu → thanh tìm/lọc mặc định mở (gọn một hàng); bấm ẩn thì đóng', async () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: true, media: q })) as unknown as typeof window.matchMedia
    try {
      renderPage()
      await screen.findByTestId('row-9')
      expect(screen.getByTestId('filters-panel').dataset.state).toBe('open')
      expect(screen.getByTestId('toggle-filters').getAttribute('aria-expanded')).toBe('true')
      await userEvent.click(screen.getByTestId('toggle-filters'))
      expect(screen.getByTestId('filters-panel').dataset.state).toBe('closed')
      expect(localStorage.getItem('tk:ui:inspection:filters')).toBe('0')
    } finally { window.matchMedia = mm }
  })

  it('máy tính: bộ lọc mặc định hiện; ẩn thì trạng thái được lưu', async () => {
    renderPage()
    await screen.findByTestId('row-9')
    expect(screen.getByTestId('filters-panel').dataset.state).toBe('open')
    await userEvent.click(screen.getByTestId('toggle-filters'))
    expect(localStorage.getItem('tk:ui:inspection:filters')).toBe('0')
  })

  describe('Sửa tại chỗ (D-030)', () => {
    const mine = () => { h.rows = [{ ...oldRow, plan_id: 3, tk_number: 'TK0003', warehouse_slip_no: 'PXK1', created_by: 'u1', created_at: new Date().toISOString() }] }

    it('Thao tác là cột đầu tiên, trước Ngày xuất', async () => {
      renderPage()
      await screen.findByTestId('row-9')
      const heads = [...screen.getByTestId('inspection-table').querySelectorAll('thead th')].map((th) => th.textContent ?? '')
      expect(heads[0]).toContain('Thao tác')
      expect(heads[1]).toContain('Ngày xuất')
    })

    it('bấm sửa → chính dòng thành ô nhập (không modal); Esc về dòng thường', async () => {
      mine()
      renderPage()
      await userEvent.click(await screen.findByTestId('edit-9'))
      expect(screen.queryByTestId('inspection-modal')).toBeNull()
      expect(screen.queryByTestId('row-9')).toBeNull()
      expect((screen.getByTestId('inline-slip-no') as HTMLInputElement).value).toBe('PXK1')
      expect((screen.getByTestId('inline-tk') as HTMLInputElement).value).toBe('TK0003')
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByTestId('inspection-edit-row')).toBeNull()
      expect(screen.getByTestId('row-9')).not.toBeNull()
    })

    it('Lưu → cập nhật đúng dòng, đóng dòng sửa', async () => {
      mine()
      renderPage()
      await userEvent.click(await screen.findByTestId('edit-9'))
      await userEvent.type(screen.getByTestId('inline-note'), 'ok')
      await userEvent.click(screen.getByTestId('inspection-edit-row-save'))
      expect((await screen.findByTestId('toast-success')).textContent).toContain('Đã cập nhật dòng')
      expect(h.updated[0]).toMatchObject({ note: 'ok' })
      expect(h.updatedIds).toContain(9)
      await waitFor(() => expect(screen.queryByTestId('inspection-edit-row')).toBeNull())
    })

    it('không có quyền sửa → modal chỉ xem', async () => {
      mine()
      Object.assign(h.rows[0] as object, { created_by: 'x' })
      renderPage()
      await userEvent.click(await screen.findByTestId('edit-9'))
      expect(screen.getByTestId('readonly-note')).not.toBeNull()
      expect(screen.queryByTestId('inspection-edit-row')).toBeNull()
    })
  })

  describe('Yêu cầu sửa dòng quá 24 giờ (D-020)', () => {
    const own = () => { h.rows = [{ ...oldRow, plan_id: 3, tk_number: 'TK0003', warehouse_slip_no: 'PXK1', created_by: 'u1', created_at: '2026-10-01T00:00:00Z' }] }
    const future = () => new Date(Date.now() + 3_600_000).toISOString()

    it('dòng của mình quá 24 giờ: nút "Yêu cầu sửa" → nhập lý do → gọi request_detail_edit; Xóa tắt', async () => {
      own()
      renderPage()
      expect((await screen.findByTestId('delete-9') as HTMLButtonElement).disabled).toBe(true)
      await userEvent.click(screen.getByTestId('request-edit-9'))
      await userEvent.click(screen.getByTestId('edit-request-modal-submit'))
      expect(screen.getByRole('alert').textContent).toContain('Vui lòng nhập lý do')
      await userEvent.type(screen.getByTestId('edit-request-modal-text'), 'Sai số lượng')
      await userEvent.click(screen.getByTestId('edit-request-modal-submit'))
      expect((await screen.findByTestId('toast-success')).textContent).toContain('Đã gửi yêu cầu sửa dòng bảng kiểm TK0003 / PXK PXK1')
      expect(h.editRpc).toEqual([['request_detail_edit', { p_detail_id: 9, p_reason: 'Sai số lượng' }]])
    })

    it('đang chờ duyệt: badge "Chờ duyệt", không cho gửi lại', async () => {
      own()
      h.editRows = [{ plan_id: null, detail_id: 9, status: 'pending', unlock_until: null }]
      renderPage()
      expect((await screen.findByTestId('edit-pending-9')).textContent).toBe('Chờ duyệt')
      expect(screen.queryByTestId('request-edit-9')).toBeNull()
    })

    it.each([
      ['theo dòng', { plan_id: null, detail_id: 9 }],
      ['theo phiếu của dòng', { plan_id: 3, detail_id: null }],
    ])('đã duyệt %s: hiện "Sửa đến", Sửa mở form có nút Lưu, Xóa vẫn tắt', async (_name, ids) => {
      own()
      h.editRows = [{ ...ids, status: 'approved', unlock_until: future() }]
      renderPage()
      expect((await screen.findByTestId('edit-unlocked-9')).textContent).toContain('Sửa đến')
      expect((screen.getByTestId('delete-9') as HTMLButtonElement).disabled).toBe(true)
      expect(screen.queryByTestId('request-edit-9')).toBeNull()
      await userEvent.click(screen.getByTestId('edit-9'))
      expect(screen.getByTestId('inspection-edit-row-save')).not.toBeNull()
    })

    it('dòng của người khác: không có nút "Yêu cầu sửa"', async () => {
      own()
      Object.assign(h.rows[0] as object, { created_by: 'x' })
      renderPage()
      await screen.findByTestId('row-9')
      expect(screen.queryByTestId('request-edit-9')).toBeNull()
    })
  })})
