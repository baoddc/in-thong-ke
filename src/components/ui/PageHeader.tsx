import type { ReactNode } from 'react'

/** Thanh trên của nội dung: tiêu đề (+ mô tả cùng hàng từ md trở lên), nút (children) bên phải. Điện thoại: tiêu đề 1 dòng, nút xuống dòng dưới nếu không vừa. */
export default function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 ${children ? '' : 'max-md:sr-only'}`}> {/* điện thoại: tên trang đã ở thanh trên → tiêu đề chỉ còn cho trình đọc màn hình */}
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h1 className="max-md:sr-only whitespace-nowrap text-lg font-bold tracking-tight text-gray-900 sm:text-xl">{title}</h1>
        {description && <p className="hidden truncate text-sm text-muted md:block">{description}</p>}
      </div>
      {children && <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">{children}</div>}
    </div>
  )
}
