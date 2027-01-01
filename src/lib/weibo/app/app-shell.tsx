import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { toast } from 'sonner'

import type { HomeTab } from '@/lib/app-settings'
import { useAppSettings, useShallow } from '@/lib/app-settings-store'
import {
  AppShellContextProvider,
  type AppShellContextValue,
} from '@/lib/weibo/app/app-shell-context'
import { RewritePausedCard, ShellFrame } from '@/lib/weibo/app/app-shell-layout'
import {
  canGoBackInBrowserHistory,
  createBrowserPageRuntime,
  PageRuntimeProvider,
} from '@/lib/weibo/app/page-runtime'
import { AuthRequiredDialog } from '@/lib/weibo/components/auth-required-dialog'
import { CommentModal } from '@/lib/weibo/components/comment-modal'
import { ComposeDialog } from '@/lib/weibo/components/compose-dialog'
import { GenImageDialogProvider } from '@/lib/weibo/components/gen-image-dialog-context'
import { RepostsDialog } from '@/lib/weibo/components/reposts-dialog'
import { SettingsDialog } from '@/lib/weibo/components/settings-dialog'
import { type StatusCardHost, StatusCardHostProvider } from '@/lib/weibo/components/status-card'
import { followGroupsQueryOptions } from '@/lib/weibo/data/weibo-data'
import { composeTargetFromFeedItem, type ComposeTarget } from '@/lib/weibo/models/compose'
import { getDefaultFollowGroupForHomeTab } from '@/lib/weibo/models/explore-utils'
import type { FeedItem } from '@/lib/weibo/models/feed'
import { homeTimelinePathFromTab } from '@/lib/weibo/route/home-timeline-path'
import { useWeiboPage } from '@/lib/weibo/route/use-weibo-page'
import { onUnauthorized } from '@/lib/weibo/services/auth-events'
import { ColumnPickerDialog } from '@/lib/weibo/workspace/column-picker-dialog'
import { useWorkspace } from '@/lib/weibo/workspace/workspace-store'

const GenImageDialog = lazy(() =>
  import('@/lib/weibo/components/gen-image-dialog').then((m) => ({ default: m.GenImageDialog })),
)

interface MainScrollRoot {
  node: HTMLDivElement | null
  current: HTMLDivElement | null
}

function createMainScrollRoot(): MainScrollRoot {
  const root: MainScrollRoot = {
    node: null,
    get current() {
      return root.node
    },
    set current(value: HTMLDivElement | null) {
      root.node = value
    },
  }
  return root
}

function readMainScrollRoot(root: MainScrollRoot) {
  return root.node
}

export function AppShell() {
  const navigate = useNavigate()
  const page = useWeiboPage()
  const queryClient = useQueryClient()

  const { theme, rewriteEnabled, updateSettings } = useAppSettings(
    useShallow((state) => ({
      theme: state.appearance.theme,
      rewriteEnabled: state.appearance.rewriteEnabled,
      updateSettings: state.updateSettings,
    })),
  )
  const [composeTarget, setComposeTarget] = useState<ComposeTarget | null>(null)
  const [repostsStatus, setRepostsStatus] = useState<FeedItem | null>(null)
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [columnPickerOpen, setColumnPickerOpen] = useState(false)
  const [mainRef] = useState(createMainScrollRoot)
  const homeTabNavigationRequestRef = useRef(0)
  const auxiliaryColumns = useWorkspace((state) => state.auxiliaryColumns)
  const removeColumn = useWorkspace((state) => state.removeColumn)
  const moveColumn = useWorkspace((state) => state.moveColumn)
  const focusColumn = useWorkspace((state) => state.focusColumn)
  const focusedColumnId = useWorkspace((state) => state.focusedColumnId)
  const canvasScrollLeft = useWorkspace((state) => state.canvasScrollLeft)
  const setCanvasScrollLeft = useWorkspace((state) => state.setCanvasScrollLeft)
  const setColumnWidth = useWorkspace((state) => state.setColumnWidth)

  const persistWorkspaceChange = useCallback((change: Promise<unknown>) => {
    void change.catch(() => toast.error('无法保存多列工作区配置'))
  }, [])
  const handleCanvasScrollLeftChange = useCallback(
    (scrollLeft: number) => {
      persistWorkspaceChange(setCanvasScrollLeft(scrollLeft))
    },
    [persistWorkspaceChange, setCanvasScrollLeft],
  )

  useEffect(() => onUnauthorized(() => setAuthDialogOpen(true)), [])

  const useDocumentScroll = auxiliaryColumns.length === 0

  const pageRuntime = useMemo(
    () =>
      createBrowserPageRuntime({
        page,
        navigate,
        getScrollRoot: () => (useDocumentScroll ? null : readMainScrollRoot(mainRef)),
        canGoBack: canGoBackInBrowserHistory() && page.kind !== 'home',
      }),
    [mainRef, navigate, page, useDocumentScroll],
  )

  const refreshTimeline = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['weibo', 'timeline'] })
  }, [queryClient])

  const onHomeTabChange = useCallback(
    (tab: HomeTab) => {
      const requestId = ++homeTabNavigationRequestRef.current
      if (tab === 'special-follow' || tab === 'friend-circle') {
        void updateSettings({
          home: { homeTab: tab, homeGroupId: null },
        })
        void queryClient
          .ensureQueryData(followGroupsQueryOptions)
          .then((groups) => {
            if (requestId === homeTabNavigationRequestRef.current) {
              const group = getDefaultFollowGroupForHomeTab(groups.defaultGroups, tab)
              void updateSettings({
                home: { homeTab: tab, homeGroupId: group?.gid ?? null },
              })
              navigate(group ? `/mygroups?gid=${group.gid}` : '/mygroups')
            }
          })
          .catch(() => {
            if (requestId === homeTabNavigationRequestRef.current) {
              void updateSettings({
                home: { homeTab: tab, homeGroupId: null },
              })
              navigate(homeTimelinePathFromTab(tab))
            }
          })
        return
      }

      void updateSettings({
        home: { homeTab: tab, homeGroupId: null },
      })
      navigate(homeTimelinePathFromTab(tab))
    },
    [navigate, queryClient, updateSettings],
  )

  const onFollowGroupChange = useCallback(
    (gid: string | null) => {
      ++homeTabNavigationRequestRef.current
      void updateSettings({
        home: { homeTab: 'following', homeGroupId: gid },
      })
      if (gid) {
        navigate('/mygroups?gid=' + gid)
      } else {
        navigate('/mygroups')
      }
    },
    [navigate, updateSettings],
  )

  const context: AppShellContextValue = useMemo(
    () => ({
      composeTarget,
      setComposeTarget,
      viewingProfileUserId,
      onProfileUserIdChange: setViewingProfileUserId,
      onHomeTabChange,
      refreshTimeline,
      onFollowGroupChange,
    }),
    [composeTarget, viewingProfileUserId, onHomeTabChange, refreshTimeline, onFollowGroupChange],
  )

  const composeModal = (
    <CommentModal
      open={composeTarget !== null}
      target={composeTarget}
      onOpenChange={(open) => {
        if (!open) {
          setComposeTarget(null)
        }
      }}
    />
  )

  const statusCardHost = useMemo<StatusCardHost>(
    () => ({
      openStatus: pageRuntime.openStatus,
      composeStatus: (status, mode) => setComposeTarget(composeTargetFromFeedItem(status, mode)),
      viewReposts: setRepostsStatus,
    }),
    [pageRuntime],
  )

  if (!rewriteEnabled) {
    return (
      <>
        <RewritePausedCard
          onResume={() =>
            void updateSettings({
              appearance: { rewriteEnabled: true },
            })
          }
        />
        {composeModal}
        <ComposeDialog open={composeOpen} onOpenChange={setComposeOpen} />
      </>
    )
  }

  // When route is unsupported, shell-state hides the xb container and
  // restores Weibo's native UI. Skip rendering the shell frame here.
  if (page.kind === 'unsupported') {
    return null
  }

  return (
    <GenImageDialogProvider>
      <AppShellContextProvider value={context}>
        <StatusCardHostProvider host={statusCardHost}>
          <ShellFrame
            pageKind={page.kind}
            viewingProfileUserId={viewingProfileUserId}
            rewriteEnabled={rewriteEnabled}
            theme={theme}
            onRewriteEnabledChange={(enabled: boolean) => {
              void updateSettings({
                appearance: { rewriteEnabled: enabled },
              })
              if (!enabled) {
                window.location.reload()
              }
            }}
            onThemeChange={(nextTheme: typeof theme) =>
              void updateSettings({
                appearance: { theme: nextTheme },
              })
            }
            onSettingsOpen={() => setSettingsOpen(true)}
            onComposeOpen={() => setComposeOpen(true)}
            onSidebarCollapsedChange={(collapsed) =>
              void updateSettings({
                navigation: { sidebarCollapsed: collapsed },
              })
            }
            auxiliaryColumns={auxiliaryColumns}
            onColumnPickerOpen={() => setColumnPickerOpen(true)}
            onRemoveAuxiliaryColumn={(columnId) => persistWorkspaceChange(removeColumn(columnId))}
            onMoveAuxiliaryColumn={(columnId, targetIndex) => moveColumn(columnId, targetIndex)}
            onWidthAuxiliaryColumn={(columnId, width) => setColumnWidth(columnId, width)}
            onMainWidthChange={(width) =>
              updateSettings({
                navigation: { columnWidth: 'custom', customColumnWidth: width },
              })
            }
            onFocusAuxiliaryColumn={(columnId) => persistWorkspaceChange(focusColumn(columnId))}
            focusedColumnId={focusedColumnId}
            canvasScrollLeft={canvasScrollLeft}
            onCanvasScrollLeftChange={handleCanvasScrollLeftChange}
            mainRef={mainRef}
          >
            <PageRuntimeProvider runtime={pageRuntime}>
              <Outlet />
            </PageRuntimeProvider>
            {composeModal}
            <ComposeDialog open={composeOpen} onOpenChange={setComposeOpen} />
            <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
            <RepostsDialog
              statusId={repostsStatus?.id ?? ''}
              open={repostsStatus !== null}
              surface="feed"
              onOpenChange={(open) => {
                if (!open) setRepostsStatus(null)
              }}
            />
            <Suspense fallback={null}>
              <GenImageDialog />
            </Suspense>
            <AuthRequiredDialog
              open={authDialogOpen}
              onLogin={async () => {
                await updateSettings({
                  appearance: { rewriteEnabled: false },
                })
                window.location.assign('https://weibo.com/newlogin')
              }}
            />
          </ShellFrame>
          <ColumnPickerDialog
            open={columnPickerOpen}
            onOpenChange={setColumnPickerOpen}
            primaryPage={page}
          />
        </StatusCardHostProvider>
      </AppShellContextProvider>
    </GenImageDialogProvider>
  )
}
