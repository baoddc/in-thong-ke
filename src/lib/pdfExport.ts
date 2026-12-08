// Tải bản in "Thống kê bàn giao phiếu xuất kho" thành PDF A4 (lề 8mm như khi in). Thư viện nạp khi bấm nút, không làm nặng trang.
const PAGE_W_MM = 194 // vùng in A4 đứng, lề 8mm
const PAGE_H_MM = 281

/** Ngắt trang: lấy ranh giới dòng/khối dài nhất còn nằm trong trang, không cắt đôi dòng; ranh giới nào vượt trang thì cắt cứng. */
export function pageBreaks(total: number, pageH: number, bounds: number[]): number[] {
  const ends: number[] = []
  let start = 0
  while (total - start > pageH + 0.5) {
    const fit = bounds.filter((b) => b > start + 1 && b <= start + pageH).pop()
    start = fit ?? start + pageH
    ends.push(start)
  }
  ends.push(total)
  return ends
}

export async function downloadSheetPdf(sheet: HTMLElement, fileName: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
  const bounds: number[] = []
  let cssHeight = 0
  const canvas = await html2canvas(sheet, {
    scale: 2, backgroundColor: '#ffffff', useCORS: true,
    onclone: (_doc, el) => {
      // Làm giống khi in: bỏ zoom xem trước, lề trong, nút/tay nắm kéo; ô gõ thêm thành chữ thường.
      for (let p: HTMLElement | null = el; p; p = p.parentElement) p.style.zoom = '1'
      el.style.padding = '0'; el.style.width = `${PAGE_W_MM}mm`; el.style.minWidth = '0'
      el.querySelectorAll<HTMLElement>('[class*="print:hidden"]').forEach((n) => { n.style.display = 'none' })
      el.querySelectorAll<HTMLTextAreaElement>('textarea').forEach((t) => {
        t.style.background = 'transparent'; t.style.border = '0'; t.placeholder = ''
      })
      // html2canvas vẽ chữ thấp hơn bản xem trước vài px → chừa đệm dưới ô để dòng cuối không bị viền đè.
      el.querySelectorAll<HTMLElement>('td, th').forEach((n) => { n.style.paddingBottom = '6px' })
      el.querySelectorAll<HTMLElement>('.break-inside-avoid > div').forEach((n) => { n.style.paddingBottom = '3px' })
      const top = el.getBoundingClientRect().top
      el.querySelectorAll('tr').forEach((r) => bounds.push(r.getBoundingClientRect().bottom - top))
      const sign = el.querySelector('.break-inside-avoid:last-child')
      if (sign) bounds.push(sign.getBoundingClientRect().top - top) // khối ký tên không bị cắt đôi
      cssHeight = el.getBoundingClientRect().height
    },
  })
  bounds.sort((a, b) => a - b)
  const k = canvas.height / (cssHeight || canvas.height) // px ảnh trên mỗi px CSS
  const mmPerPx = PAGE_W_MM / canvas.width
  const pageH = PAGE_H_MM / mmPerPx
  const ends = pageBreaks(canvas.height, pageH, bounds.map((b) => b * k))
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  let from = 0
  ends.forEach((to, i) => {
    const part = document.createElement('canvas')
    part.width = canvas.width; part.height = Math.max(1, Math.round(to - from))
    part.getContext('2d')!.drawImage(canvas, 0, from, canvas.width, part.height, 0, 0, canvas.width, part.height)
    if (i > 0) pdf.addPage()
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 8, 8, PAGE_W_MM, part.height * mmPerPx)
    from = to
  })
  pdf.save(fileName)
}
