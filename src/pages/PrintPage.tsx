import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useDbChange } from '../lib/dbChanges'
import { errorMessage } from '../lib/format'
import { recall } from '../lib/lookupSearch'
import { PLAN_SELECT } from '../lib/plans'
import LookupCombobox from '../components/LookupCombobox'
import PrintSheet from '../components/PrintSheet'
import Button from '../components/ui/Button'
import { useToast } from '../components/ui/Toast'
import { downloadSheetPdf } from '../lib/pdfExport'
import PageHeader from '../components/ui/PageHeader'
import type { PlanRow } from '../types/plan'
import type { InspectionRow } from '../types/inspection'

const SHEET_PX = 733 // 194mm @96dpi
type Loaded = { tk: string; plan: PlanRow | null; rows: InspectionRow[]; creator: string }

export default function PrintPage() {
  const [params, setParams] = useSearchParams()
  const tk = params.get('tk') ?? ''
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0) // tăng để thử lại
  const loaded = data && data.tk === tk ? data : null
  useDbChange(['transport_plans', 'transport_plan_material_exporters', 'inspection_details', 'lookup_items'], () => setAttempt((a) => a + 1), 800) // D-028: bản in tự cập nhật

  // Tra phiếu theo số TK trong URL (không tải danh sách số TK), rồi tải các dòng bảng kiểm của phiếu.
  useEffect(() => {
    if (!tk) return
    let alive = true
    ;(async () => {
      const p = await supabase.from('transport_plans').select(PLAN_SELECT).eq('tk_number', tk).maybeSingle()
      const plan = p.data as unknown as PlanRow | null
      const r = plan && !p.error
        ? await supabase.from('inspection_details_view').select('*').eq('plan_id', plan.id).order('export_date').order('warehouse_slip_no').order('id')
        : null
      if (!alive) return
      const err = p.error ?? r?.error
      if (err) return setError(errorMessage(err))
      // Bảng kiểm không dòng nào có NV xuất hàng → in người tạo dòng bảng kiểm đầu tiên.
      const c = plan && !r?.data?.some((d) => d.shipper_name?.trim()) ? await supabase.rpc('plan_first_creator', { p_plan_id: plan.id }) : null
      if (!alive) return
      setError('')
      setData({ tk, plan, rows: (r?.data ?? []) as unknown as InspectionRow[], creator: c?.data ?? '' })
    })()
    return () => { alive = false }
  }, [tk, attempt])

  const onChange = (ids: number[]) => {
    const name = ids[0] === undefined ? undefined : recall('plan', ids[0])?.name
    setParams(name ? { tk: name } : {}, { replace: true })
  }

  // Xem trước: thu nhỏ trang A4 (194mm ≈ 733px) cho vừa bề ngang khung; chỉ trên màn hình, khi in zoom = 1 (index.css).
  const boxRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const plan = loaded?.plan ?? null
  const toast = useToast()
  const [pdfBusy, setPdfBusy] = useState(false)
  const downloadPdf = async () => {
    const sheet = document.querySelector<HTMLElement>('[data-testid="print-sheet"]')
    if (!sheet || !plan) return
    setPdfBusy(true)
    try { await downloadSheetPdf(sheet, `${plan.tk_number.replace(/[/\\:*?"<>|]/g, '-')}.pdf`) }
    catch (e) { toast.error(`Không tạo được file PDF: ${e instanceof Error ? e.message : String(e)}`) }
    finally { setPdfBusy(false) }
  }
  const hasSheet = !!plan && !!loaded
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const fit = () => setZoom(Math.min(1, el.clientWidth / SHEET_PX) || 1)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasSheet])
  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-4">
        <PageHeader title="In thống kê" description="Chọn số phiếu TK, xem trước rồi in bản bàn giao phiếu xuất kho" />
        <div className="flex flex-wrap items-end gap-3 rounded-card border border-stone-200 bg-white p-3 shadow-card">
          <div className="w-full sm:w-72">
            <LookupCombobox key={`tk-${plan?.id ?? 0}`} label="Số phiếu TK" kind="plan" allowAdd={false} server
              known={plan ? [{ id: plan.id, name: plan.tk_number }] : []} selectedIds={plan ? [plan.id] : []} onChange={onChange} testId="print-tk-input" />
          </div>
          <Button variant="primary" icon="print" className="w-full !min-h-[52px] text-base sm:w-auto sm:!min-h-10 sm:text-sm" onClick={() => window.print()} disabled={!plan} data-testid="print-button">In</Button>
          <Button icon="down" className="w-full !min-h-[52px] text-base sm:w-auto sm:!min-h-10 sm:text-sm" onClick={() => void downloadPdf()} disabled={!plan || !loaded || loaded.rows.length === 0 || pdfBusy} data-testid="pdf-button">{pdfBusy ? 'Đang tạo PDF…' : 'Tải PDF'}</Button>
        </div>
        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-2 rounded-card border border-danger-line bg-danger-soft p-3 text-danger" data-testid="print-error">
            {error} <Button size="sm" onClick={() => setAttempt((a) => a + 1)}>Thử lại</Button>
          </p>
        )}
        {!tk && <p className="text-muted">Nhập số phiếu TK để xem trước bản in.</p>}
        {tk && !loaded && !error && <p className="animate-pulse text-muted" data-testid="print-loading">Đang tải...</p>}
        {loaded && !plan && <p className="text-muted" data-testid="print-not-found">Không tìm thấy phiếu {tk}.</p>}
        {plan && loaded && loaded.rows.length === 0 && <p className="rounded-card border border-amber-200 bg-amber-50 p-3 text-amber-900" data-testid="print-empty">Phiếu này chưa có dòng nào trong Bảng kiểm</p>}
      </div>
      {plan && loaded && (
        <div className="overflow-x-auto rounded-card bg-stone-200 p-2 print:overflow-visible print:rounded-none print:bg-transparent print:p-0">
          <div ref={boxRef}>
            <div className="print-zoom" style={{ zoom }}><PrintSheet key={plan.id} plan={plan} rows={loaded.rows} creator={loaded.creator} /></div>
          </div>
        </div>
      )}
    </div>
  )
}
