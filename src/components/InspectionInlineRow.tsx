import { useEffect, useRef, useState, type ClipboardEvent, type MutableRefObject } from 'react'
import { formatDate } from '../lib/format'
import { lookupName, useShareDraft } from '../lib/presence'
import type { LookupItem } from '../lib/useLookups'
import { isBigKind, recall, searchFn } from '../lib/lookupSearch'
import { findIdByName } from '../lib/lookupMatch'
import { PASTE_FIELDS, splitCells, splitColumn } from '../lib/pasteCells'
import { useInspectionForm, type InspectionForm, type InspectionIdKey } from '../lib/useInspectionForm'
import LookupCombobox from './LookupCombobox'
import DateInput from './ui/DateInput'
import { IconButton } from './ui/Button'
import InlineEntryRow, { type InlineControls } from './ui/InlineEntryRow'
import { inputClass, inputSmClass } from './ui/Input'

import type { InspectionRow } from '../types/inspection'

const TK_FIRST = 'Chọn Số phiếu TK trước'

type Props = {
  columnKeys: string[]
  lookups: { byKind: (k: string) => LookupItem[]; loading: boolean; error: string; reload: () => Promise<void> }
  onSaved: (message: string) => void
  onCancel: () => void
  controlsRef?: MutableRefObject<InlineControls | null>
  onBusy?: (busy: boolean) => void
  row?: InspectionRow // có: sửa tại chỗ dòng này (D-030) thay vì thêm mới
  seed?: InspectionForm // dòng thêm mới điền sẵn từ dòng trước
  onAddRow?: (seed: InspectionForm) => void // có: hiện nút "+" thêm một dòng nhập mới bên dưới, điền sẵn phiếu/ngày/công trình… của dòng này
  nextSeedRef?: MutableRefObject<(() => InspectionForm) | null> // trang lấy "dòng kế tiếp" của dòng này (nút Thêm dòng trên đầu trang)
  onPasteColumn?: (col: string, values: string[]) => void // dán một cột nhiều dòng: trang trải xuống các dòng nhập
  fillRef?: MutableRefObject<FillCell | null> // trang gọi để điền một ô của dòng này (từ dán cột)
  fillQueue?: [string, string][] // ô cần điền ngay khi dòng vừa được tạo xong
}

export type FillCell = (col: string, value: string) => Promise<void>

// Cột có thể điền từ dán cột: ô chọn danh mục (loại, khóa form) hoặc ô chữ.
const FILL_SELECT: Record<string, readonly [string, InspectionIdKey]> = {
  from: ['delivery_unit', 'deliveryUnitId'], to: ['receiving_unit', 'receivingUnitId'], etype: ['export_type', 'exportTypeId'],
  product: ['product', 'productId'], unit: ['unit', 'unitId'], carrier: ['carrier', 'carrierId'],
}
const FILL_TEXT = { slip: 'slipNo', item: 'workItem', qty: 'quantity', weight: 'weight', note: 'note' } as const

// Dòng nhập bảng kiểm mới ngay trên bảng (D-023) hoặc dòng đang sửa tại chỗ (D-030). Thêm mới: Số phiếu TK nhập trước; chưa có thì mọi ô khác bị khóa.
export default function InspectionInlineRow({ columnKeys, lookups, onSaved, onCancel, controlsRef, onBusy, row, seed, onAddRow, nextSeedRef, onPasteColumn, fillRef, fillQueue }: Props) {
  const { byKind, loading: lookupLoading, error: lookupError, reload } = lookups
  const dateRef = useRef<HTMLInputElement>(null)
  const tkCell = useRef<HTMLDivElement>(null)
  const productCell = useRef<HTMLDivElement>(null)
  const f = useInspectionForm({ row: row ?? null, lookups, validity: dateRef, onSaved: (msg) => onSaved(msg), seed })
  const { form, set, tick, consTick, known, plan } = f
  const editing = !!row
  const locked = form.planId === null && !(editing && row.plan_id === null) // dòng cũ không có TK vẫn sửa được
  const hint = locked ? TK_FIRST : ''

  useEffect(() => { (editing || seed ? productCell : tkCell).current?.querySelector('input')?.focus() }, [editing, seed]) // dòng có sẵn phiếu: nhảy tới Mặt hàng
  useEffect(() => { if (tick) productCell.current?.querySelector('input')?.focus() }, [tick])
  useEffect(() => {
    if (nextSeedRef) nextSeedRef.current = f.nextForm
    return () => { if (nextSeedRef) nextSeedRef.current = null }
  })

  // D-025: cho người khác thấy dòng đang nhập và ô đang đứng. Sửa dòng có sẵn không chia sẻ nháp (đã có nhãn "đang sửa").
  const [focus, setFocus] = useState<string | undefined>()
  const nm = (kind: string, id: number | null) => lookupName(byKind(kind), kind, id)
  useShareDraft(editing ? null : {
    table: 'details', focus,
    values: {
      date: formatDate(form.exportDate), tk: plan?.tk_number ?? lookupName([], 'plan', form.planId), order: plan?.transport_order_no ?? '', slip: form.slipNo,
      ccode: recall('construction', form.constructionId ?? 0)?.code ?? '', cname: nm('construction', form.constructionId), item: form.workItem,
      from: nm('delivery_unit', f.selectProps('deliveryUnitId', 'delivery-unit').selectedIds[0] ?? null), to: nm('receiving_unit', form.receivingUnitId),
      etype: nm('export_type', form.exportTypeId), product: nm('product', form.productId), unit: nm('unit', form.unitId), qty: form.quantity, weight: form.weight,
      shipper: lookupName(f.shippers, 'fg_exporter', f.shipperProps.selectedIds[0] ?? null), vehicle: plan?.vehicle?.name ?? '', driver: plan?.driver?.name ?? '',
      carrier: nm('carrier', f.selectProps('carrierId', 'carrier').selectedIds[0] ?? null), note: form.note,
    },
  })

  // Dán nhiều ô chép từ các dòng trong bảng (Đơn vị nhận hàng → ĐVT): điền lần lượt từ ô đang dán sang phải, tìm theo đúng tên trong danh mục.
  const [pasteTick, setPasteTick] = useState(0) // ô chọn khởi tạo lại để hiện tên vừa dán
  const [pasteMsg, setPasteMsg] = useState('')
  const idByName = async (kind: string, name: string) => isBigKind(kind)
    ? findIdByName((await searchFn(kind)(name)).data ?? [], name)
    : findIdByName(byKind(kind), name)
  const onPasteCells = async (e: ClipboardEvent, start: number) => {
    const text = e.clipboardData.getData('text/plain')
    if (onPasteColumn && splitColumn(text)) return // nhiều dòng, không tab: dán cột xuống các dòng (InlineEntryRow xử lý)
    const parts = splitCells(text)
    if (!parts || locked) return // một ô: dán bình thường vào ô gõ
    e.preventDefault()
    const missing: string[] = []
    await Promise.all(parts.slice(0, PASTE_FIELDS.length - start).map(async (value, i) => {
      if (!value) return
      const [kind, key] = PASTE_FIELDS[start + i]
      const id = await idByName(kind, value)
      if (id === null) missing.push(value)
      else set(key, id)
    }))
    setPasteTick((t) => t + 1)
    setPasteMsg(missing.length ? `Không thấy trong danh mục nên chưa điền: ${missing.join(', ')}` : '')
  }
  // Dán cột: điền ô `col` của dòng này (bỏ qua khóa "chọn TK trước", vì cột TK có thể đang được dán cùng lúc).
  const fill: FillCell = async (col, value) => {
    const miss = () => setPasteMsg((m) => (m ? `${m}, ${value}` : `Không thấy trong danh mục nên chưa điền: ${value}`))
    if (col === 'tk') {
      const id = findIdByName((await searchFn('plan')(value)).data ?? [], value)
      if (id === null) return miss()
      f.tkProps.onChange([id])
    } else if (col === 'ccode' || col === 'cname') {
      const data = (await searchFn('construction')(value)).data ?? []
      const t = value.toLowerCase()
      const id = col === 'cname' ? findIdByName(data, value) : (data.find((c) => c.code?.trim().toLowerCase() === t)?.id ?? null)
      if (id === null) return miss()
      f.constructionProps(col === 'cname' ? 'name' : 'code').onChange([id])
    } else if (col in FILL_SELECT) {
      const [kind, key] = FILL_SELECT[col]
      const id = await idByName(kind, value)
      if (id === null) return miss()
      set(key, id)
    } else if (col in FILL_TEXT) set(FILL_TEXT[col as keyof typeof FILL_TEXT], value)
    setPasteTick((t) => t + 1)
  }
  useEffect(() => {
    if (fillRef) fillRef.current = fill
    return () => { if (fillRef) fillRef.current = null }
  })
  useEffect(() => { fillQueue?.splice(0).forEach(([c, v]) => void fill(c, v)) }, []) // eslint-disable-line react-hooks/exhaustive-deps -- chỉ khi dòng vừa tạo
  const pasteCell = (start: number, el: JSX.Element) => <div onPaste={(e) => void onPasteCells(e, start)}>{el}</div>

  const text = `${inputClass} ${inputSmClass}`
  const select = (label: string, kind: string, key: InspectionIdKey, id: string) => (
    <LookupCombobox key={`${id}-${lookupLoading}-${tick}-${pasteTick}${id === 'carrier' ? `-${plan?.id ?? ''}` : ''}`} hideLabel disabled={locked} placeholder={hint || undefined} label={label} kind={kind} items={byKind(kind)} server={isBigKind(kind)} known={known[kind]}
      {...f.selectProps(key, id)} reload={reload} testId={`inline-${id}`} />
  )
  const construction = (field: 'code' | 'name') => (
    <LookupCombobox key={`construction-${field}-${lookupLoading}-${consTick[field]}-${pasteTick}`} hideLabel disabled={locked} placeholder={hint || undefined} label={field === 'code' ? 'Mã công trình' : 'Tên công trình'}
      kind="construction" field={field} server known={known.construction} {...f.constructionProps(field)} reload={reload} testId={`inline-construction-${field}`} />
  )
  const plain = (label: string, value: string, onChange: (v: string) => void, id: string, numeric = false) => (
    <input aria-label={label} inputMode={numeric ? 'decimal' : undefined} disabled={locked} placeholder={hint || (numeric ? 'vd 12.500,94' : undefined)}
      className={text} value={value} onChange={(e) => onChange(e.target.value)} data-testid={`inline-${id}`} />
  )
  const readonly = (label: string, value: string, id: string) => (
    <input aria-label={`${label} (lấy theo số phiếu TK)`} readOnly tabIndex={-1} className={`${text} bg-stone-100`} value={value} data-testid={`inline-${id}`} />
  )

  const cells = {
    date: (
      <label>
        <span className="sr-only">Ngày xuất</span>
        <DateInput ref={dateRef} inputSize="sm" disabled={locked} value={form.exportDate} onChange={(v) => set('exportDate', v)} data-testid="inline-export-date" />
      </label>
    ),
    tk: (
      <div ref={tkCell}>
        <LookupCombobox key={`tk-${pasteTick}`} hideLabel label="Số phiếu thống kê (bắt buộc)" placeholder="Chọn số phiếu TK" kind="plan" allowAdd={false} server known={known.plan} {...f.tkProps} testId="inline-tk" />
      </div>
    ),
    order: readonly('Số lệnh VC', plan?.transport_order_no ?? '', 'ro-order-no'),
    slip: plain('Số phiếu xuất kho', form.slipNo, (v) => set('slipNo', v), 'slip-no'),
    ccode: construction('code'),
    cname: construction('name'),
    item: plain('Hạng mục', form.workItem, (v) => set('workItem', v), 'work-item'),
    from: select('Đơn vị giao hàng', 'delivery_unit', 'deliveryUnitId', 'delivery-unit'),
    to: pasteCell(0, select('Đơn vị nhận hàng', 'receiving_unit', 'receivingUnitId', 'receiving-unit')),
    etype: pasteCell(1, select('Loại hình xuất', 'export_type', 'exportTypeId', 'export-type')),
    product: <div ref={productCell} onPaste={(e) => void onPasteCells(e, 2)}>{select('Mặt hàng', 'product', 'productId', 'product')}</div>,
    unit: pasteCell(3, select('ĐVT', 'unit', 'unitId', 'unit')),
    qty: plain('Số lượng xuất (PCS)', form.quantity, (v) => set('quantity', v), 'quantity', true),
    weight: plain('Tổng khối lượng (kg)', form.weight, (v) => set('weight', v), 'weight', true),
    shipper: (
      <LookupCombobox key={`shipper-${lookupLoading}-${tick}-${f.planShipper}`} hideLabel disabled={locked} placeholder={hint || undefined} label="NV xuất hàng" kind="fg_exporter" allowAdd={false}
        items={f.shippers} {...f.shipperProps} testId="inline-shipper" />
    ),
    vehicle: readonly('Số xe', plan?.vehicle?.name ?? '', 'ro-vehicle'),
    driver: readonly('Tên tài xế/ phụ xe', plan?.driver?.name ?? '', 'ro-driver'),
    carrier: select('Nhà xe', 'carrier', 'carrierId', 'carrier'),
    note: plain('Ghi chú', form.note, (v) => set('note', v), 'note'),
  }

  return (
    <InlineEntryRow testId={editing ? 'inspection-edit-row' : 'inspection-inline-row'} columnKeys={columnKeys} cells={cells} busy={f.busy} dirty={f.dirty} saveLabel="Lưu dòng" controlsRef={controlsRef} onBusy={onBusy} onFocusCell={setFocus} onPasteColumn={onPasteColumn}
      cellTitle={(k) => (locked && k !== 'tk' && k !== 'actions' ? TK_FIRST : undefined)}
      extraActions={onAddRow && !editing && (
        <IconButton icon="plus" label="Thêm dòng bên dưới (giữ số phiếu, ngày, công trình… của dòng này)" disabled={f.busy} onClick={() => onAddRow(f.nextForm())} data-testid="inspection-inline-row-add" />
      )}
      error={f.error || lookupError || pasteMsg} onSave={() => f.save(false)} onCancel={onCancel} />
  )
}
