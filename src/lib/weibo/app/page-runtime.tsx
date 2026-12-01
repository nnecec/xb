import { createContext, type ReactNode, type RefObject, useContext } from 'react'
import type { NavigateFunction, NavigateOptions } from 'react-router'

import type { StatusDetailNavigationItem } from '@/lib/weibo/models/feed'
import type { WeiboPageDescriptor } from '@/lib/weibo/route/page-descriptor'

interface BrowserHistorySnapshot {
  length: number
  state: unknown
}

/**
 * 主列能不能后退。
 *
 * React Router 把当前位置记在 history.state.idx。新标签的 history.length
 * 在 Chrome 里通常从 2 起算（新标签页也算一条），百分浏览器这类分支从 1 起算。
 * 用 length > 2 会把后一种浏览器里「信息流再点进详情」看成没有上一页。
 * idx 为 0 时，只有同源 referrer 才说明这一页是整页跳转留下的，前面还有微博页面。
 * 没有 idx 时，沿用 length > 2，避免把新标签页当成可返回的一页。
 */
export function canGoBackInBrowserHistory(
  history: BrowserHistorySnapshot = window.history,
  referrer = document.referrer,
  origin = window.location.origin,
): boolean {
  const index = readRouterHistoryIndex(history.state)
  if (index !== null && index > 0) return true
  if (history.length > 1 && hasSameOriginReferrer(referrer, origin)) return true
  return index === null && history.length > 2
}

function readRouterHistoryIndex(state: unknown): number | null {
  if (typeof state !== 'object' || state === null || !('idx' in state)) return null
  const index = (state as { idx: unknown }).idx
  return typeof index === 'number' && Number.isFinite(index) ? index : null
}

function hasSameOriginReferrer(referrer: string, origin: string): boolean {
  if (!referrer) return false
  try {
    return new URL(referrer).origin === origin
  } catch {
    return false
  }
}

export interface PageRuntime {
  page: WeiboPageDescriptor
  navigationMode: 'browser' | 'column'
  scrollRootRef: RefObject<HTMLDivElement | null>
  navigate: (to: string, options?: NavigateOptions) => void
  openStatus: (item: StatusDetailNavigationItem) => void
  canGoBack: boolean
  back: () => void
  resetScroll: () => void
  scrollToTop: () => void
}

interface BrowserPageRuntimeInput {
  page: WeiboPageDescriptor
  navigate: NavigateFunction
  getScrollRoot: () => HTMLDivElement | null
  canGoBack?: boolean
}

export function createBrowserPageRuntime({
  page,
  navigate,
  getScrollRoot,
  canGoBack = false,
}: BrowserPageRuntimeInput): PageRuntime {
  const scrollRootRef = {
    get current() {
      return getScrollRoot()
    },
  }
  return {
    page,
    navigationMode: 'browser',
    scrollRootRef,
    navigate: (to, options) => navigate(to, options),
    openStatus(item) {
      const statusId = item.mblogId ?? item.id
      if (item.author.id && statusId) {
        navigate(`/${item.author.id}/${statusId}`)
      }
    },
    canGoBack,
    back: () => {
      if (canGoBackInBrowserHistory()) {
        navigate(-1)
      } else {
        window.location.href = 'https://weibo.com'
      }
    },
    resetScroll() {
      if (scrollRootRef.current) {
        scrollRootRef.current.scrollTop = 0
        return
      }
      window.scrollTo?.({ top: 0, behavior: 'instant' })
      if (document.scrollingElement) {
        document.scrollingElement.scrollTop = 0
      } else {
        document.documentElement.scrollTop = 0
      }
    },
    scrollToTop() {
      if (scrollRootRef.current) {
        scrollRootRef.current.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      window.scrollTo?.({ top: 0, behavior: 'smooth' })
    },
  }
}

const PageRuntimeContext = createContext<PageRuntime | null>(null)

export function PageRuntimeProvider({
  children,
  runtime,
}: {
  children: ReactNode
  runtime: PageRuntime
}) {
  return <PageRuntimeContext.Provider value={runtime}>{children}</PageRuntimeContext.Provider>
}

export function usePageRuntime(): PageRuntime {
  const runtime = useContext(PageRuntimeContext)
  if (!runtime) {
    throw new Error('页面内容必须位于 PageRuntimeProvider 内')
  }
  return runtime
}
