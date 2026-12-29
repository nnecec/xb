import { useEffect, useRef } from 'react'

const EDITABLE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

// 可编辑元素内保留 Backspace 的原生删除行为
function isEditableElement(element: HTMLElement): boolean {
  if (element.isContentEditable) return true
  if (EDITABLE_TAG_NAMES.has(element.tagName)) return true
  const contentEditable = element.getAttribute('contenteditable')
  return contentEditable !== null && contentEditable !== 'false'
}

// 通过事件路径判断，兼容 shadow DOM 内的输入框
function isEditableTarget(event: KeyboardEvent): boolean {
  for (const target of event.composedPath()) {
    if (target instanceof HTMLElement && isEditableElement(target)) return true
  }
  return false
}

// 监听全局 Backspace 并触发返回，仅在非输入、无修饰键、非长按/输入法组合时生效
export function useBackspaceBack(onBack: () => void, enabled = true) {
  const onBackRef = useRef(onBack)
  // 始终调用最新的回调，避免频繁重新绑定监听
  useEffect(() => {
    onBackRef.current = onBack
  })

  useEffect(() => {
    if (!enabled) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || event.repeat) return
      if (event.defaultPrevented || event.isComposing) return
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (isEditableTarget(event)) return
      event.preventDefault()
      onBackRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled])
}
