import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { AppShellContextProvider } from '@/lib/weibo/app/app-shell-context'
import {
  getContentColumnOffset,
  scheduleContentColumnAnimation,
  ShellFrame,
  startContentColumnTransition,
} from '@/lib/weibo/app/app-shell-layout'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

const animateTo = vi.fn<
  (value: unknown, target: number, options?: unknown) => { stop: () => void }
>(() => ({ stop: vi.fn() }))

vi.mock('@/lib/weibo/components/right-rail', () => ({
  RightRail: () => <div data-testid="right-rail">right rail</div>,
}))

vi.mock('motion/react', async () => {
  const actual = await vi.importActual<typeof import('motion/react')>('motion/react')
  return {
    ...actual,
    animate: (value: unknown, target: number, options?: unknown) =>
      animateTo(value, target, options),
  }
})

describe('ShellFrame', () => {
  beforeEach(() => {
    animateTo.mockClear()
    Object.defineProperty(globalThis, 'browser', {
      writable: true,
      value: {
        storage: {
          local: {
            get: vi.fn(async () => ({})),
            set: vi.fn(async () => {}),
          },
        },
      },
    })
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
    resetAppSettingsStoreForTest()
    const store = getAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })
    store.setState({
      ...store.getState(),
      isHydrated: true,
      home: { ...store.getState().home, homeTab: 'for-you' },
    })
  })

  it('calculates the transform that keeps a re-centered reading column visually stationary', () => {
    expect(getContentColumnOffset(164, 296)).toBe(-132)
    expect(getContentColumnOffset(296, 296)).toBeNull()
  })

  it('waits for a paint before returning the reading column to center', () => {
    const frames: FrameRequestCallback[] = []
    const requestFrame = vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    const onCenter = vi.fn()

    scheduleContentColumnAnimation(onCenter, requestFrame)

    expect(frames).toHaveLength(1)
    frames.shift()?.(0)
    expect(onCenter).not.toHaveBeenCalled()
    expect(frames).toHaveLength(1)
    frames.shift()?.(16)
    expect(onCenter).toHaveBeenCalledOnce()
  })

  it('pins the reading column before Motion starts the centering transition', () => {
    const frames: FrameRequestCallback[] = []
    const requestFrame = vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    const motionX = {
      get: vi.fn(() => 0),
      set: vi.fn(),
    }
    const transition = { duration: 0.28 }
    const animateSpy = vi.fn()

    startContentColumnTransition({
      motionX,
      offset: -132,
      transition,
      animateTo: animateSpy,
      requestFrame,
    })

    expect(motionX.set).toHaveBeenCalledWith(-132)
    expect(animateSpy).not.toHaveBeenCalled()
    frames.shift()?.(0)
    frames.shift()?.(16)
    expect(animateSpy).toHaveBeenCalledWith(motionX, 0, transition)
  })

  it('renders one navigation landmark and preserves page content', () => {
    const mainRef = createRef<HTMLDivElement>()
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ShellFrame
            pageKind="home"
            viewingProfileUserId={null}
            rewriteEnabled
            theme="system"
            onRewriteEnabledChange={vi.fn()}
            onThemeChange={vi.fn()}
            onSettingsOpen={vi.fn()}
            onComposeOpen={vi.fn()}
            mainRef={mainRef}
          >
            <div>center content</div>
          </ShellFrame>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.getAllByRole('navigation', { name: '主导航' })).toHaveLength(1)
    expect(screen.getByText('center content')).toBeInTheDocument()
    const skipLink = screen.getByRole('link', { name: '跳到主要内容' })
    expect(skipLink).toHaveAttribute('href', '#xb-main-content')
    fireEvent.click(skipLink)
    const contentMain = document.getElementById('xb-main-content')
    expect(contentMain).toHaveFocus()
    expect(contentMain).toHaveAttribute('tabindex', '-1')
  })

  it('hides the right rail without adding a floating back-to-top button', () => {
    const mainRef = createRef<HTMLDivElement>()
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ShellFrame
            pageKind="home"
            viewingProfileUserId={null}
            rewriteEnabled
            theme="system"
            onRewriteEnabledChange={vi.fn()}
            onThemeChange={vi.fn()}
            onSettingsOpen={vi.fn()}
            onComposeOpen={vi.fn()}
            mainRef={mainRef}
          >
            <div>center content</div>
          </ShellFrame>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.queryByTestId('right-rail')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '返回顶部' })).not.toBeInTheDocument()
  })

  it('uses browser document scroll when only the primary column is open and preserves scroll across layout switches', () => {
    const mainRef = createRef<HTMLDivElement>()
    const shellProps = {
      pageKind: 'home' as const,
      viewingProfileUserId: null,
      rewriteEnabled: true,
      theme: 'system' as const,
      onRewriteEnabledChange: vi.fn(),
      onThemeChange: vi.fn(),
      onSettingsOpen: vi.fn(),
      onComposeOpen: vi.fn(),
      mainRef,
    }
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppShellContextProvider
            value={{
              composeTarget: null,
              setComposeTarget: vi.fn(),
              viewingProfileUserId: null,
              onProfileUserIdChange: vi.fn(),
              onHomeTabChange: vi.fn(),
              refreshTimeline: vi.fn(),
              onFollowGroupChange: vi.fn(),
            }}
          >
            <ShellFrame {...shellProps} auxiliaryColumns={[]}>
              <div>center content</div>
            </ShellFrame>
          </AppShellContextProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(document.querySelector('[data-primary-column] .xb-column-scroll')).toBeNull()
    expect(mainRef.current).toBeNull()
    const navigation = screen.getByRole('navigation', { name: '主导航' })
    expect(navigation.closest('aside')?.parentElement).toHaveClass('sticky', 'top-0', 'self-start')
    const gutter = document.querySelector('[data-column-canvas] > div')
    expect(gutter).not.toBeNull()
    expect(fireEvent.wheel(gutter!, { deltaY: 30 })).toBe(true)

    document.documentElement.scrollTop = 240
    fireEvent.scroll(window)

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppShellContextProvider
            value={{
              composeTarget: null,
              setComposeTarget: vi.fn(),
              viewingProfileUserId: null,
              onProfileUserIdChange: vi.fn(),
              onHomeTabChange: vi.fn(),
              refreshTimeline: vi.fn(),
              onFollowGroupChange: vi.fn(),
            }}
          >
            <ShellFrame
              {...shellProps}
              auxiliaryColumns={[{ id: 'column-1', source: { kind: 'explore' } }]}
            >
              <div>center content</div>
            </ShellFrame>
          </AppShellContextProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const main = document.querySelector<HTMLDivElement>('[data-primary-column] .xb-column-scroll')
    expect(main).not.toBeNull()
    expect(main!.scrollTop).toBe(240)
    expect(document.documentElement.scrollTop).toBe(0)

    main!.scrollTop = 360
    fireEvent.scroll(main!)

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppShellContextProvider
            value={{
              composeTarget: null,
              setComposeTarget: vi.fn(),
              viewingProfileUserId: null,
              onProfileUserIdChange: vi.fn(),
              onHomeTabChange: vi.fn(),
              refreshTimeline: vi.fn(),
              onFollowGroupChange: vi.fn(),
            }}
          >
            <ShellFrame {...shellProps} auxiliaryColumns={[]}>
              <div>center content</div>
            </ShellFrame>
          </AppShellContextProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(document.querySelector('[data-primary-column] .xb-column-scroll')).toBeNull()
    expect(document.documentElement.scrollTop).toBe(360)
  })

  it('scrolls the main column when the pointer is over blank workspace space in multi-column mode', () => {
    const mainRef = createRef<HTMLDivElement>()
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppShellContextProvider
            value={{
              composeTarget: null,
              setComposeTarget: vi.fn(),
              viewingProfileUserId: null,
              onProfileUserIdChange: vi.fn(),
              onHomeTabChange: vi.fn(),
              refreshTimeline: vi.fn(),
              onFollowGroupChange: vi.fn(),
            }}
          >
            <ShellFrame
              pageKind="home"
              viewingProfileUserId={null}
              rewriteEnabled
              theme="system"
              onRewriteEnabledChange={vi.fn()}
              onThemeChange={vi.fn()}
              onSettingsOpen={vi.fn()}
              onComposeOpen={vi.fn()}
              auxiliaryColumns={[{ id: 'column-1', source: { kind: 'explore' } }]}
              mainRef={mainRef}
            >
              <div>center content</div>
            </ShellFrame>
          </AppShellContextProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const main = document.querySelector<HTMLDivElement>('[data-primary-column] .xb-column-scroll')
    const gutter = document.querySelector('[data-column-canvas] > div')
    expect(main).not.toBeNull()
    expect(gutter).not.toBeNull()
    Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 900 })
    Object.defineProperty(main, 'clientHeight', { configurable: true, value: 300 })
    main!.scrollTop = 12

    expect(fireEvent.wheel(gutter!, { deltaY: 30 })).toBe(false)
    expect(main!.scrollTop).toBe(42)

    expect(fireEvent.wheel(main!, { deltaY: 30 })).toBe(true)
    expect(main!.scrollTop).toBe(42)
  })

  it('places the navigation beside the centered primary column in x layout', () => {
    const store = getAppSettingsStore()
    store.setState({
      navigation: { ...store.getState().navigation, shellLayout: 'x' },
    })
    const mainRef = createRef<HTMLDivElement>()
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AppShellContextProvider
            value={{
              composeTarget: null,
              setComposeTarget: vi.fn(),
              viewingProfileUserId: null,
              onProfileUserIdChange: vi.fn(),
              onHomeTabChange: vi.fn(),
              refreshTimeline: vi.fn(),
              onFollowGroupChange: vi.fn(),
            }}
          >
            <ShellFrame
              pageKind="home"
              viewingProfileUserId={null}
              rewriteEnabled
              theme="system"
              onRewriteEnabledChange={vi.fn()}
              onThemeChange={vi.fn()}
              onSettingsOpen={vi.fn()}
              onComposeOpen={vi.fn()}
              onColumnPickerOpen={vi.fn()}
              auxiliaryColumns={[
                {
                  id: 'column-1',
                  source: { kind: 'explore' },
                },
              ]}
              mainRef={mainRef}
            >
              <div>center content</div>
            </ShellFrame>
          </AppShellContextProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const track = document.querySelector('[data-column-canvas] > div')
    const navigation = screen.getByRole('navigation', { name: '主导航' })
    const primaryColumn = document.querySelector('[data-primary-column]')
    expect(track).toHaveClass('justify-center')
    expect(document.querySelector('[data-column-canvas]')).toHaveClass('overflow-x-hidden')
    expect(track?.firstElementChild).toContainElement(navigation)
    expect(track?.children[1]).toBe(primaryColumn)
    expect(screen.getByRole('button', { name: '列管理' })).toBeInTheDocument()
    expect(document.querySelector('[data-auxiliary-column]')).toBeInTheDocument()
    expect(screen.getByRole('separator', { name: '调整主列宽' })).toBeInTheDocument()
    expect(navigation.closest('aside')).not.toHaveClass('border-r')
  })
})
