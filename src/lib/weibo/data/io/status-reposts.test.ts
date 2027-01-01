import { beforeEach, describe, expect, it, vi } from 'vitest'

import { loadStatusReposts } from '@/lib/weibo/data/io/status'
import { wbGet } from '@/lib/weibo/services/client'

vi.mock('@/lib/weibo/services/client', () => ({ wbGet: vi.fn() }))

describe('loadStatusReposts', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uses feed timeline parameters for feed lists', async () => {
    vi.mocked(wbGet).mockResolvedValue({ data: [], max_page: 1, next_cursor: 0 })
    await loadStatusReposts('5382156809406554', null, 'feed')
    expect(wbGet).toHaveBeenCalledWith('/ajax/statuses/repostTimeline', {
      id: '5382156809406554',
      page: 1,
      moduleID: 'feed',
      type: 'feed',
    })
  })

  it('uses count twenty and the requested page for detail lists', async () => {
    vi.mocked(wbGet).mockResolvedValue({ data: [], max_page: 1, next_cursor: 0 })
    await loadStatusReposts('5382156809406554', '2', 'detail')
    expect(wbGet).toHaveBeenCalledWith('/ajax/statuses/repostTimeline', {
      id: '5382156809406554',
      page: 2,
      moduleID: 'feed',
      count: 20,
    })
  })

  it('normalizes repost items and stops after a short page', async () => {
    vi.mocked(wbGet).mockResolvedValue({
      data: [
        {
          idstr: '9',
          text_raw: '#topic# repost text',
          created_at: '2026-12-01',
          user: { id: 2, screen_name: 'Alice' },
          topic_struct: [{ topic_title: 'topic' }],
        },
      ],
      max_page: 1,
      next_cursor: 0,
      total_number: 1,
    })
    const page = await loadStatusReposts('8')
    expect(page.items[0]?.author.name).toBe('Alice')
    expect(page.items[0]?.topicEntities).toEqual([{ title: 'topic', url: '/topic?q=topic' }])
    expect(page.nextCursor).toBeNull()
    expect(page.total).toBe(1)
  })
})
