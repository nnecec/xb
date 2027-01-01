import { useInfiniteQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CommentList } from '@/lib/weibo/components/comment-list'
import { PageEmptyState, PageErrorState } from '@/lib/weibo/components/page-state'
import { flattenInfiniteItems, statusRepostsInfiniteOptions } from '@/lib/weibo/data/weibo-data'

export function RepostsDialog({
  statusId,
  open,
  surface = 'detail',
  onOpenChange,
}: {
  statusId: string
  open: boolean
  surface?: 'feed' | 'detail'
  onOpenChange: (open: boolean) => void
}) {
  const query = useInfiniteQuery({
    ...statusRepostsInfiniteOptions(statusId, surface),
    enabled: open && statusId !== '',
  })
  const reposts = flattenInfiniteItems(query.data?.pages)
  const total = query.data?.pages[0]?.total ?? reposts.length
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>转发详情</DialogTitle>
          <DialogDescription>共 {total} 条转发</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {query.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="text-muted-foreground size-6 animate-spin" />
            </div>
          ) : query.error instanceof Error ? (
            <PageErrorState description={query.error.message} />
          ) : reposts.length === 0 ? (
            <PageEmptyState label="暂无转发" />
          ) : (
            <CommentList comments={reposts} emptyLabel="暂无转发" rootStatusId={statusId} />
          )}
          {query.isFetchingNextPage ? (
            <div className="flex justify-center py-4">
              <Loader2 className="text-muted-foreground size-4 animate-spin" />
            </div>
          ) : null}
        </div>
        {query.hasNextPage ? (
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? '加载中…' : '加载更多转发'}
          </Button>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
