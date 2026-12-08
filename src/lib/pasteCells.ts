/** Dán nhiều ô vào dòng nhập bảng kiểm: các cột liền nhau từ "Đơn vị nhận hàng" tới "ĐVT", theo thứ tự cột trên bảng. */
export const PASTE_FIELDS = [
  ['receiving_unit', 'receivingUnitId'],
  ['export_type', 'exportTypeId'],
  ['product', 'productId'],
  ['unit', 'unitId'],
] as const

/** Dán nhiều ô vào dòng nhập phiếu: Số lệnh VC → Phân loại VC → Số xe → Tài xế → NV xuất TP/BTP → NV xuất VT (ô cuối nhận mọi giá trị còn lại). */
export const PLAN_PASTE_FIELDS = [
  { kind: null, key: 'orderNo' },
  { kind: 'transport_type', key: 'transportTypeId' },
  { kind: 'vehicle', key: 'vehicleId' },
  { kind: 'driver', key: 'driverId' },
  { kind: 'fg_exporter', key: 'fgExporterId' },
  { kind: 'material_exporter', key: 'materialIds' },
] as const

/**
 * Chữ chép từ bảng → giá trị từng ô. Chrome ngăn ô bằng tab hoặc xuống dòng tùy ô (vd "CÔNG TRÌNH" xuống dòng "3 - Xuất ra công trình" tab "4 - …"),
 * Excel / Google Sheet ngăn bằng tab → tách theo cả hai, bỏ ô trống. Chỉ một ô → null (để dán như bình thường).
 */
export function splitCells(text: string): string[] | null {
  const parts = text.replace(/\r/g, '').split(/[\t\n]/).map((s) => s.trim()).filter(Boolean)
  return parts.length > 1 ? parts : null
}
