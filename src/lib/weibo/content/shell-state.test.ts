import { describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { createAppSettingsStore } from '@/lib/app-settings-store'
import { resolveFontFamilyStack } from '@/lib/font-loader'
import { bindShellState } from '@/lib/weibo/content/shell-state'
import { createWorkspaceStore } from '@/lib/weibo/workspace/workspace-store'

vi.mock('@/lib/font-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/font-loader')>()
  return {
    ...actual,
    loadFont: vi.fn().mockResolvedValue(true),
  }
})

describe('bindShellState', () => {
  it('applies dark mode and rewrite takeover from the shared store', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
    })

    expect(document.documentElement.getAttribute('data-xb-weibo-ready')).toBe('')
    expect(container.style.colorScheme).toBe('light')

    await store.getState().updateSettings({
      appearance: { theme: 'dark', rewriteEnabled: false },
    })

    expect(container.classList.contains('dark')).toBe(true)
    expect(container.style.colorScheme).toBe('dark')
    expect(appRoot.getAttribute('data-xb-hidden')).toBeNull()
    expect(document.documentElement.style.overflowY).toBe('auto')
    expect(document.documentElement.style.overflowX).toBe('')

    cleanup()
  })

  it('projects independent UI and content font sizes onto the shadow container', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({ container, appRoot, settingsStore: store })

    expect(container.style.getPropertyValue('--text-sm')).toBe('14px')
    expect(container.style.getPropertyValue('--text-xs')).toBe('12px')
    expect(container.style.getPropertyValue('--xb-content-font-size')).toBe('16px')

    await store.getState().updateSettings({
      appearance: { uiFontSize: 20, contentFontSize: 32 },
    })

    expect(container.style.getPropertyValue('--text-xs')).toBe('18px')
    expect(container.style.getPropertyValue('--text-sm')).toBe('20px')
    expect(container.style.getPropertyValue('--text-base')).toBe('22px')
    expect(container.style.getPropertyValue('--xb-content-font-size')).toBe('32px')
    expect(container.getAttribute('data-xb-ui-font-size')).toBe('20')

    cleanup()

    expect(container.style.getPropertyValue('--text-sm')).toBe('')
    expect(container.style.getPropertyValue('--xb-content-font-size')).toBe('')
    expect(container.hasAttribute('data-xb-ui-font-size')).toBe(false)
  })

  it('uses document scroll with visible root/body overflow when single-column, locks in multi-column, and restores on unbind', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    document.documentElement.style.overflowX = 'scroll'
    document.documentElement.style.colorScheme = ''
    document.documentElement.style.backgroundColor = ''
    document.body.style.overflowX = 'auto'
    document.body.style.overflowY = ''
    document.body.style.backgroundColor = ''
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })
    const workspaceStore = createWorkspaceStore({
      get: async () => ({}),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
      workspaceStore,
    })

    await store.getState().updateSettings({
      appearance: { theme: 'dark' },
    })

    expect(container.classList.contains('dark')).toBe(true)
    expect(container.style.colorScheme).toBe('dark')
    expect(appRoot.getAttribute('data-xb-hidden')).toBe('true')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.documentElement.style.backgroundColor).toBe('oklch(0.1908 0.002 106.59)')
    expect(document.body.style.backgroundColor).toBe('oklch(0.1908 0.002 106.59)')
    expect(document.documentElement.style.overflow).toBe('visible')
    expect(document.documentElement.style.overflowX).toBe('visible')
    expect(document.documentElement.style.overflowY).toBe('visible')
    expect(document.documentElement.style.height).toBe('auto')
    expect(document.body.style.overflow).toBe('visible')
    expect(document.body.style.overflowX).toBe('visible')
    expect(document.body.style.overflowY).toBe('visible')
    expect(document.body.style.height).toBe('auto')

    // 模拟 react-photo-view 打开/关闭大图时对 body.style.overflow 的保存与恢复
    const savedBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    expect(document.documentElement.style.overflow).toBe('visible')
    document.body.style.overflow = savedBodyOverflow
    expect(document.body.style.overflow).toBe('visible')

    const columnId = await workspaceStore.getState().addColumn({ kind: 'explore' })

    expect(document.documentElement.style.height).toBe('')
    expect(document.body.style.height).toBe('')
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflowX).toBe('hidden')
    expect(document.body.style.overflowX).toBe('hidden')
    expect(document.body.style.overflowY).toBe('')

    await workspaceStore.getState().removeColumn(columnId)

    expect(document.documentElement.style.overflow).toBe('visible')
    expect(document.documentElement.style.overflowX).toBe('visible')
    expect(document.documentElement.style.overflowY).toBe('visible')
    expect(document.documentElement.style.height).toBe('auto')
    expect(document.body.style.overflow).toBe('visible')
    expect(document.body.style.overflowX).toBe('visible')
    expect(document.body.style.overflowY).toBe('visible')
    expect(document.body.style.height).toBe('auto')

    cleanup()

    expect(container.classList.contains('dark')).toBe(false)
    expect(container.style.colorScheme).toBe('')
    expect(appRoot.getAttribute('data-xb-hidden')).toBeNull()
    expect(document.documentElement.style.overflowY).toBe('auto')
    expect(document.documentElement.style.overflowX).toBe('scroll')
    expect(document.documentElement.style.colorScheme).toBe('')
    expect(document.documentElement.style.backgroundColor).toBe('')
    expect(document.documentElement.style.height).toBe('')
    expect(document.body.style.height).toBe('')
    expect(document.body.style.overflowX).toBe('auto')
    expect(document.body.style.overflowY).toBe('')
    expect(document.body.style.backgroundColor).toBe('')
  })

  it('applies custom theme variables for the active color mode', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
    })

    await store.getState().updateSettings({
      themes: {
        customThemeLightCss: '--primary: #111111; --background: #ffffff;',
        customThemeDarkCss: '--primary: #eeeeee; --background: #000000;',
      },
    })

    expect(container.style.getPropertyValue('--primary')).toBe('#111111')
    expect(container.style.getPropertyValue('--background')).toBe('#ffffff')

    await store.getState().updateSettings({
      appearance: { theme: 'dark' },
    })

    expect(container.style.getPropertyValue('--primary')).toBe('#eeeeee')
    expect(container.style.getPropertyValue('--background')).toBe('#000000')

    await store.getState().updateSettings({
      themes: { customThemeLightCss: '', customThemeDarkCss: '' },
    })

    expect(container.style.getPropertyValue('--primary')).toBe('')
    expect(container.style.getPropertyValue('--background')).toBe('oklch(0.1908 0.002 106.59)')

    cleanup()
  })

  it('does not inject app font family when scope is content', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
    })

    await store.getState().updateSettings({
      appearance: { fontFamilyClass: 'font-serif', fontApplyScope: 'content' },
    })

    expect(container.style.fontFamily).toBe('')
    expect(container.style.getPropertyValue('--font-sans')).toBe('')

    cleanup()
  })

  it('injects font family on the shell when scope is app', async () => {
    const { loadFont } = await import('@/lib/font-loader')
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
    })

    await store.getState().updateSettings({
      appearance: { fontFamilyClass: 'font-lxgw-wenkai', fontApplyScope: 'app' },
    })

    const stack = resolveFontFamilyStack('font-lxgw-wenkai')
    // style.fontFamily 会规范化引号；CSS 变量保留写入值
    expect(container.style.fontFamily).toContain('LXGW WenKai')
    expect(container.style.getPropertyValue('--font-sans')).toBe(stack)
    expect(container.style.getPropertyValue('--font-serif')).toBe(stack)
    expect(loadFont).toHaveBeenCalledWith('font-lxgw-wenkai')

    // User font setting overrides theme --font-sans
    await store.getState().updateSettings({
      themes: { customThemeLightCss: '--font-sans: Inter, sans-serif;' },
    })
    expect(container.style.getPropertyValue('--font-sans')).toBe(stack)

    // 切回正文：去掉 font-family；主题 --font-sans 若存在则恢复（本例无主题字体）
    await store.getState().updateSettings({
      appearance: { fontApplyScope: 'content' },
      themes: { customThemeLightCss: '' },
    })
    expect(container.style.fontFamily).toBe('')
    // 无主题字体时 --font-sans 应为空（主题变量已清空，应用模式也不再写入）
    expect(container.style.getPropertyValue('--font-sans')).toBe('')

    // 正文模式不得抹掉主题的 --font-sans
    await store.getState().updateSettings({
      appearance: { fontApplyScope: 'content' },
      themes: { customThemeLightCss: '--font-sans: Inter, sans-serif;' },
    })
    expect(container.style.fontFamily).toBe('')
    expect(container.style.getPropertyValue('--font-sans')).toBe('Inter, sans-serif')

    cleanup()
  })

  it('clears app font family on unbind', async () => {
    const container = document.createElement('div')
    const appRoot = document.createElement('div')
    const store = createAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    Object.defineProperty(window, 'matchMedia', {
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      configurable: true,
    })

    const cleanup = bindShellState({
      container,
      appRoot,
      settingsStore: store,
    })

    await store.getState().updateSettings({
      appearance: { fontFamilyClass: 'font-simhei', fontApplyScope: 'app' },
    })

    expect(container.style.fontFamily).toContain('SimHei')
    expect(container.style.getPropertyValue('--font-sans')).toBe(
      resolveFontFamilyStack('font-simhei'),
    )

    cleanup()

    expect(container.style.fontFamily).toBe('')
    expect(container.style.getPropertyValue('--font-sans')).toBe('')
  })
})
