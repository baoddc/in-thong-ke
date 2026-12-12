// @vitest-environment jsdom
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import AutoUpdate from './AutoUpdate'

let go: (to: string) => void = () => {}
function Nav() { const n = useNavigate(); useEffect(() => { go = (to) => n(to) }); return null }

const mount = (latest: string) => {
  vi.stubEnv('PROD', true)
  const s = document.createElement('script')
  s.setAttribute('src', '/assets/index-old.js')
  document.head.appendChild(s)
  vi.stubGlobal('fetch', vi.fn(async () => ({ text: async () => `<script type="module" crossorigin src="/assets/${latest}"></script>` })))
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  render(<MemoryRouter><AutoUpdate /><Nav /></MemoryRouter>)
  return assign
}

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); document.head.querySelector('script')?.remove() })

describe('AutoUpdate', () => {
  it('có bản mới: chưa nạp lại ngay, chuyển trang thì nạp lại trang đích', async () => {
    const assign = mount('index-new.js')
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(assign).not.toHaveBeenCalled()
    await act(async () => { go('/bang-kiem') })
    expect(assign).toHaveBeenCalledWith('/bang-kiem')
  })
  it('cùng bản: chuyển trang không nạp lại', async () => {
    const assign = mount('index-old.js')
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    await act(async () => { go('/bang-kiem') })
    expect(assign).not.toHaveBeenCalled()
  })
})
