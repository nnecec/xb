import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useAppSettings } from '@/lib/app-settings-store'
import { searchQueryOptions } from '@/lib/weibo/data/weibo-data'

export function SearchPalette({ showLabel = true }: { showLabel?: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const xbTopicPage = useAppSettings((state) => state.features.xbTopicPage)
  const result = useQuery(searchQueryOptions(debouncedQuery))

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => clearTimeout(timeout)
  }, [query])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const go = (path: string) => {
    setOpen(false)
    if (/^https?:\/\//i.test(path)) window.open(path, '_blank', 'noopener,noreferrer')
    else navigate(path)
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className={showLabel ? 'w-full justify-start pl-2 font-medium' : undefined}
        size={showLabel ? 'default' : 'icon'}
        aria-label="搜索"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Meta+K Control+K"
      >
        <Search />
        {showLabel ? (
          <>
            <span>搜索</span>
            <kbd className="text-muted-foreground ml-auto text-xs">⌘K</kbd>
          </>
        ) : null}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[15%] translate-y-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>搜索微博用户和话题</DialogTitle>
            <DialogDescription>输入关键词，查看相关用户和话题</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <Search className="text-muted-foreground size-5 shrink-0" />
            <Input
              autoFocus
              aria-label="搜索用户或话题"
              placeholder="搜索用户或话题…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="border-none shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="max-h-[60vh] overflow-y-auto px-2 py-2">
            {!debouncedQuery ? (
              <p className="text-muted-foreground py-8 text-center text-sm">
                输入关键词搜索用户或话题
              </p>
            ) : result.isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : result.isError ? (
              <p className="text-muted-foreground py-8 text-center text-sm">搜索失败，请稍后重试</p>
            ) : (
              <>
                {(result.data?.users.length ?? 0) > 0 ? (
                  <section className="py-2">
                    <h2 className="text-muted-foreground px-2 pb-1 text-xs">用户</h2>
                    {result.data?.users.map((user) => {
                      const name = user.name || user.screen_name
                      const id = user.idstr || user.uid
                      return (
                        <button
                          key={id}
                          type="button"
                          className="hover:bg-accent/70 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left"
                          onClick={() => go('/n/' + encodeURIComponent(user.screen_name || id))}
                        >
                          <Avatar className="size-9">
                            <AvatarImage
                              src={user.avatar_large || user.profile_image_url}
                              alt={name}
                            />
                            <AvatarFallback>{name?.slice(0, 1) || '?'}</AvatarFallback>
                          </Avatar>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{name}</span>
                            <span className="text-muted-foreground block truncate text-xs">
                              @{user.screen_name || id}
                              {user.followers_count_str
                                ? ' · ' + user.followers_count_str + ' 粉丝'
                                : ''}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </section>
                ) : null}
                {(result.data?.hotQueries.length ?? 0) > 0 ? (
                  <section className="py-2">
                    <h2 className="text-muted-foreground px-2 pb-1 text-xs">话题</h2>
                    {result.data?.hotQueries.map((item, index) => (
                      <button
                        key={item.suggestion + '-' + index}
                        type="button"
                        className="hover:bg-accent/70 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm"
                        onClick={() =>
                          go(
                            xbTopicPage
                              ? '/topic?q=' + encodeURIComponent(item.suggestion)
                              : 'https://s.weibo.com/weibo?q=' +
                                  encodeURIComponent(item.suggestion),
                          )
                        }
                      >
                        <span className="text-muted-foreground w-5 tabular-nums">{index + 1}</span>
                        {item.suggestion}
                      </button>
                    ))}
                  </section>
                ) : null}
                {!result.data?.hotQueries.length && !result.data?.users.length ? (
                  <p className="text-muted-foreground py-8 text-center text-sm">没有找到相关结果</p>
                ) : null}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
