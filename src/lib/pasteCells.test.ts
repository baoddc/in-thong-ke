import { describe, expect, it } from 'vitest'
import { splitCells, splitColumn } from './pasteCells'

describe('splitColumn', () => {
  it('một cột Excel (xuống dòng, không tab) → từng dòng; giữ chỗ ô trống ở giữa, cắt dòng trống cuối', () => {
    expect(splitColumn('A\r\n\r\n B \r\n')).toEqual(['A', '', 'B'])
  })
  it('có tab (dán hàng ngang) hoặc chỉ một dòng → null', () => {
    expect(splitColumn('A\tB\nC\tD')).toBeNull()
    expect(splitColumn('A\r\n')).toBeNull()
  })
})

describe('splitCells', () => {
  it('chép từ bảng trên web (Chrome lẫn xuống dòng và tab) → đúng 4 ô theo thứ tự', () => {
    expect(splitCells('CÔNG TRÌNH\n3 - Xuất ra công trình\t4 - Hàng thành phẩm\tPCS')).toEqual(['CÔNG TRÌNH', '3 - Xuất ra công trình', '4 - Hàng thành phẩm', 'PCS'])
  })
  it('chép từ Excel / Google Sheet (tab, xuống dòng Windows) → từng ô, bỏ khoảng trắng thừa và ô trống', () => {
    expect(splitCells('QUATEST 3\t 5 - Xuất test mẫu \t\t8 - Phôi mẫu\r\n')).toEqual(['QUATEST 3', '5 - Xuất test mẫu', '8 - Phôi mẫu'])
  })
  it('một ô → null để dán bình thường', () => {
    expect(splitCells('PCS')).toBeNull()
    expect(splitCells('PCS\r\n')).toBeNull()
    expect(splitCells('')).toBeNull()
  })
})
