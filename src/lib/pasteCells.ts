/** Dán nhiều ô vào dòng nhập bảng kiểm: các cột liền nhau từ "Đơn vị nhận hàng" tới "ĐVT", theo thứ tự cột trên bảng. */
export const PASTE_FIELDS = [
  ['receiving_unit', 'receivingUnitId'],
  ['export_type', 'exportTypeId'],
  ['product', 'productId'],
  ['unit', 'unitId'],
] as const

/**
 * Chữ chép từ bảng → giá trị từng ô. Chrome ngăn ô bằng tab hoặc xuống dòng tùy ô (vd "CÔNG TRÌNH" xuống dòng "3 - Xuất ra công trình" tab "4 - …"),
 * Excel / Google Sheet ngăn bằng tab → tách theo cả hai, bỏ ô trống. Chỉ một ô → null (để dán như bình thường).
 */
export function splitCells(text: string): string[] | null {
  const parts = text.replace(/\r/g, '').split(/[\t\n]/).map((s) => s.trim()).filter(Boolean)
  return parts.length > 1 ? parts : null
}
