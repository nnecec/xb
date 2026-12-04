import {
  DARK_BG_PRESETS,
  LIGHT_BG_PRESETS,
  resolveIsDarkMode,
  type ContentFontSize,
  type UiFontSize,
} from '@/lib/app-settings'
import type { AppSettingsStore } from '@/lib/app-settings-store'
import { CUSTOM_THEME_VARIABLE_NAMES, parseCustomThemeVariables } from '@/lib/custom-theme'
import { isRemoteFont, loadFont, resolveFontFamilyStack } from '@/lib/font-loader'
import {
  applyPageTakeover,
  clearPageTakeover,
  markWeiboPageReady,
} from '@/lib/weibo/content/page-takeover'
import { parseWeiboUrl } from '@/lib/weibo/route/parse-weibo-url'
import type { WorkspaceStore } from '@/lib/weibo/workspace/workspace-store'

const OVERFLOW_STORAGE_KEY = 'data-xb-previous-overflow'
const ROOT_OVERFLOW_X_STORAGE_KEY = 'data-xb-previous-root-overflow-x'
const ROOT_OVERFLOW_Y_STORAGE_KEY = 'data-xb-previous-root-overflow-y'
const BODY_OVERFLOW_X_STORAGE_KEY = 'data-xb-previous-body-overflow-x'
const BODY_OVERFLOW_Y_STORAGE_KEY = 'data-xb-previous-body-overflow-y'
const ROOT_COLOR_SCHEME_STORAGE_KEY = 'data-xb-previous-root-color-scheme'
const ROOT_BG_STORAGE_KEY = 'data-xb-previous-root-background-color'
const BODY_BG_STORAGE_KEY = 'data-xb-previous-body-background-color'
const ROOT_HEIGHT_STORAGE_KEY = 'data-xb-previous-root-height'
const BODY_HEIGHT_STORAGE_KEY = 'data-xb-previous-body-height'
const DEFAULT_UI_FONT_SIZE: UiFontSize = 14
const UI_TEXT_SIZES = {
  '--text-xs': 12,
  '--text-sm': 14,
  '--text-base': 16,
  '--text-lg': 18,
  '--text-xl': 20,
  '--text-2xl': 24,
  '--text-3xl': 30,
  '--text-4xl': 36,
  '--text-5xl': 48,
  '--text-6xl': 60,
  '--text-7xl': 72,
  '--text-8xl': 96,
  '--text-9xl': 128,
} as const
const UI_TEXT_LINE_HEIGHTS = {
  '--text-xs--line-height': '1rem',
  '--text-sm--line-height': '1.25rem',
  '--text-base--line-height': '1.5rem',
  '--text-lg--line-height': '1.75rem',
  '--text-xl--line-height': '1.75rem',
  '--text-2xl--line-height': '2rem',
  '--text-3xl--line-height': '2.25rem',
  '--text-4xl--line-height': '2.5rem',
  '--text-5xl--line-height': '1',
  '--text-6xl--line-height': '1',
  '--text-7xl--line-height': '1',
  '--text-8xl--line-height': '1',
  '--text-9xl--line-height': '1',
} as const

function isRouteSupported(): boolean {
  return parseWeiboUrl(window.location.href).kind !== 'unsupported'
}

function clearCustomThemeVariables(container: HTMLElement) {
  for (const variable of CUSTOM_THEME_VARIABLE_NAMES) {
    container.style.removeProperty(variable)
  }
}

function captureDocumentTakeoverStyles() {
  const root = document.documentElement
  const body = document.body

  if (!root.hasAttribute(OVERFLOW_STORAGE_KEY)) {
    root.setAttribute(OVERFLOW_STORAGE_KEY, root.style.overflow || '')
  }
  if (!root.hasAttribute(ROOT_OVERFLOW_X_STORAGE_KEY)) {
    root.setAttribute(ROOT_OVERFLOW_X_STORAGE_KEY, root.style.overflowX)
  }
  if (!root.hasAttribute(ROOT_OVERFLOW_Y_STORAGE_KEY)) {
    root.setAttribute(ROOT_OVERFLOW_Y_STORAGE_KEY, root.style.overflowY)
  }
  if (body && !root.hasAttribute(BODY_OVERFLOW_X_STORAGE_KEY)) {
    root.setAttribute(BODY_OVERFLOW_X_STORAGE_KEY, body.style.overflowX)
  }
  if (body && !root.hasAttribute(BODY_OVERFLOW_Y_STORAGE_KEY)) {
    root.setAttribute(BODY_OVERFLOW_Y_STORAGE_KEY, body.style.overflowY)
  }
  if (!root.hasAttribute(ROOT_COLOR_SCHEME_STORAGE_KEY)) {
    root.setAttribute(ROOT_COLOR_SCHEME_STORAGE_KEY, root.style.colorScheme)
  }
  if (!root.hasAttribute(ROOT_BG_STORAGE_KEY)) {
    root.setAttribute(ROOT_BG_STORAGE_KEY, root.style.backgroundColor)
  }
  if (body && !root.hasAttribute(BODY_BG_STORAGE_KEY)) {
    root.setAttribute(BODY_BG_STORAGE_KEY, body.style.backgroundColor)
  }
  if (!root.hasAttribute(ROOT_HEIGHT_STORAGE_KEY)) {
    root.setAttribute(ROOT_HEIGHT_STORAGE_KEY, root.style.height)
  }
  if (body && !root.hasAttribute(BODY_HEIGHT_STORAGE_KEY)) {
    root.setAttribute(BODY_HEIGHT_STORAGE_KEY, body.style.height)
  }
}

function restoreDocumentScrollHeight() {
  const root = document.documentElement
  const body = document.body
  const previousRootHeight = root.getAttribute(ROOT_HEIGHT_STORAGE_KEY)
  const previousBodyHeight = root.getAttribute(BODY_HEIGHT_STORAGE_KEY)

  if (previousRootHeight !== null) root.style.height = previousRootHeight
  if (previousBodyHeight !== null && body) body.style.height = previousBodyHeight
}

function applyDocumentTakeoverStyles({
  useDocumentScroll,
  isDark,
  backgroundColor,
}: {
  useDocumentScroll: boolean
  isDark: boolean
  backgroundColor: string
}) {
  const root = document.documentElement
  const body = document.body

  captureDocumentTakeoverStyles()

  root.style.colorScheme = isDark ? 'dark' : 'light'
  root.style.backgroundColor = backgroundColor
  if (body) {
    body.style.backgroundColor = backgroundColor
  }

  if (useDocumentScroll) {
    // 单列使用文档滚动：
    // 1) html 必须双轴保持 overflow: visible，body 的 overflow 才会按 CSS 规范传播到视口；
    //    否则 react-photo-view / Radix Dialog 给 body 设 overflow: hidden 时，
    //    body 会自己变成滚动容器，导致 sticky 侧栏/顶栏脱锚消失，或配合宿主页 height: 100% 滚回顶部。
    // 2) 横向防溢出由影子树根容器的 overflow-x-clip 兜底，不破坏 sticky。
    // 3) html/body 设为 height: auto，避免宿主页 height: 100% 锁死文档高度。
    root.style.height = 'auto'
    root.style.overflow = 'visible'
    root.scrollLeft = 0
    if (body) {
      body.style.height = 'auto'
      body.style.overflow = 'visible'
      body.scrollLeft = 0
    }
    return
  }

  restoreDocumentScrollHeight()

  root.style.overflow = 'hidden'
  root.style.overflowX = 'hidden'
  root.style.overflowY = 'hidden'
  root.scrollLeft = 0
  if (body) {
    body.style.overflow = ''
    body.style.overflowX = 'hidden'
    body.style.overflowY = ''
    body.scrollLeft = 0
  }
}

function restoreDocumentTakeoverStyles() {
  const root = document.documentElement
  const body = document.body
  const previousOverflow = root.getAttribute(OVERFLOW_STORAGE_KEY)
  const previousRootOverflowX = root.getAttribute(ROOT_OVERFLOW_X_STORAGE_KEY)
  const previousRootOverflowY = root.getAttribute(ROOT_OVERFLOW_Y_STORAGE_KEY)
  const previousBodyOverflowX = root.getAttribute(BODY_OVERFLOW_X_STORAGE_KEY)
  const previousBodyOverflowY = root.getAttribute(BODY_OVERFLOW_Y_STORAGE_KEY)
  const previousColorScheme = root.getAttribute(ROOT_COLOR_SCHEME_STORAGE_KEY)
  const previousRootBackground = root.getAttribute(ROOT_BG_STORAGE_KEY)
  const previousBodyBackground = root.getAttribute(BODY_BG_STORAGE_KEY)

  root.style.overflow =
    previousOverflow !== null && previousOverflow !== '' ? previousOverflow : 'auto'
  if (previousRootOverflowX !== null) root.style.overflowX = previousRootOverflowX
  if (previousRootOverflowY !== null && previousRootOverflowY !== '') {
    root.style.overflowY = previousRootOverflowY
  }
  if (body) {
    body.style.overflow = ''
    if (previousBodyOverflowX !== null) body.style.overflowX = previousBodyOverflowX
    if (previousBodyOverflowY !== null) body.style.overflowY = previousBodyOverflowY
  }
  if (previousColorScheme !== null) root.style.colorScheme = previousColorScheme
  if (previousRootBackground !== null) root.style.backgroundColor = previousRootBackground
  if (previousBodyBackground !== null && body) body.style.backgroundColor = previousBodyBackground
  restoreDocumentScrollHeight()

  root.removeAttribute(OVERFLOW_STORAGE_KEY)
  root.removeAttribute(ROOT_OVERFLOW_X_STORAGE_KEY)
  root.removeAttribute(ROOT_OVERFLOW_Y_STORAGE_KEY)
  root.removeAttribute(BODY_OVERFLOW_X_STORAGE_KEY)
  root.removeAttribute(BODY_OVERFLOW_Y_STORAGE_KEY)
  root.removeAttribute(ROOT_COLOR_SCHEME_STORAGE_KEY)
  root.removeAttribute(ROOT_BG_STORAGE_KEY)
  root.removeAttribute(BODY_BG_STORAGE_KEY)
  root.removeAttribute(ROOT_HEIGHT_STORAGE_KEY)
  root.removeAttribute(BODY_HEIGHT_STORAGE_KEY)
}

function clearTypographyVariables(container: HTMLElement) {
  for (const variable of Object.keys(UI_TEXT_SIZES)) {
    container.style.removeProperty(variable)
  }
  for (const variable of Object.keys(UI_TEXT_LINE_HEIGHTS)) {
    container.style.removeProperty(variable)
  }
  container.style.removeProperty('--xb-content-font-size')
  container.removeAttribute('data-xb-ui-font-size')
}

function applyTypographyVariables(
  container: HTMLElement,
  uiFontSize: UiFontSize,
  contentFontSize: ContentFontSize,
) {
  const offset = uiFontSize - DEFAULT_UI_FONT_SIZE

  for (const [variable, defaultSize] of Object.entries(UI_TEXT_SIZES)) {
    container.style.setProperty(variable, `${Math.max(11, defaultSize + offset)}px`)
  }
  for (const [variable, lineHeight] of Object.entries(UI_TEXT_LINE_HEIGHTS)) {
    container.style.setProperty(variable, lineHeight)
  }

  container.style.setProperty('--xb-content-font-size', `${contentFontSize}px`)
  container.setAttribute('data-xb-ui-font-size', String(uiFontSize))
}

/** 仅清除应用模式写入的字族；勿动主题 CSS 变量（由 clearCustomThemeVariables 管理） */
function clearAppFontFamily(container: HTMLElement) {
  container.style.removeProperty('font-family')
}

/**
 * 应用模式：把用户字族写到 shadow 容器根，覆盖主题 --font-sans/--font-serif。
 * 正文字族仍只走 useFontSettings；UI/正文字号通过互相隔离的 CSS token 注入。
 * 须在主题变量注入之后调用，以保证用户设置优先。
 */
function applyAppFontFamily(
  container: HTMLElement,
  fontFamilyClass: Parameters<typeof resolveFontFamilyStack>[0],
  scope: 'content' | 'app',
) {
  if (scope !== 'app') {
    // 正文模式：只去掉我们写的 font-family，保留主题 --font-sans 等
    clearAppFontFamily(container)
    return
  }

  const stack = resolveFontFamilyStack(fontFamilyClass)
  // 直接设 font-family：覆盖未使用 font-sans 的默认继承
  container.style.setProperty('font-family', stack)
  // 同步 token：组件/主题里 var(--font-sans) / Tailwind font-sans 也吃到同一栈
  // 主题若写了 --font-*，此处覆盖（用户字体设置优先）
  container.style.setProperty('--font-sans', stack)
  container.style.setProperty('--font-serif', stack)

  if (isRemoteFont(fontFamilyClass)) {
    void loadFont(fontFamilyClass)
  }
}

export function bindShellState({
  container,
  appRoot,
  settingsStore,
  workspaceStore,
}: {
  container: HTMLElement
  appRoot: HTMLElement
  settingsStore: AppSettingsStore
  workspaceStore?: WorkspaceStore
}) {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  let lastUseDocumentScroll = (workspaceStore?.getState().auxiliaryColumns.length ?? 0) === 0

  const applyShellState = () => {
    const settings = settingsStore.getState()
    const isDark = resolveIsDarkMode(settings.appearance.theme, mediaQuery.matches)
    const useDocumentScroll = (workspaceStore?.getState().auxiliaryColumns.length ?? 0) === 0
    lastUseDocumentScroll = useDocumentScroll

    container.classList.toggle('dark', isDark)
    container.style.colorScheme = isDark ? 'dark' : 'light'
    clearCustomThemeVariables(container)

    // Apply background color preset CSS variables
    const preset = isDark
      ? DARK_BG_PRESETS.find((p) => p.key === settings.appearance.darkModeBgColor)
      : LIGHT_BG_PRESETS.find((p) => p.key === settings.appearance.lightModeBgColor)

    let resolvedBackgroundColor = ''
    if (preset) {
      container.style.setProperty('--background', preset.background)
      container.style.setProperty('--card', preset.card)
      resolvedBackgroundColor = preset.background
    }

    const customThemeCss = isDark
      ? settings.themes.customThemeDarkCss
      : settings.themes.customThemeLightCss
    if (customThemeCss.trim()) {
      const variables = parseCustomThemeVariables(customThemeCss)
      for (const [name, value] of Object.entries(variables)) {
        container.style.setProperty(name, value)
      }
      if (variables['--background']) {
        resolvedBackgroundColor = variables['--background']
      }
    }

    // 用户字体设置优先于主题 --font-*（在主题变量之后写入）
    applyAppFontFamily(
      container,
      settings.appearance.fontFamilyClass,
      settings.appearance.fontApplyScope,
    )
    applyTypographyVariables(
      container,
      settings.appearance.uiFontSize,
      settings.appearance.contentFontSize,
    )

    // When route is unsupported, release the host page and hide xb UI
    // so Weibo's native UI is visible and functional.
    if (!isRouteSupported()) {
      container.style.display = 'none'
      restoreDocumentTakeoverStyles()
      clearPageTakeover(appRoot)
      return
    }

    // Route is supported — make sure xb container is visible
    container.style.removeProperty('display')

    if (settings.appearance.rewriteEnabled) {
      applyDocumentTakeoverStyles({
        useDocumentScroll,
        isDark,
        backgroundColor: resolvedBackgroundColor,
      })
      applyPageTakeover(appRoot)
      return
    }

    restoreDocumentTakeoverStyles()
    clearPageTakeover(appRoot)
  }

  const unsubscribe = settingsStore.subscribe(applyShellState)
  const unsubscribeWorkspace = workspaceStore?.subscribe((state) => {
    const nextUseDocumentScroll = state.auxiliaryColumns.length === 0
    if (nextUseDocumentScroll !== lastUseDocumentScroll) {
      lastUseDocumentScroll = nextUseDocumentScroll
      applyShellState()
    }
  })
  const onSystemThemeChange = () => applyShellState()

  // Re-evaluate shell state when URL changes (SPA navigation)
  const onUrlChange = () => applyShellState()
  window.addEventListener('popstate', onUrlChange)

  // The page-context history bridge may already own these methods. Call through
  // the current implementation, then re-apply shell state only when the URL moves.
  const originalPushState = history.pushState
  const originalReplaceState = history.replaceState

  history.pushState = function (...args: Parameters<typeof history.pushState>) {
    const before = window.location.href
    const result = originalPushState.apply(history, args)
    if (window.location.href !== before) onUrlChange()
    return result
  }
  history.replaceState = function (...args: Parameters<typeof history.replaceState>) {
    const before = window.location.href
    const result = originalReplaceState.apply(history, args)
    if (window.location.href !== before) onUrlChange()
    return result
  }

  applyShellState()
  markWeiboPageReady()
  mediaQuery.addEventListener('change', onSystemThemeChange)

  return () => {
    unsubscribe()
    unsubscribeWorkspace?.()
    window.removeEventListener('popstate', onUrlChange)
    mediaQuery.removeEventListener('change', onSystemThemeChange)
    history.pushState = originalPushState
    history.replaceState = originalReplaceState
    container.classList.remove('dark')
    container.style.removeProperty('color-scheme')
    clearCustomThemeVariables(container)
    clearAppFontFamily(container)
    clearTypographyVariables(container)
    // 应用模式可能额外写过 --font-sans/--font-serif（在主题变量名之外的覆盖）
    container.style.removeProperty('--font-sans')
    container.style.removeProperty('--font-serif')
    container.style.removeProperty('display')
    restoreDocumentTakeoverStyles()
    clearPageTakeover(appRoot)
  }
}
