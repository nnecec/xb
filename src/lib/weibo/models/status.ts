import type { FeedAuthor, FeedEmoticon, FeedImage, FeedUrlEntity } from '@/lib/weibo/models/feed'
import type { FeedItem } from '@/lib/weibo/models/feed'

interface CommentPreviewItem {
  id: string
  text: string
  author: FeedAuthor
  emoticons?: Record<string, FeedEmoticon>
  urlEntities?: FeedUrlEntity[]
  topicEntities?: Array<{ title: string; url: string }>
  images: FeedImage[]
}

export interface CommentFilterOption {
  param: string
  title: string
  isDefault: number
}

export interface CommentItem {
  id: string
  text: string
  createdAtLabel: string
  author: FeedAuthor
  likeCount: number
  liked?: boolean
  source?: string
  emoticons?: Record<string, FeedEmoticon>
  urlEntities?: FeedUrlEntity[]
  topicEntities?: Array<{ title: string; url: string }>
  images: FeedImage[]
  replyComment: CommentPreviewItem | null
  comments: CommentItem[]
  moreInfoText?: string
  retweetedStatus?: FeedItem | null
}

export interface StatusCommentsPage {
  items: CommentItem[]
  nextCursor: string | null
  filterGroup?: CommentFilterOption[]
  total?: number
}

export interface StatusRepostsPage {
  items: CommentItem[]
  nextCursor: string | null
  total?: number
}

export interface StatusDetail {
  status: FeedItem
}
