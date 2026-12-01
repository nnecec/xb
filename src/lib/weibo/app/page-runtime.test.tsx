import { renderHook } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import {
  canGoBackInBrowserHistory,
  createBrowserPageRuntime,
  PageRuntimeProvider,
  usePageRuntime,
} from '@/lib/weibo/app/page-runtime'

describe('canGoBackInBrowserHistory', () => {
  it('treats a router index above zero as backable when length only moved from 1 to 2', () => {
    expect(
      canGoBackInBrowserHistory({ length: 2, state: { idx: 1 } }, '', 'https://weibo.com'),
    ).toBe(true)
  })

  it('does not treat the first router entry as backable when the extra length is a new tab', () => {
    expect(
      canGoBackInBrowserHistory({ length: 2, state: { idx: 0 } }, '', 'https://weibo.com'),
    ).toBe(false)
  })

  it('allows back after a full page load that still has a same-origin referrer', () => {
    expect(
      canGoBackInBrowserHistory(
        { length: 2, state: { idx: 0 } },
        'https://weibo.com/',
        'https://weibo.com',
      ),
    ).toBe(true)
  })

  it('keeps the old length threshold when the router did not record an index', () => {
    expect(canGoBackInBrowserHistory({ length: 2, state: null }, '', 'https://weibo.com')).toBe(
      false,
    )
    expect(canGoBackInBrowserHistory({ length: 3, state: null }, '', 'https://weibo.com')).toBe(
      true,
    )
  })
})

describe('page runtime', () => {
  it('maps status navigation, browser back and scrolling behind one interface', () => {
    const navigate = vi.fn()
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(3)
    vi.spyOn(window.history, 'state', 'get').mockReturnValue(null)
    const scrollRootRef = createRef<HTMLDivElement>()
    const scrollTo = vi.fn()
    scrollRootRef.current = { scrollTop: 36, scrollTo } as unknown as HTMLDivElement
    const runtime = createBrowserPageRuntime({
      navigate,
      page: { kind: 'home', tab: 'for-you' },
      getScrollRoot: () => scrollRootRef.current,
    })

    runtime.openStatus({
      id: 'fallback-id',
      mblogId: 'status-id',
      author: { id: 'author-id' },
    } as never)
    runtime.back()
    runtime.resetScroll()
    runtime.scrollToTop()

    expect(navigate).toHaveBeenNthCalledWith(1, '/author-id/status-id')
    expect(navigate).toHaveBeenNthCalledWith(2, -1)
    expect(scrollRootRef.current.scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('goes back through the router when the session length started at 1', () => {
    const navigate = vi.fn()
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    vi.spyOn(window.history, 'state', 'get').mockReturnValue({ idx: 1 })
    const runtime = createBrowserPageRuntime({
      navigate,
      page: { kind: 'status', authorId: 'author-id', statusId: 'status-id' },
      getScrollRoot: () => null,
    })

    runtime.back()

    expect(navigate).toHaveBeenCalledWith(-1)
  })

  it('falls back to window scrolling when no inner scroll root is attached', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    document.documentElement.scrollTop = 120
    const runtime = createBrowserPageRuntime({
      navigate: vi.fn(),
      page: { kind: 'home', tab: 'for-you' },
      getScrollRoot: () => null,
    })

    runtime.resetScroll()
    runtime.scrollToTop()

    expect(scrollTo).toHaveBeenNthCalledWith(1, { top: 0, behavior: 'instant' })
    expect(document.documentElement.scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenNthCalledWith(2, { top: 0, behavior: 'smooth' })
    scrollTo.mockRestore()
  })

  it('provides a page runtime independently from the application shell context', () => {
    const runtime = createBrowserPageRuntime({
      navigate: vi.fn(),
      page: { kind: 'explore', groupId: '102803' },
      getScrollRoot: () => null,
    })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PageRuntimeProvider runtime={runtime}>{children}</PageRuntimeProvider>
    )

    const { result } = renderHook(() => usePageRuntime(), { wrapper })

    expect(result.current.page).toEqual({ kind: 'explore', groupId: '102803' })
    expect(result.current.navigationMode).toBe('browser')
  })
})
