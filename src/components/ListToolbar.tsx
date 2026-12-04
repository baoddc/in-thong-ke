import { useState, type ReactNode, type RefObject } from 'react'
import Button from './ui/Button'
import DateInput from './ui/DateInput'
import Icon from './ui/Icon'
import { todayISO } from '../lib/format'
import { Field, Input } from './ui/Input'

type Props = {
  searchRef: RefObject<HTMLInputElement>
  text: string
  onText: (v: string) => void
  placeholder: string
  searchTitle?: string // mô tả đầy đủ các cột được tìm (tooltip + aria-label)
  from: string // ISO yyyy-mm-dd
  to: string
  onFrom: (v: string) => void
  onTo: (v: string) => void
  onRange: (from: string, to: string) => void // nút "Hôm nay": đặt cả hai ngày một lần
  active: boolean // có bộ lọc nào đang bật
  onClear: () => void
  children?: ReactNode // bộ lọc thêm (select…)
}

// Thanh lọc phía server: ô tìm nhanh (phím /), khoảng ngày xuất (dd/mm/yyyy), bộ lọc thêm. Nhãn nổi trên viền ô để thanh lọc thấp.
export default function ListToolbar({ searchRef, text, onText, placeholder, searchTitle, from, to, onFrom, onTo, onRange, active, onClear, children }: Props) {
  const today = todayISO()
  const [more, setMore] = useState(false) // điện thoại: phần lọc ngày thu gọn sau nút "Bộ lọc"
    return (
    // pt-3: chừa chỗ cho nhãn nổi nằm trên viền ô
    <div className="grid grid-cols-2 items-start gap-x-2 gap-y-3 rounded-card border border-stone-200 bg-white p-2 pt-3 shadow-sm max-sm:[&_input]:!text-base sm:flex sm:flex-wrap" data-testid="list-toolbar">
      <div className="col-span-2 flex items-start gap-2 sm:contents">
      <Field compact label="Tìm nhanh" className="min-w-0 flex-1 sm:w-60 sm:flex-none">
        <span className="relative block">
          <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <Input inputSize="sm" ref={searchRef} type="search" value={text} onChange={(e) => onText(e.target.value)} placeholder={placeholder}
            title={searchTitle ? `${searchTitle}. Phím tắt: /` : 'Phím tắt: /'} aria-label={searchTitle ? `Tìm nhanh: ${searchTitle}` : undefined} autoComplete="off" className="pl-8" data-testid="search" />
        </span>
      </Field>
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-controls="list-toolbar-more" data-testid="toggle-more-filters"
          className="relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:hidden">
          <Icon name="calendar" size={16} />Bộ lọc
          {active && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-white" aria-label="Đang lọc" />}
          <Icon name="down" size={14} className={`transition-transform duration-200 ${more ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id="list-toolbar-more" className={`col-span-2 grid grid-cols-2 items-start gap-x-2 gap-y-3 sm:contents ${more ? '' : 'max-sm:hidden'}`}>
      <div className="col-span-2 flex items-start gap-1.5" role="group" aria-label="Khoảng ngày xuất">
        <Field compact label="Từ ngày" className="min-w-0 flex-1 sm:w-36 sm:flex-none">
          <DateInput inputSize="sm" value={from} max={to || undefined} onChange={onFrom} data-testid="filter-from" />
        </Field>
        <span aria-hidden="true" className="pt-1.5 text-gray-500">–</span>
        <Field compact label="Đến ngày" className="min-w-0 flex-1 sm:w-36 sm:flex-none">
          <DateInput inputSize="sm" value={to} min={from || undefined} onChange={onTo} data-testid="filter-to" />
        </Field>
      </div>
      {children}
      <Button size="sm" onClick={() => onRange(today, today)} aria-pressed={from === today && to === today} className={`sm:min-h-9 ${from === today && to === today ? 'border-primary bg-primary-soft text-primary' : ''}`} data-testid="filter-today">Hôm nay</Button>
      {active && <Button size="sm" onClick={onClear} className="sm:min-h-9" data-testid="clear-filters">Xóa bộ lọc</Button>}
      </div>
    </div>
  )
}
