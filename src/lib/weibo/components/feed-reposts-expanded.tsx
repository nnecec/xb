import { useQuery } from '@tanstack/react-query'
import { ChevronUp, Repeat2 } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { CommentBox } from '@/lib/weibo/components/comment-box'
import { CommentList } from '@/lib/weibo/components/comment-list'
import { PageLoadingState } from '@/lib/weibo/components/page-state'
import { feedStatusRepostsQueryOptions } from '@/lib/weibo/data/weibo-data'
import { composeTargetFromFeedItem } from '@/lib/weibo/models/compose'
import type { FeedItem } from '@/lib/weibo/models/feed'
import type { CommentItem } from '@/lib/weibo/models/status'

export function FeedRepostsExpanded({
  id,
  item,
  onCollapse,
}: {
  id?: string
  item: FeedItem
  onCollapse?: () => void
}) {
  const repostsQuery = useQuery(feedStatusRepostsQueryOptions(item.id))
  const reposts = repostsQuery.data?.items ?? []
  const total = repostsQuery.data?.total ?? item.stats.reposts
  return (
    <div
      id={id}
      className="flex cursor-default flex-col gap-3 border-t px-4 pt-3"
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      <CommentBox
        target={composeTargetFromFeedItem(item, 'repost')}
        placeholder="补充转发内容"
        compact
      />
      {repostsQuery.isLoading ? (
        <PageLoadingState label="正在加载转发…" />
      ) : reposts.length > 0 ? (
        <>
          <CommentList
            comments={reposts as CommentItem[]}
            emptyLabel="暂无转发"
            rootStatusId={item.id}
          />
          <div className="flex gap-2">
            <Link to={`/${item.author.id}/${item.mblogId}?tab=reposts`} className="flex-1">
              <Button type="button" variant="ghost" className="w-full">
                <Repeat2 data-icon="inline-start" />
                查看全部 {total} 条转发
              </Button>
            </Link>
            {onCollapse ? (
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground"
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  onCollapse()
                }}
              >
                <ChevronUp data-icon="inline-start" />
                收起转发
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <p className="text-muted-foreground px-2 text-center text-xs">还没有转发</p>
          {onCollapse ? (
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground self-end"
              onClick={onCollapse}
            >
              <ChevronUp data-icon="inline-start" />
              收起转发
            </Button>
          ) : null}
        </>
      )}
    </div>
  )
}
