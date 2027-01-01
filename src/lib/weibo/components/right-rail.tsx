import { HotSearchCard } from '@/lib/weibo/components/hotsearch-list'
import { SuperTopicCard } from '@/lib/weibo/components/super-topic-card'

export function RightRail() {
  return (
    <div className="flex h-full w-full flex-col justify-between py-4">
      <div className="flex flex-col gap-3">
        <HotSearchCard className="p-2" />
        <SuperTopicCard className="p-2" />
      </div>
    </div>
  )
}
