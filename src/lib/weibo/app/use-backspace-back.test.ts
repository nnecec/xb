import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useBackspaceBack } from '@/lib/weibo/app/use-backspace-back'

// 派发可冒泡、可取消且带 composed 的 keydown 事件，模拟 shadow DOM 场景
function dispatchKeyDown(target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: 'Backspace',
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  })
  target.dispatchEvent(event)
  return event
}

describe('useBackspaceBack', () => {
  afterEach(() => {
    cleanup()
    document.body.innerHTML = ''
  })

  // 正常按 Backspace 应触发返回并阻止默认行为
  it('calls onBack and prevents default on Backspace', () => {
    const onBack = vi.fn()
    renderHook(() => useBackspaceBack(onBack))

    const event = dispatchKeyDown(window)

    expect(onBack).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  // 其他按键、修饰键、长按、输入法组合以及已被处理的事件都应忽略
  it('ignores other keys, modifiers, repeats and composing events', () => {
    const onBack = vi.fn()
    renderHook(() => useBackspaceBack(onBack))

    dispatchKeyDown(window, { key: 'Enter' })
    dispatchKeyDown(window, { ctrlKey: true })
    dispatchKeyDown(window, { metaKey: true })
    dispatchKeyDown(window, { altKey: true })
    dispatchKeyDown(window, { shiftKey: true })
    dispatchKeyDown(window, { repeat: true })
    dispatchKeyDown(window, { isComposing: true })
    const prevented = new KeyboardEvent('keydown', {
      key: 'Backspace',
      bubbles: true,
      cancelable: true,
    })
    prevented.preventDefault()
    window.dispatchEvent(prevented)

    expect(onBack).not.toHaveBeenCalled()
  })

  // 输入框、文本域和 contenteditable 内不应触发返回
  it('ignores editable targets', () => {
    const onBack = vi.fn()
    renderHook(() => useBackspaceBack(onBack))

    const input = document.createElement('input')
    document.body.append(input)
    dispatchKeyDown(input)

    const textarea = document.createElement('textarea')
    document.body.append(textarea)
    dispatchKeyDown(textarea)

    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const child = document.createElement('span')
    editable.append(child)
    document.body.append(editable)
    dispatchKeyDown(child)

    expect(onBack).not.toHaveBeenCalled()
  })

  // 禁用时不注册监听，也不调用回调
  it('does nothing when disabled', () => {
    const onBack = vi.fn()
    renderHook(() => useBackspaceBack(onBack, false))

    dispatchKeyDown(window)

    expect(onBack).not.toHaveBeenCalled()
  })

  // 回调变化后应调用最新的 onBack
  it('always calls the latest onBack callback', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(({ onBack }) => useBackspaceBack(onBack), {
      initialProps: { onBack: first },
    })

    rerender({ onBack: second })
    dispatchKeyDown(window)

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})
