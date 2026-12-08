import { useEffect, useRef, useState, type ClipboardEvent, type MutableRefObject } from 'react'
import { formatDate } from '../lib/format'
import { lookupName, useShareDraft } from '../lib/presence'
import { exporterOptions, type LookupItem } from '../lib/useLookups'
import type { PlanRow } from '../types/plan'
import { isBigKind, searchFn } from '../lib/lookupSearch'
import { findIdByName } from '../lib/lookupMatch'
import { PLAN_PASTE_FIELDS, splitCells } from '../lib/pasteCells'
import { formatCountdown, usePlanForm } from '../lib/usePlanForm'
import LookupCombobox from './LookupCombobox'
import DateInput from './ui/DateInput'
import InlineEntryRow, { type InlineControls } from './ui/InlineEntryRow'
import { inputClass, inputSmClass } from './ui/Input'

type Props = {
  columnKeys: string[]
  lookups: { byKind: (k: string) => LookupItem[]; loading: boolean; error: string; reload: () => Promise<void> }
  onSaved: (message: string) => void
  onCancel: () => void
  onExpired: (message: string) => void
  controlsRef: MutableRefObject<InlineControls | null>
  onBusy: (busy: boolean) => void
  plan?: PlanRow // có: sửa tại chỗ phiếu này (D-030); không: thêm phiếu mới
}

// Dòng nhập phiếu ngay trên bảng (D-023). Thêm mới: mount = bắt đầu giữ số TK; page đổi `key` sau khi lưu để nhập dòng kế. Sửa (plan): thay chính dòng đó.
export default function PlanInlineRow({ columnKeys, lookups, onSaved, onCancel, onExpired, controlsRef, onBusy, plan }: Props) {
  const { byKind, loading: lookupLoading, error: lookupError, reload } = lookups
  const dateRef = useRef<HTMLInputElement>(null)
  const { form, set, error, busy, dirty, hold, known, selectProps, submit, defaulted } = usePlanForm({ plan: plan ?? null, onSaved, onExpired, lookups })
  useEffect(() => { dateRef.current?.focus() }, [])

  // D-025: cho người khác thấy dòng đang nhập (tên danh mục, không phải id) và ô đang đứng. Sửa: không chia sẻ nháp (đã có nhãn "đang sửa").
  const [focus, setFocus] = useState<string | undefined>()
  const nm = (kind: string, id: number | null) => lookupName(byKind(kind), kind, id)
  useShareDraft(plan ? null : {
    table: 'plans', focus, expiresAt: hold.expiresAt || undefined,
    values: {
      tk: hold.number, date: formatDate(form.exportDate), order: form.orderNo, type: nm('transport_type', form.transportTypeId), vehicle: nm('vehicle', form.vehicleId),
      driver: nm('driver', form.driverId), fg: nm('fg_exporter', form.fgExporterId), mat: form.materialIds.map((id) => nm('material_exporter', id)).filter(Boolean).join(', '), note: form.note,
    },
  })

  // Dán nhiều ô chép từ các dòng trong bảng (Số lệnh VC → NV xuất VT): điền lần lượt từ ô đang dán sang phải, tìm theo đúng tên trong danh mục.
  const [pasteTick, setPasteTick] = useState(0) // ô chọn khởi tạo lại để hiện tên vừa dán
  const [pasteMsg, setPasteMsg] = useState('')
  const idByName = async (kind: string, name: string) => isBigKind(kind)
    ? findIdByName((await searchFn(kind)(name)).data ?? [], name)
    : findIdByName(byKind(kind), name)
  const onPasteCells = async (e: ClipboardEvent, start: number) => {
    const parts = splitCells(e.clipboardData.getData('text/plain'))
    if (!parts) return // một ô: dán bình thường vào ô gõ
    e.preventDefault()
    const missing: string[] = []
    for (let i = 0; i < parts.length && start + i < PLAN_PASTE_FIELDS.length; i++) {
      const f = PLAN_PASTE_FIELDS[start + i]
      if (f.kind === null) { set('orderNo', parts[i]); continue }
      if (f.key === 'materialIds') { // ô cuối: mọi giá trị còn lại là NV xuất VT
        const ids: number[] = []
        for (const name of parts.slice(i)) {
          const id = await idByName(f.kind, name)
          if (id === null) missing.push(name); else if (!ids.includes(id)) ids.push(id)
        }
        if (ids.length) set('materialIds', ids)
        break
      }
      const id = await idByName(f.kind, parts[i])
      if (id === null) missing.push(parts[i]); else set(f.key, id)
    }
    setPasteTick((t) => t + 1)
    setPasteMsg(missing.length ? `Không thấy trong danh mục nên chưa điền: ${missing.join(', ')}` : '')
  }
  const paste = (start: number, el: JSX.Element) => <div onPaste={(e) => void onPasteCells(e, start)}>{el}</div>

  const select = (label: string, kind: string, key: 'transportTypeId' | 'vehicleId' | 'driverId' | 'fgExporterId', id: string) => (
    <LookupCombobox key={`${id}-${lookupLoading}-${defaulted}-${pasteTick}`} hideLabel label={label} kind={kind} items={exporterOptions(kind, byKind, [form[key]])} server={isBigKind(kind)} known={known[kind]}
      {...selectProps(key, id)} reload={reload} testId={`inline-${id}`} />
  )
  const text = `${inputClass} ${inputSmClass}`

  const cells = {
    tk: (
      <div onFocus={hold.touch} onClick={hold.touch}>
        <label className="sr-only" htmlFor="inline-tk-number">Số phiếu thống kê</label>
        <input id="inline-tk-number" readOnly className={`${text} bg-stone-100 font-semibold text-primary`} value={plan ? plan.tk_number : hold.number} data-testid="inline-tk-number" />
        {!plan && hold.number && !hold.expired && <span className="block text-xs text-muted" data-testid="inline-tk-hold-note">Giữ 5 phút · còn <span className="font-semibold tabular-nums" data-testid="inline-tk-hold-timer">{formatCountdown(hold.remaining)}</span></span>}
      </div>
    ),
    date: (
      <label>
        <span className="sr-only">Ngày xuất</span>
        <DateInput ref={dateRef} required inputSize="sm" value={form.exportDate} onChange={(v) => set('exportDate', v)} data-testid="inline-export-date" />
      </label>
    ),
    order: paste(0, <input aria-label="Số lệnh VC" className={text} value={form.orderNo} onChange={(e) => set('orderNo', e.target.value)} data-testid="inline-order-no" />),
    type: paste(1, select('Phân loại VC', 'transport_type', 'transportTypeId', 'transport-type')),
    vehicle: paste(2, select('Số xe lấy hàng', 'vehicle', 'vehicleId', 'vehicle')),
    driver: paste(3, select('Tên tài xế/ phụ xe', 'driver', 'driverId', 'driver')),
    fg: paste(4, select('NV Xuất TP/BTP', 'fg_exporter', 'fgExporterId', 'fg-exporter')),
    mat: paste(5,
      <LookupCombobox key={`mat-${lookupLoading}-${pasteTick}`} hideLabel label="NV Xuất VT" kind="material_exporter" items={exporterOptions('material_exporter', byKind, form.materialIds)}
        selectedIds={form.materialIds} multiple onChange={(ids) => set('materialIds', ids)} reload={reload} testId="inline-material-exporters" />),
    note: <input aria-label="Ghi chú" className={text} value={form.note} onChange={(e) => set('note', e.target.value)} data-testid="inline-note" />,
  }

  return (
    <InlineEntryRow testId={plan ? 'plan-edit-row' : 'plan-inline-row'} columnKeys={columnKeys} cells={cells} busy={busy} dirty={dirty} saveLabel="Lưu phiếu" controlsRef={controlsRef} onBusy={onBusy} onFocusCell={setFocus}
      error={error || lookupError || hold.error || pasteMsg} onSave={() => void submit()} onCancel={onCancel} />
  )
}
