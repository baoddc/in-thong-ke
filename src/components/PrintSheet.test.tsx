// @vitest-environment jsdom
// T-025 (tester): bản in - tổng, "Tổng số phiếu", ô trống, chuỗi rất dài/ký tự đặc biệt.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import PrintSheet from './PrintSheet'
import type { PlanRow } from '../types/plan'
import type { InspectionRow } from '../types/inspection'

afterEach(cleanup)

const plan = {
  id: 1, tk_number: 'TK2026/10-001', created_at: '2026-10-29T09:00:00+00:00', export_date: '2026-10-29', transport_order_no: null,
  transport_type: null, vehicle: null, driver: null, fg_exporter: null, material_exporters: [],
} as unknown as PlanRow
const row = (o: Partial<InspectionRow>) => ({ id: 1, ...o }) as InspectionRow

describe('PrintSheet', () => {
  it('phiếu chưa có dòng: tổng 0,00, tổng số phiếu 0, không vỡ', () => {
    render(<PrintSheet plan={plan} rows={[]} />)
    expect(screen.getByTestId('print-total-qty').textContent).toBe('0,00')
    expect(screen.getByTestId('print-total-weight').textContent).toBe('0,00')
    expect(screen.getByTestId('print-slips').textContent).toBe('0')
    expect(screen.getByTestId('print-shipper').textContent).toBe('')
  })

  it('tổng khối lượng lớn đúng định dạng VN; số phiếu trùng chỉ đếm 1; ô trống không in "null"', () => {
    const rows = [
      row({ id: 1, quantity: 1, total_weight_kg: 246043357.56, warehouse_slip_no: '49001' }),
      row({ id: 2, quantity: 2.5, total_weight_kg: 0.44, warehouse_slip_no: '49001' }),
      row({ id: 3, quantity: 0, total_weight_kg: 0, warehouse_slip_no: '49002', note: null, construction_name: null }),
    ]
    render(<PrintSheet plan={plan} rows={rows} />)
    expect(screen.getByTestId('print-total-weight').textContent).toBe('246.043.358,00')
    expect(screen.getByTestId('print-total-qty').textContent).toBe('3,50')
    expect(screen.getByTestId('print-slips').textContent).toBe('2')
    expect(screen.getByTestId('print-table').textContent).not.toMatch(/null|undefined|NaN/)
  })

  it('chuỗi tiếng Việt rất dài + ký tự đặc biệt được render nguyên văn (không bị chèn HTML)', () => {
    const long = 'Công trình ' + 'Đường Nguyễn Văn Linh '.repeat(80)
    render(<PrintSheet plan={plan} rows={[row({ construction_name: long, note: '<b>x</b> & "y"' })]} />)
    const t = screen.getByTestId('print-table')
    expect(t.textContent).toContain(long.trim())
    expect(t.textContent).toContain('<b>x</b> & "y"')
    expect(t.querySelector('b')).toBeNull()
  })

  it('NV xuất hàng/tài xế in HOA có dấu', () => {
    render(<PrintSheet plan={{ ...plan, driver: { name: 'phạm minh luân' }, fg_exporter: { name: 'Lê Văn Chiêu' } } as PlanRow} rows={[row({ shipper_name: 'Lê Văn Chiêu' })]} />)
    expect(screen.getByTestId('print-driver').textContent).toBe('PHẠM MINH LUÂN')
    expect(screen.getByTestId('print-shipper').textContent).toBe('LÊ VĂN CHIÊU')
  })

  it('NV xuất lấy từ bảng kiểm (dòng đầu có tên), không lấy từ phiếu nhập hay người tạo', () => {
    const p = { ...plan, fg_exporter: { name: 'Lê Văn Chiêu' } } as PlanRow
    render(<PrintSheet plan={p} rows={[row({ id: 1, shipper_name: null }), row({ id: 2, shipper_name: 'Lê Duy Khánh' })]} creator="Nguyễn Thị Trang" />)
    expect(screen.getByTestId('print-shipper').textContent).toBe('LÊ DUY KHÁNH')
  })

  it('bảng kiểm không có NV xuất: in người tạo dòng bảng kiểm đầu tiên (kể cả phiếu nhập có NV xuất)', () => {
    const p = { ...plan, fg_exporter: { name: 'Lê Văn Chiêu' } } as PlanRow
    render(<PrintSheet plan={p} rows={[row({ shipper_name: null })]} creator="Nguyễn Thị Trang" />)
    expect(screen.getByTestId('print-shipper').textContent).toBe('NGUYỄN THỊ TRANG')
  })
  it('2 ô gõ tay trước khi in (ghi chú dòng tổng, khối lượng theo phiếu cân): trống mặc định, gõ được, không đụng tổng tính sẵn', async () => {
    render(<PrintSheet plan={plan} rows={[row({ total_weight_kg: 933.48 })]} />)
    const note = screen.getByTestId('print-total-note') as HTMLTextAreaElement
    const kg = screen.getByTestId('print-scale-kg') as HTMLTextAreaElement
    expect(note.value).toBe('')
    expect(kg.value).toBe('')
    await userEvent.type(kg, '935,2')
    await userEvent.type(note, 'Cân lại tại kho')
    expect(kg.value).toBe('935,2')
    expect(note.value).toBe('Cân lại tại kho')
    expect(screen.getByTestId('print-total-weight').textContent).toBe('933,48')
  })
  it('khối lượng theo phiếu cân tự = tổng khối lượng + số kg trong ghi chú dòng tổng; gõ tay thì theo tay', async () => {
    render(<PrintSheet plan={plan} rows={[row({ total_weight_kg: 363.24 })]} />)
    const note = screen.getByTestId('print-total-note') as HTMLTextAreaElement
    const kg = screen.getByTestId('print-scale-kg') as HTMLTextAreaElement
    await userEvent.type(note, 'có 100kg là gỗ kê')
    expect(kg.value).toBe('463,24')
    await userEvent.type(note, ', 20,5 kg pallet')
    expect(kg.value).toBe('483,74')
    await userEvent.clear(kg)
    await userEvent.type(kg, '470')
    expect(kg.value).toBe('470') // gõ tay thắng số tự tính
    await userEvent.clear(kg)
    await userEvent.tab() // rời ô khi trống → về tự tính
    expect(kg.value).toBe('483,74')
  })
  it('có ghi chú → cột Ghi chú rộng 18% (cân đối, ghi chú dài không kéo dòng quá cao); không có → giữ 7%; tổng bề rộng 100%', () => {
    const widths = () => Array.from(screen.getByTestId('print-table').querySelectorAll('col')).map((c) => parseFloat((c as HTMLElement).style.width))
    render(<PrintSheet plan={plan} rows={[row({ note: null })]} />)
    expect(widths()[12]).toBe(7)
    cleanup()
    render(<PrintSheet plan={plan} rows={[row({ note: 'Khối lượng cân hàng thực tế: 7507KG, lệch so với PKL là -250KG' }), row({ id: 2, note: null })]} />)
    expect(widths()[12]).toBe(18)
    expect(Math.round(widths().reduce((a, b) => a + b, 0))).toBe(100)
  })

  it('kéo mép cột: tổng độ rộng không đổi (vừa khổ giấy), cột không hẹp quá 3%; "Đặt lại cỡ" trả về mặc định', () => {
    const { container } = render(<PrintSheet plan={plan} rows={[row({ id: 1 })]} />)
    const widths = () => [...container.querySelectorAll('col')].map((c) => parseFloat((c as HTMLElement).style.width))
    const before = widths()
    fireEvent.pointerDown(screen.getByTestId('col-grip-1'), { clientX: 0 })
    fireEvent(window, new MouseEvent('pointermove', { clientX: 5 })) // jsdom: bề rộng bảng = 0 → kéo rất mạnh, bị chặn bởi mức tối thiểu
    fireEvent(window, new MouseEvent('pointerup'))
    const after = widths()
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
    expect(sum(after)).toBeCloseTo(sum(before))
    expect(after[1]).toBeGreaterThan(before[1])
    expect(after[2]).toBeCloseTo(3)
    fireEvent.click(screen.getByTestId('print-resize-reset'))
    expect(widths()).toEqual(before)
  })

  it('kéo sát mép dưới dòng (bất kỳ ô nào) đặt chiều cao dòng', () => {
    render(<PrintSheet plan={plan} rows={[row({ id: 7 })]} />)
    fireEvent.pointerDown(screen.getByTestId('print-row-7'), { clientY: 0 })
    fireEvent(window, new MouseEvent('pointermove', { clientY: 40 }))
    fireEvent(window, new MouseEvent('pointerup'))
    expect((screen.getByTestId('print-row-7') as HTMLElement).style.height).toBe('40px')
  })
})
