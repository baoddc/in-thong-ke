import { useEffect, type KeyboardEvent, type MutableRefObject, type ReactNode } from 'react'
import { splitColumn } from '../../lib/pasteCells'
import Button, { IconButton } from './Button'

/** Hành động của dòng nhập, trang gọi từ nút trên PageHeader (cùng validate/confirm như Enter/Esc). */
// save: true = đã lưu xong (chỉ dòng có `onSave` trả kết quả — Bảng kiểm; dòng khác luôn false). cancel: true = đã đóng (người dùng đồng ý bỏ / không có gì để bỏ)
// dirty: dòng đang gõ dở (trang hỏi MỘT lần khi "Hủy tất cả" thay vì hỏi từng dòng)
export type InlineControls = { save: () => Promise<boolean>; cancel: () => boolean; dirty: () => boolean }

type Props = {
  saveLabel: string // "Lưu phiếu" / "Lưu dòng"
  controlsRef?: MutableRefObject<InlineControls | null>
  onBusy?: (busy: boolean) => void
  columnKeys: string[] // đúng thứ tự cột của bảng; cột không có trong `cells` để trống
  cells: Record<string, ReactNode>
  error: string
  busy: boolean
  dirty: boolean
  onSave: () => void | Promise<boolean | void>
  onCancel: () => void
  extraActions?: ReactNode // nút thêm cạnh Lưu/Hủy trong ô Thao tác (vd "+ thêm dòng bên dưới")
  testId: string
  cellTitle?: (key: string) => string | undefined
  onFocusCell?: (key: string) => void // ô đang đứng (D-025: người khác thấy khung ô)
  onPasteColumn?: (key: string, values: string[]) => void // dán một cột nhiều dòng: trang trải xuống các dòng nhập bên dưới
}

/** ← → sang ô nhập kế bên khi con trỏ đã ở mép chữ (còn chữ để lướt thì giữ hành vi thường). */
function moveCell(e: KeyboardEvent<HTMLElement>) {
  const el = e.target
  if (!(el instanceof HTMLInputElement) || el.selectionStart === null) return // không phải ô chữ (vd ô ngày dạng chọn)
  const left = e.key === 'ArrowLeft'
  if (el.selectionStart !== el.selectionEnd || (left ? el.selectionStart !== 0 : el.selectionEnd !== el.value.length)) return
  const inputs = [...e.currentTarget.querySelectorAll<HTMLInputElement>('input:not([disabled]):not([readonly])')].filter((i) => i.tabIndex >= 0)
  const next = inputs[inputs.indexOf(el) + (left ? -1 : 1)]
  if (!next) return
  e.preventDefault()
  next.focus()
  next.select()
}

/** Dòng nhập đầu bảng kiểu Google Sheets: Tab đổi ô, Enter lưu, Esc hủy (khi danh sách gợi ý đang mở thì Enter/Esc thuộc về ô đó). */
export default function InlineEntryRow({ columnKeys, cells, error, busy, dirty, onSave, onCancel, testId, cellTitle, onFocusCell, onPasteColumn, saveLabel, controlsRef, onBusy, extraActions }: Props) {
  function cancel() {
    if (busy) return false
    if (dirty && !window.confirm('Bỏ các thay đổi chưa lưu?')) return false
    onCancel()
    return true
  }
  useEffect(() => {
    if (controlsRef) controlsRef.current = { save: async () => (busy ? false : (await onSave()) === true), cancel, dirty: () => dirty }
  })
  useEffect(() => {
    onBusy?.(busy)
    return () => onBusy?.(false)
  }, [busy, onBusy])
  useEffect(() => () => { if (controlsRef) controlsRef.current = null }, [controlsRef])

  return (
    <>
      <tr data-testid={testId} className="bg-amber-50"
        onPaste={(e) => {
          const values = onPasteColumn && splitColumn(e.clipboardData.getData('text/plain'))
          const col = (e.target as HTMLElement).closest('td')?.dataset.col
          if (!values || !col || col === 'actions') return
          e.preventDefault()
          onPasteColumn(col, values)
        }}
        onKeyDown={(e) => {
          if (e.defaultPrevented) return // ô gợi ý đang mở đã xử lý phím này
          if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); if (!busy) onSave() }
          else if (e.key === 'Escape') { e.preventDefault(); cancel() }
          else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey && !e.ctrlKey && !e.altKey) moveCell(e)
        }}>
        {columnKeys.map((k, i) => (
          <td key={k} data-col={k} title={cellTitle?.(k)} onFocus={() => onFocusCell?.(k)} className={`px-2 py-1.5 align-top ${i === 0 ? 'sticky left-0 z-[5] bg-amber-50 shadow-[1px_0_0_0_rgb(231_229_228)]' : ''} ${k === 'actions' ? 'whitespace-nowrap' : 'min-w-[9rem]'}`}>
            {k === 'actions' ? (
              <span className="inline-flex items-center gap-0.5">
                <Button variant="primary" size="sm" disabled={busy} onClick={onSave} data-testid={`${testId}-save`}>{saveLabel}</Button>
                <IconButton icon="close" label="Hủy dòng" disabled={busy} onClick={cancel} data-testid={`${testId}-cancel`} />
                {extraActions}
              </span>
            ) : cells[k]}
          </td>
        ))}
      </tr>
      {error && (
        <tr className="bg-amber-50">
          <td colSpan={columnKeys.length} className="px-2 pb-2">
            <p role="alert" className="rounded-card border border-danger-line bg-danger-soft p-2 text-danger" data-testid={`${testId}-error`}>{error}</p>
          </td>
        </tr>
      )}
    </>
  )
}
