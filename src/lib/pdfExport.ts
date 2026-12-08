// Tải bản in "Thống kê bàn giao phiếu xuất kho" thành PDF A4 (lề 8mm như khi in). jsPDF nạp khi bấm nút, không làm nặng trang.
// Chụp bản in bằng SVG <foreignObject>: chính trình duyệt vẽ chữ/bảng nên giống hệt màn hình (html2canvas tự vẽ lại chữ nên dính chữ, mất logo).
const PAGE_W_MM = 194 // vùng in A4 đứng, lề 8mm
const PAGE_H_MM = 281
const SCALE = 2 // px ảnh trên mỗi px CSS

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

const toDataUrl = (blob: Blob) => new Promise<string>((ok, no) => {
  const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = () => no(f.error); f.readAsDataURL(blob)
})

/** Ảnh SVG không được tải tài nguyên ngoài → đổi <img> sang data URL. */
async function inlineImages(root: HTMLElement) {
  await Promise.all([...root.querySelectorAll('img')].map(async (img) => {
    img.src = await toDataUrl(await (await fetch(img.src)).blob())
    await img.decode()
  }))
}

/** Bản sao ngoài màn hình, dựng như khi in: bỏ zoom xem trước, lề trong, nút/tay nắm kéo; ô gõ thêm thành chữ thường. */
function buildPrintClone(sheet: HTMLElement): { host: HTMLElement; el: HTMLElement } {
  const el = sheet.cloneNode(true) as HTMLElement
  const typed = [...sheet.querySelectorAll('textarea')].map((t) => t.value)
  el.style.padding = '0'; el.style.width = `${PAGE_W_MM}mm`; el.style.minWidth = '0'
  el.querySelectorAll('[class*="print:hidden"]').forEach((n) => n.remove())
  el.querySelectorAll('textarea').forEach((t, i) => {
    const d = document.createElement('div')
    d.textContent = typed[i]
    d.style.cssText = 'text-align:center;font-weight:700;white-space:pre-wrap;overflow-wrap:anywhere;min-height:1em'
    t.replaceWith(d)
  })
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;zoom:1'
  host.appendChild(el)
  document.body.appendChild(host)
  return { host, el }
}

/** Ghi kiểu đã tính của từng phần tử vào thuộc tính style (ảnh SVG không thấy CSS của trang). */
function inlineStyles(root: HTMLElement) {
  const nodes = [root, ...root.querySelectorAll<HTMLElement>('*')]
  const css = nodes.map((n) => { const cs = getComputedStyle(n); return [...cs].map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';') })
  nodes.forEach((n, i) => n.setAttribute('style', css[i]))
}

async function renderCanvas(el: HTMLElement, w: number, h: number): Promise<HTMLCanvasElement> {
  inlineStyles(el)
  const xhtml = new XMLSerializer().serializeToString(el)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xhtml}</foreignObject></svg>`
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * SCALE); canvas.height = Math.round(h * SCALE)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

export async function downloadSheetPdf(sheet: HTMLElement, fileName: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const { host, el } = buildPrintClone(sheet)
  let canvas: HTMLCanvasElement
  const bounds: number[] = []
  try {
    await inlineImages(el)
    const box = el.getBoundingClientRect()
    el.querySelectorAll('tr').forEach((r) => bounds.push(r.getBoundingClientRect().bottom - box.top))
    const sign = el.querySelector('.break-inside-avoid:last-child')
    if (sign) bounds.push(sign.getBoundingClientRect().top - box.top) // khối ký tên không bị cắt đôi
    canvas = await renderCanvas(el, Math.ceil(box.width), Math.ceil(box.height))
  } finally {
    host.remove()
  }
  bounds.sort((a, b) => a - b)
  const mmPerPx = PAGE_W_MM / canvas.width
  const pageH = PAGE_H_MM / mmPerPx
  const ends = pageBreaks(canvas.height, pageH, bounds.map((b) => b * SCALE))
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
