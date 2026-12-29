import { normalizeAppSettings, type AppSettings } from '@/lib/app-settings'

export const SETTINGS_BACKUP_FILENAME = 'xb自定义设置.json'

const APP_SETTINGS_GROUP_KEYS = [
  'appearance',
  'navigation',
  'feed',
  'imageGen',
  'home',
  'features',
  'media',
  'themes',
] as const

interface SaveFilePickerOptions {
  suggestedName?: string
  types?: { description?: string; accept: Record<string, string[]> }[]
}

interface WritableFileStream {
  write: (data: string | Blob) => Promise<void>
  close: () => Promise<void>
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<WritableFileStream>
}

type ShowSaveFilePicker = (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandleLike>

export type SaveSettingsFileResult = 'saved' | 'cancelled' | 'failed'

// 导出：仅保留设置分组，并格式化为带缩进的 JSON
export function serializeAppSettings(settings: AppSettings): string {
  return JSON.stringify(normalizeAppSettings(settings), null, 2)
}

// 导入：校验 JSON 结构并标准化为完整设置；无效文件返回 null
export function parseAppSettingsJson(text: string): AppSettings | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const record = parsed as Record<string, unknown>
  const hasSettingsGroup = APP_SETTINGS_GROUP_KEYS.some((key) => {
    const group = record[key]
    return typeof group === 'object' && group !== null && !Array.isArray(group)
  })
  if (!hasSettingsGroup) return null
  return normalizeAppSettings(parsed)
}

// 优先用系统保存对话框选择路径和文件名；不支持时回退为浏览器下载
export async function saveSettingsJsonFile(
  text: string,
  filename = SETTINGS_BACKUP_FILENAME,
): Promise<SaveSettingsFileResult> {
  const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePicker })
    .showSaveFilePicker
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: filename,
        types: [{ description: 'JSON 文件', accept: { 'application/json': ['.json'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(text)
      await writable.close()
      return 'saved'
    } catch (error) {
      // 用户关闭/取消保存对话框
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // 其他失败情况回退到下载方式
    }
  }

  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  // 先挂载到页面再点击，兼容 Firefox 等对未挂载节点不触发下载的浏览器
  link.style.display = 'none'
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    // 点击后立即移除，避免在页面残留隐藏节点
    link.remove()
  }
  // 延迟释放 URL，避免下载尚未开始就被回收导致下载失败
  setTimeout(() => URL.revokeObjectURL(url), 0)
  return 'saved'
}
