import { describe, expect, it } from 'vitest'
import { pageBreaks } from './pdfExport'

describe('pageBreaks', () => {
  it('vừa một trang → một đoạn', () => expect(pageBreaks(500, 1000, [100, 400])).toEqual([500]))
  it('ngắt ở ranh giới dòng gần cuối trang nhất, không cắt đôi dòng', () => {
    expect(pageBreaks(2300, 1000, [300, 950, 1200, 1900])).toEqual([950, 1900, 2300])
  })
  it('không có ranh giới trong trang (dòng quá cao) → cắt cứng ở hết trang', () => {
    expect(pageBreaks(2500, 1000, [])).toEqual([1000, 2000, 2500])
  })
})
