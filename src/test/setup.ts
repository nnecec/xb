import { notifyManager } from '@tanstack/query-core'
import '@testing-library/jest-dom/vitest'

if (!globalThis.IntersectionObserver) {
  globalThis.IntersectionObserver = class {
    readonly root = null
    readonly rootMargin = ''
    readonly thresholds = []
    disconnect() {}
    observe() {}
    unobserve() {}
    takeRecords() {
      return []
    }
  } as unknown as typeof IntersectionObserver
}
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Avoid setTimeout(0) batches firing after Vitest tears down jsdom (window is not defined).
notifyManager.setScheduler((run) => {
  run()
})

// Automatically unmount and cleanup DOM after each test
afterEach(() => {
  cleanup()
})

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

Object.defineProperty(globalThis, 'browser', {
  writable: true,
  configurable: true,
  value: {
    runtime: {
      getManifest: () => ({ version: '0.0.0-test' }),
    },
  },
})

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  writable: true,
  configurable: true,
  value: TestResizeObserver,
})

if (!HTMLElement.prototype.hasPointerCapture) {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn()
}

Object.defineProperty(window, 'scrollTo', {
  writable: true,
  configurable: true,
  value: vi.fn((arg1?: number | ScrollToOptions, arg2?: number) => {
    const top = typeof arg1 === 'number' ? (arg2 ?? 0) : (arg1?.top ?? 0)
    const left = typeof arg1 === 'number' ? arg1 : (arg1?.left ?? 0)
    document.documentElement.scrollTop = top
    document.documentElement.scrollLeft = left
  }),
})
