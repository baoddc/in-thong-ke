import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { formatDate, parseVnNumber } from '../lib/format'
import { carrierList, countSlips, formatDateTime, formatFixed2, sumField } from '../lib/printSummary'
import type { PlanRow } from '../types/plan'
import type { InspectionRow } from '../types/inspection'

const HEADERS = ['', 'Ngày', 'Số phiếu xuất kho', 'Loại hình xuất', 'Mã CT', 'Tên công trình', 'Hạng mục', 'Đơn vị Nhận/ Gia Công', 'ĐVT', 'Số lượng', 'Khối lượng (kg)', 'Mặt hàng', 'Ghi chú']
const WIDTHS = [3, 8.5, 9.5, 9, 7, 13.5, 7, 8, 4, 6, 8, 9, 7] // % bề rộng cột, tổng 100
// Có ghi chú: nới cột Ghi chú (7 → 18%) bằng cách thu nhẹ các cột khác, để ghi chú dài không kéo dòng cao bất thường
const WIDTHS_NOTE = [3, 7.5, 8.5, 8, 7, 11, 5, 7, 4, 6, 7.5, 7.5, 18]
const cell = 'border border-gray-500 px-0.5 py-0.5 align-middle break-words'
const blue = 'text-blue-900'
// Ô cao theo nội dung: chữ dài tự xuống dòng, dòng bảng dãn theo (field-sizing chưa có ở mọi trình duyệt nên tự đặt chiều cao)
const grow = (el: HTMLTextAreaElement) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }
// Ô gõ thêm trước khi in (không lưu vào hệ thống): trên màn hình có nền vàng nhạt + viền gạch để biết là ô sửa được; khi in thành chữ thường.
const MIN_COL = 3 // % — cột không hẹp hơn mức này
const MIN_ROW = 16 // px
const nearBottom = (e: ReactPointerEvent<HTMLElement>) => Math.abs(e.currentTarget.getBoundingClientRect().bottom - e.clientY) <= 5
// Tay nắm kéo cột: chỉ có trên màn hình, không in. Kéo dòng: chuột ở sát mép dưới dòng, ở bất kỳ ô nào.
const colGrip = 'absolute right-0 top-0 z-10 h-full w-1.5 translate-x-1/2 cursor-col-resize touch-none hover:bg-blue-400/60 print:hidden'
const editable = 'block w-full resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug bg-amber-50 border border-dashed border-amber-400 rounded-sm px-0.5 text-center font-bold outline-none focus:bg-amber-100 placeholder:font-normal placeholder:text-amber-700/60 print:bg-transparent print:border-0 print:placeholder-transparent'

// Ngày lập = giờ hiện tại, chạy theo từng giây; bản in / PDF chụp đúng lúc bấm nên ra ngày giờ in. Tách riêng để chỉ ô này vẽ lại mỗi giây.
function Now() {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => { const t = setInterval(() => setNow(new Date().toISOString()), 1000); return () => clearInterval(t) }, [])
  return <b data-testid="print-created">{formatDateTime(now)}</b>
}

// Bản in "Thống kê bàn giao phiếu xuất kho" theo mẫu mau-phieu-in.pdf (A4 đứng, vùng in 194mm).
export default function PrintSheet({ plan, rows, creator = '' }: { plan: PlanRow; rows: InspectionRow[]; creator?: string }) {
  const shipper = (rows.find((r) => r.shipper_name?.trim())?.shipper_name || creator).toUpperCase() // NV xuất hàng của bảng kiểm; không có → người tạo dòng đầu tiên
  const driver = (plan.driver?.name ?? '').toUpperCase()
  const hasNote = rows.some((r) => r.note?.trim())
  const [totalNote, setTotalNote] = useState('')
  const [scaleKg, setScaleKg] = useState<string | null>(null) // null: tự tính; có chữ (kể cả đang xóa dở): theo tay, rời ô mà trống thì về tự tính
  // Khối lượng theo phiếu cân tự tính = tổng khối lượng phiếu + các số "…kg" trong ghi chú dòng tổng (vd "có 100kg là gỗ kê"). Ghi chú không có số kg → để trống.
  const noteKg = [...totalNote.matchAll(/(\d+(?:[.,]\d+)*)\s*kg/gi)].map((m) => parseVnNumber(m[1])).filter((n): n is number => n !== null && !Number.isNaN(n))
  const autoScaleKg = noteKg.length ? formatFixed2(sumField(rows, 'total_weight_kg') + noteKg.reduce((a, b) => a + b, 0)) : ''
  const baseW = hasNote ? WIDTHS_NOTE : WIDTHS
  const [widths, setWidths] = useState<number[]>(baseW)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const tableRef = useRef<HTMLTableElement>(null)
  // Kéo mép phải cột i: cột i rộng ra bao nhiêu thì cột kế bên hẹp đi bấy nhiêu → tổng luôn 100%, vừa khổ giấy.
  const dragCol = (i: number) => (e: ReactPointerEvent) => {
    e.preventDefault()
    const total = tableRef.current?.getBoundingClientRect().width || 1
    const x0 = e.clientX, start = widths
    const move = (ev: PointerEvent) => {
      const d = Math.max(MIN_COL - start[i], Math.min(start[i + 1] - MIN_COL, ((ev.clientX - x0) / total) * 100))
      setWidths(start.map((v, k) => (k === i ? v + d : k === i + 1 ? v - d : v)))
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  // Kéo mép dưới dòng: đặt chiều cao tối thiểu của dòng (bản xem trước có thể thu nhỏ bằng zoom nên quy về px thật).
  const dragRow = (key: string) => (e: ReactPointerEvent) => {
    e.preventDefault()
    const tr = (e.currentTarget as HTMLElement).closest('tr'), t = tableRef.current
    if (!tr || !t) return
    const scale = t.getBoundingClientRect().width / t.offsetWidth || 1
    const y0 = e.clientY, h0 = tr.offsetHeight
    const move = (ev: PointerEvent) => setHeights((h) => ({ ...h, [key]: Math.max(MIN_ROW, h0 + (ev.clientY - y0) / scale) }))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const rowEdge = (key: string) => ({
    onPointerMove: (e: ReactPointerEvent<HTMLTableRowElement>) => { e.currentTarget.style.cursor = nearBottom(e) ? 'row-resize' : '' },
    onPointerDown: (e: ReactPointerEvent<HTMLTableRowElement>) => { if (nearBottom(e)) dragRow(key)(e) },
  })
  const info = (label: string, value: string, id: string) => (
    <p>{label} <b data-testid={id}>{value}</b></p>
  )

  return (
    <div className="print-sheet bg-white text-black text-[8pt] leading-snug p-4 w-[194mm] min-w-[194mm] print:p-0 print:w-full print:min-w-0" data-testid="print-sheet">
      <img src="/header-daidung.png" alt="Công ty Cổ phần Cơ khí Xây dựng Thương mại Đại Dũng" className="block w-full h-auto" data-testid="print-header" />

      <p className="mt-2 text-[8pt] font-bold">Số phiếu: <span data-testid="print-tk">{plan.tk_number}</span></p>
      <h2 className={`my-2 text-center text-[14pt] font-bold ${blue}`}>THỐNG KÊ BÀN GIAO PHIẾU XUẤT KHO</h2>

      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 mb-2 text-[8pt]">
        <div>
          <p>Ngày lập: <Now /></p>
          {info('Số xe:', plan.vehicle?.name ?? '', 'print-vehicle')}
          {info('Số lệnh VC:', plan.transport_order_no ?? '', 'print-order')}
        </div>
        <div>
          {info('Tài xế, Phụ xe:', driver, 'print-driver')}
          {info('Nhà Xe:', carrierList(rows), 'print-carrier')}
          {info('Tổng số phiếu:', String(countSlips(rows)), 'print-slips')}
        </div>
      </div>

      <p className="mb-1 flex items-center gap-2 text-[8pt] text-gray-500 print:hidden" data-testid="print-resize-hint">
        Kéo mép cột (ở tiêu đề) hoặc mép dưới dòng (ở bất kỳ ô nào) để chỉnh cỡ — các cột luôn vừa khổ giấy.
        <button type="button" onClick={() => { setWidths(baseW); setHeights({}) }} className="rounded border border-gray-300 px-1.5 py-0.5 text-gray-700 hover:bg-gray-100" data-testid="print-resize-reset">Đặt lại cỡ</button>
      </p>
      <table ref={tableRef} className="w-full table-fixed border-collapse text-[7.5pt] leading-tight" data-testid="print-table">
        <colgroup>{widths.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
        <thead>
          <tr style={heights.head ? { height: heights.head } : undefined} {...rowEdge('head')}>{HEADERS.map((h, i) => (
            <th key={i} className={`${cell} relative bg-green-100 ${blue} text-[7pt] font-bold text-center`}>
              {h}
              {i < HEADERS.length - 1 && <span role="separator" aria-label={`Kéo đổi độ rộng cột ${h || 'STT'}`} className={colGrip} onPointerDown={(e) => { e.stopPropagation(); dragCol(i)(e) }} data-testid={`col-grip-${i}`} />}
            </th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="break-inside-avoid" style={heights[r.id] ? { height: heights[r.id] } : undefined} data-testid={`print-row-${r.id}`} {...rowEdge(String(r.id))}>
              <td className={`${cell} text-center`}>{i + 1}</td>
              <td className={`${cell} text-center whitespace-nowrap text-[7pt]`}>{formatDate(r.export_date)}</td>
              <td className={`${cell} text-center break-all text-[7pt]`}>{r.warehouse_slip_no}</td>
              <td className={`${cell} text-center`}>{r.export_type_name}</td>
              <td className={`${cell} text-center break-words`}>{r.construction_code}</td>
              <td className={`${cell} break-words`}>{r.construction_name}</td>
              <td className={`${cell} break-words`}>{r.work_item}</td>
              <td className={`${cell} text-center`}>{r.receiving_unit_name}</td>
              <td className={`${cell} text-center`}>{r.unit_name}</td>
              <td className={`${cell} text-center`}>{formatFixed2(r.quantity)}</td>
              <td className={`${cell} text-center`}>{formatFixed2(r.total_weight_kg)}</td>
              <td className={`${cell} text-center`}>{r.product_name}</td>
              <td className={`${cell} break-words text-[7pt] leading-snug`}>{r.note}</td>
            </tr>
          ))}
          <tr className="break-inside-avoid h-8">
            <td colSpan={8} className={`${cell} text-center text-[8pt] font-bold`}>TỔNG KHỐI LƯỢNG PHIẾU XUẤT:</td>
            <td className={cell} />
            <td className={`${cell} text-center font-bold whitespace-nowrap`} data-testid="print-total-qty">{formatFixed2(sumField(rows, 'quantity'))}</td>
            <td className={`${cell} text-center font-bold whitespace-nowrap`} data-testid="print-total-weight">{formatFixed2(sumField(rows, 'total_weight_kg'))}</td>
            <td colSpan={2} className={cell}>
              <textarea rows={1} aria-label="Ghi chú dòng tổng khối lượng" placeholder="Gõ để thêm" value={totalNote} onChange={(e) => { setTotalNote(e.target.value); grow(e.target) }} className={editable} data-testid="print-total-note" />
            </td>
          </tr>
          <tr className="break-inside-avoid h-8">
            <td colSpan={8} className={`${cell} text-center text-[8pt] font-bold`}>KHỐI LƯỢNG THEO PHIẾU CÂN:</td>
            <td className={cell} /><td className={cell} />
            <td className={cell}>
              <textarea rows={1} aria-label="Khối lượng theo phiếu cân (kg)" placeholder="kg" inputMode="decimal" value={scaleKg ?? autoScaleKg} onBlur={() => { if (scaleKg === '') setScaleKg(null) }} onChange={(e) => { setScaleKg(e.target.value); grow(e.target) }} className={editable} data-testid="print-scale-kg" />
            </td>
            <td colSpan={2} className={cell} />
          </tr>
        </tbody>
      </table>

      <div className="break-inside-avoid border border-gray-500 border-t-0 text-[8pt]">
        <div className="h-[28mm] px-1 pt-0.5 flex flex-col">
          <p>Nhân Viên xuất kho cam kết xác nhận xuất kho Vật tư, hàng hóa ĐẦY ĐỦ &amp; ĐÚNG với Phiếu xuất kho</p>
          <p className="mt-auto text-right pr-16 text-[9pt] font-bold" data-testid="print-shipper">{shipper}</p>
        </div>
        <div className="h-[28mm] px-1 pt-0.5 flex flex-col border-t border-gray-500">
          <p>Tài xế, Phụ xe cam kết xác nhận đã nhận Vật tư, hàng hóa ĐẦY ĐỦ &amp; ĐÚNG với Phiếu xuất kho</p>
          <p>Tài xế, Phụ xe xác nhận đã nhận bàn giao đầy đủ Phiếu xuất kho từ Nhân viên kho</p>
          <p className="mt-auto text-right pr-16 text-[9pt] font-bold">{driver}</p>
        </div>
        <div className="px-1 py-0.5 border-t border-gray-500">
          <p>Ghi chú:</p>
          <p>Tất cả hàng hóa mới 100%, bốc lên xe không cong vênh móp méo, không rách, ẩm ướt</p>
          <p>Yêu cầu bên nhận hàng kiểm tra số lượng phiếu xuất, số lượng hàng hóa và ký nhận vào phiếu xuất kho</p>
          <p>Mọi khiếu nại về hàng hóa phải phản hồi cho BPK DDC AH trong vòng 24h kể từ khi nhận hàng</p>
        </div>
      </div>
    </div>
  )
}
