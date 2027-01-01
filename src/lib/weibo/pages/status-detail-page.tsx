import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAppSettings } from '@/lib/app-settings-store'
import { useImmersiveHeaderClassName } from '@/lib/weibo/app/immersive-header'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { CommentBox } from '@/lib/weibo/components/comment-box'
import { CommentList } from '@/lib/weibo/components/comment-list'
import { PageErrorState, PageLoadingState } from '@/lib/weibo/components/page-state'
import { DetailStatusCard } from '@/lib/weibo/components/status-card'
import {
  flattenInfiniteItems,
  statusCommentsInfiniteOptions,
  statusRepostsInfiniteOptions,
  statusDetailQueryOptions,
} from '@/lib/weibo/data/weibo-data'
import { browsingHistoryStore } from '@/lib/weibo/hooks/use-browsing-history'
import type { CommentItem } from '@/lib/weibo/models/status'
import { formatWeiboCount } from '@/lib/weibo/utils/format-weibo-count'
import {
  ColumnToolbarDragRegion,
  ColumnToolbarMenuButton,
  isColumnToolbarControlTarget,
  useColumnControls,
} from '@/lib/weibo/workspace/column-controls'

function StatusCommentsSection({
  statusId,
  authorId,
  authorName,
  statusText,
  commentsCount,
  repostsCount,
}: {
  statusId: string
  authorId: string
  authorName: string
  statusText: string
  commentsCount: number
  repostsCount: number
}) {
  const [filter, setFilter] = useState<string | undefined>(undefined)
  const [searchParams] = useSearchParams()
  const [showReposts, setShowReposts] = useState(searchParams.get('tab') === 'reposts')
  const commentsQuery = useInfiniteQuery({
    ...statusCommentsInfiniteOptions(statusId, authorId, filter),
  })

  const comments = flattenInfiniteItems<CommentItem>(commentsQuery.data?.pages)
  const filterGroup = commentsQuery.data?.pages[0]?.filterGroup
  const selectedFilter = filterGroup?.find((item) => item.param === filter) ?? filterGroup?.[0]
  const errorMessage = commentsQuery.error instanceof Error ? commentsQuery.error.message : null

  return (
    <section className="border-t">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant={showReposts ? 'ghost' : 'secondary'}
                size="sm"
                onClick={() => setShowReposts(false)}
              >
                评论 {formatWeiboCount(commentsCount)}
              </Button>
              <Button
                type="button"
                variant={showReposts ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setShowReposts(true)}
              >
                转发 {formatWeiboCount(repostsCount)}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:justify-end">
          {!showReposts && filterGroup && filterGroup.length > 0 && selectedFilter ? (
            <Select value={selectedFilter.param} onValueChange={(value) => setFilter(value)}>
              <SelectTrigger size="sm" className="min-w-32 sm:min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {filterGroup.map((item) => (
                  <SelectItem key={item.param} value={item.param}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {!showReposts ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="刷新评论"
              data-column-control
              onPointerDown={(event) => event.stopPropagation()}
              onClick={async () => {
                await commentsQuery.refetch()
                toast.success('评论刷新成功')
              }}
              disabled={commentsQuery.isFetching}
            >
              <RefreshCWIcon
                className={`size-3 ${commentsQuery.isFetching ? 'animate-spin' : ''}`}
              />
            </Button>
          ) : null}
        </div>
      </div>

      {!showReposts ? (
        <div className="flex flex-col gap-4 p-4">
          <CommentBox
            target={{
              kind: 'status',
              mode: 'comment',
              statusId,
              targetCommentId: null,
              authorName,
              excerpt: statusText.trim().slice(0, 80),
            }}
            placeholder="写下你的评论"
          />

          <div className="pt-4">
            {commentsQuery.isLoading ? <PageLoadingState label="正在加载评论…" /> : null}
            {!commentsQuery.isLoading && errorMessage ? (
              <PageErrorState description={errorMessage} />
            ) : null}
            {!commentsQuery.isLoading && !errorMessage ? (
              <CommentList
                comments={comments}
                emptyLabel="此微博暂无评论"
                rootStatusId={statusId}
                authorUid={authorId}
              />
            ) : null}
          </div>

          {commentsQuery.hasNextPage ? (
            <Button
              variant="outline"
              className="w-full"
              static
              onClick={() => void commentsQuery.fetchNextPage()}
              disabled={commentsQuery.isFetchingNextPage}
            >
              {commentsQuery.isFetchingNextPage ? '加载中…' : '加载更多评论'}
            </Button>
          ) : null}
        </div>
      ) : (
        <StatusRepostsSection statusId={statusId} />
      )}
    </section>
  )
}

function StatusRepostsSection({ statusId }: { statusId: string }) {
  const query = useInfiniteQuery({ ...statusRepostsInfiniteOptions(statusId), enabled: true })
  const reposts = flattenInfiniteItems<CommentItem>(query.data?.pages)
  return (
    <div className="flex flex-col gap-4 p-4">
      {query.isLoading ? <PageLoadingState label="正在加载转发…" /> : null}
      {query.error instanceof Error ? <PageErrorState description={query.error.message} /> : null}
      {!query.isLoading && !query.error ? (
        <CommentList comments={reposts} emptyLabel="此微博暂无转发" rootStatusId={statusId} />
      ) : null}
      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="w-full"
          static
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? '加载中…' : '加载更多转发'}
        </Button>
      ) : null}
    </div>
  )
}

function StatusDetailTopBar({
  showStatusSummary,
  authorName,
  createdAtLabel,
  statusText,
  regionName,
  onBack,
  canGoBack,
}: {
  showStatusSummary: boolean
  authorName?: string
  createdAtLabel?: string
  statusText?: string
  source?: string
  regionName?: string
  onBack: () => void
  canGoBack: boolean
}) {
  const shouldReduceMotion = useReducedMotion()
  const columnControls = useColumnControls()
  const runtime = usePageRuntime()
  const headerClassName = useImmersiveHeaderClassName(
    'bg-background/85 border-border/45 sticky top-0 z-50 border-b backdrop-blur-lg',
  )
  const titleTransition = {
    duration: shouldReduceMotion ? 0.12 : 0.15,
    ease: [0.23, 1, 0.32, 1] as const,
  }

  return (
    <ColumnToolbarDragRegion>
      <div
        className={headerClassName}
        onClick={(event) => {
          if (isColumnToolbarControlTarget(event.target)) return
          runtime.scrollToTop()
        }}
      >
        <div className="relative flex min-h-16 items-center justify-between gap-3 px-3">
          <div className="flex min-w-0 items-center gap-2">
            {columnControls}
            {!columnControls && canGoBack ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="返回微博列表"
                data-column-control
                className="shrink-0"
                onClick={onBack}
              >
                <ArrowLeft />
              </Button>
            ) : null}
            <div className="relative min-w-0 flex-1 overflow-hidden">
              <AnimatePresence initial={false} mode="wait">
                {showStatusSummary ? (
                  <motion.div
                    key="status-summary"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={titleTransition}
                    className="min-w-0"
                  >
                    <h1 className="text-foreground truncate text-lg leading-6 font-semibold">
                      {authorName ?? '正文'}{' '}
                      <span className="text-muted-foreground space-x-1 text-xs">
                        {createdAtLabel && <span>{createdAtLabel}</span>}
                        {regionName && <span>{regionName}</span>}
                      </span>
                    </h1>
                    <p className="text-muted-foreground line-clamp-1 truncate text-xs">
                      {statusText ? statusText : '详情页'}
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="default-title"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={titleTransition}
                    className="min-w-0"
                  >
                    <h1 className="text-foreground truncate text-lg leading-6 font-semibold">
                      微博正文
                    </h1>
                    <p className="text-muted-foreground truncate text-xs">详情页</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          <ColumnToolbarMenuButton />
        </div>
      </div>
    </ColumnToolbarDragRegion>
  )
}

export function StatusDetailPage() {
  const runtime = usePageRuntime()
  const page = runtime.page
  const rewriteEnabled = useAppSettings((state) => state.appearance.rewriteEnabled)
  const statusArticleRef = useRef<HTMLElement | null>(null)

  const urlStatusId = page.kind === 'status' ? page.statusId : null
  const authorId = page.kind === 'status' ? page.authorId : null
  const resetScrollRef = useRef(runtime.resetScroll)
  useEffect(() => {
    resetScrollRef.current = runtime.resetScroll
  }, [runtime.resetScroll])

  useEffect(() => {
    resetScrollRef.current()
  }, [authorId, urlStatusId])
  const isEnabled = rewriteEnabled && page.kind === 'status'

  const detailQuery = useQuery({
    ...statusDetailQueryOptions(urlStatusId, isEnabled),
  })
  const detail = detailQuery.data
  const detailIdentity = detail?.status.id ?? null
  const [trackedDetailIdentity, setTrackedDetailIdentity] = useState(detailIdentity)
  const [articleHidden, setArticleHidden] = useState(false)
  if (detailIdentity !== trackedDetailIdentity) {
    setTrackedDetailIdentity(detailIdentity)
    setArticleHidden(false)
  }
  const showStatusSummary =
    Boolean(detail) && typeof IntersectionObserver !== 'undefined' && articleHidden

  useEffect(() => {
    if (detail) {
      browsingHistoryStore.getState().addEntry(detail.status)
    }
  }, [detail])

  useEffect(() => {
    const article = statusArticleRef.current
    if (!article || !detail || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        setArticleHidden(entries[0]?.isIntersecting === false)
      },
      { threshold: 0 },
    )

    observer.observe(article)
    return () => observer.disconnect()
  }, [detail])

  return (
    <div className="relative pb-8">
      <StatusDetailTopBar
        showStatusSummary={showStatusSummary}
        authorName={detail?.status.author.name}
        createdAtLabel={detail?.status.createdAtLabel}
        statusText={detail?.status.text}
        source={detail?.status.source}
        regionName={detail?.status.regionName}
        onBack={runtime.back}
        canGoBack={runtime.canGoBack}
      />

      {detailQuery.isLoading ? <PageLoadingState label="正在加载此微博…" /> : null}
      {detailQuery.error instanceof Error ? (
        <PageErrorState description={detailQuery.error.message} />
      ) : null}
      {detail ? (
        <div className="flex w-full flex-col">
          <article ref={statusArticleRef} className="relative">
            <DetailStatusCard status={detail.status} />
          </article>
          {authorId ? (
            <StatusCommentsSection
              statusId={detail.status.id}
              authorId={authorId}
              authorName={detail.status.author.name}
              statusText={detail.status.text}
              commentsCount={detail.status.stats.comments}
              repostsCount={detail.status.stats.reposts}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
