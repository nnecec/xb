import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_APP_SETTINGS, normalizeAppSettings } from '@/lib/app-settings'
import {
  parseAppSettingsJson,
  saveSettingsJsonFile,
  serializeAppSettings,
  SETTINGS_BACKUP_FILENAME,
} from '@/lib/settings-backup'

describe('settings backup', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('serializes all settings groups as formatted JSON', () => {
    const enabled = {
      ...DEFAULT_APP_SETTINGS,
      appearance: { ...DEFAULT_APP_SETTINGS.appearance, theme: 'dark' as const },
      feed: { ...DEFAULT_APP_SETTINGS.feed, browsingHistoryLimit: 500 as const },
    }

    const parsed = JSON.parse(serializeAppSettings(enabled)) as Record<string, unknown>

    expect(parsed).toMatchObject({
      appearance: { theme: 'dark' },
      feed: { browsingHistoryLimit: 500 },
    })
    expect(Object.keys(parsed)).toEqual([
      'appearance',
      'navigation',
      'feed',
      'imageGen',
      'home',
      'features',
      'media',
      'themes',
    ])
  })

  it('parses exported JSON and fills missing fields with defaults', () => {
    const imported = parseAppSettingsJson(JSON.stringify({ feed: { browsingHistoryLimit: 500 } }))

    expect(imported).toEqual(normalizeAppSettings({ feed: { browsingHistoryLimit: 500 } }))
    expect(imported?.feed.browsingHistoryLimit).toBe(500)
  })

  it('rejects invalid JSON and JSON without settings groups', () => {
    expect(parseAppSettingsJson('not json')).toBeNull()
    expect(parseAppSettingsJson('[]')).toBeNull()
    expect(parseAppSettingsJson('{"foo":1}')).toBeNull()
  })

  it('saves through the file picker with the default filename', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    const close = vi.fn().mockResolvedValue(undefined)
    const createWritable = vi.fn().mockResolvedValue({ write, close })
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable })
    vi.stubGlobal('showSaveFilePicker', showSaveFilePicker)

    const result = await saveSettingsJsonFile('{"a":1}')

    expect(result).toBe('saved')
    expect(showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: SETTINGS_BACKUP_FILENAME }),
    )
    expect(write).toHaveBeenCalledWith('{"a":1}')
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('reports cancellation without falling back to download', async () => {
    const showSaveFilePicker = vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError'))
    vi.stubGlobal('showSaveFilePicker', showSaveFilePicker)

    await expect(saveSettingsJsonFile('{}')).resolves.toBe('cancelled')
  })

  it('mounts the fallback download link before clicking and cleans it up', async () => {
    vi.stubGlobal('showSaveFilePicker', undefined)
    vi.useFakeTimers()
    // jsdom 未实现 URL.createObjectURL，这里用固定地址模拟
    const createObjectURL = vi.fn(() => 'blob:test-url')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    let connectedOnClick = false
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      connectedOnClick = this.isConnected
    })

    await expect(saveSettingsJsonFile('{}', 'test.json')).resolves.toBe('saved')

    // 点击时链接必须已挂载到 body，点击后立即移除
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(connectedOnClick).toBe(true)
    expect(document.body.querySelector('a[download="test.json"]')).toBeNull()
    // URL 释放延迟到下一轮事件循环，避免下载被取消
    expect(revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-url')
  })
})
