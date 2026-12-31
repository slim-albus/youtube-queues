import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react"
import { ListVideo, Plus, Search } from "lucide-react"

import "./style.css"

import { ContextMenu } from "./components/ContextMenu"
import { Fab } from "./components/Fab"
import { Header } from "./components/Header"
import { QueueItem, QueueSortMode } from "./components/QueueItem"
import { SavedQueuesSection } from "./components/SavedQueuesSection"
import { SettingsForm } from "./components/SettingsForm"
import { UngroupedTabsSection } from "./components/UngroupedTabsSection"
import { useAutoScroll } from "./hooks/useAutoScroll"
import { useQueuesData } from "./hooks/useQueuesData"
import { useTheme } from "./hooks/useTheme"
import { useToast } from "./hooks/useToast"
import { bookmarkQueue, bookmarkTab } from "./lib/bookmarks"
import { extractPlaylistId } from "./lib/playlist"
import {
  deleteSavedQueue,
  exportQueueAsMarkdown,
  getSavedQueues,
  SavedQueue,
  saveQueueToStorage
} from "./lib/saved-queues"
import {
  applyThemeClass,
  AppSettings,
  defaultSettings,
  getSettings,
  updateSettings
} from "./lib/settings"
import { Queue, StatusFilter, Tab, TabGroup } from "./lib/types"
import { cleanVideoTitle, cn, extractVideoId } from "./lib/utils"
import { YouTubeIcon } from "./components/YouTubeIcon"

function SidePanel() {
  const [view, setView] = useState<"queues" | "settings">("queues")
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [savedFlash, setSavedFlash] = useState(false)
  const [restored, setRestored] = useState(false)
  const savedFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [savedQueues, setSavedQueues] = useState<SavedQueue[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")

  const [editingGroupId, setEditingGroupId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [isCreatingQueue, setIsCreatingQueue] = useState(false)
  const [newQueueName, setNewQueueName] = useState("")

  // Rock-solid HTML5 DnD state (zero layout shift during drag)
  const [draggedTab, setDraggedTab] = useState<Tab | null>(null)
  const [dragOverTabId, setDragOverTabId] = useState<number | null>(null)
  const [dragOverTabGroupId, setDragOverTabGroupId] = useState<number | null>(
    null
  )
  const [dragTabPosition, setDragTabPosition] = useState<"before" | "after">(
    "after"
  )

  const [draggedQueueId, setDraggedQueueId] = useState<number | null>(null)
  const [dragOverQueueId, setDragOverQueueId] = useState<number | null>(null)
  const [dragQueuePosition, setDragQueuePosition] = useState<
    "before" | "after"
  >("after")

  const dragRafRef = useRef<number | null>(null)
  const draggedTabRef = useRef<Tab | null>(null)
  const dragOverTabIdRef = useRef<number | null>(null)
  const dragOverTabGroupIdRef = useRef<number | null>(null)
  const dragTabPositionRef = useRef<"before" | "after">("after")
  const draggedQueueIdRef = useRef<number | null>(null)
  const dragOverQueueIdRef = useRef<number | null>(null)
  const dragQueuePositionRef = useRef<"before" | "after">("after")

  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    tab: Tab
  } | null>(null)

  const scrollContainerRef = useRef<HTMLElement>(null)
  const [scrollDirection, setScrollDirection] = useState<"up" | "down" | null>(
    null
  )

  const { toast, showToast, dismissToast } = useToast()
  const isDark = useTheme(settings.theme)
  const {
    queues,
    ungroupedTabs,
    windows,
    activeTabId,
    totalTabs,
    loadedTabs,
    collapsedGroupIds,
    setCollapsedGroupIds,
    tabMemoryMap,
    pageImageMap,
    videoTitleMap,
    videoMetaMap,
    watchProgressMap,
    playbackStateMap,
    fetchTabDetails,
    fetchVideoMeta,
    setTabPlaying,
    loadData
  } = useQueuesData()

  const clearDragState = useCallback(() => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current)
      dragRafRef.current = null
    }
    draggedTabRef.current = null
    dragOverTabIdRef.current = null
    dragOverTabGroupIdRef.current = null
    draggedQueueIdRef.current = null
    dragOverQueueIdRef.current = null
    setDraggedTab(null)
    setDragOverTabId(null)
    setDragOverTabGroupId(null)
    setDraggedQueueId(null)
    setDragOverQueueId(null)
  }, [])

  // Keep fresh refs so callbacks passed to memoized children stay referentially stable
  const queuesRef = useRef(queues)
  queuesRef.current = queues
  const ungroupedTabsRef = useRef(ungroupedTabs)
  ungroupedTabsRef.current = ungroupedTabs
  const videoMetaMapRef = useRef(videoMetaMap)
  videoMetaMapRef.current = videoMetaMap
  const windowsRef = useRef(windows)
  windowsRef.current = windows
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const collapsedGroupIdsRef = useRef(collapsedGroupIds)
  collapsedGroupIdsRef.current = collapsedGroupIds
  const activeTabIdRef = useRef(activeTabId)
  activeTabIdRef.current = activeTabId
  const scrollDirectionRef = useRef(scrollDirection)
  scrollDirectionRef.current = scrollDirection
  const editTitleRef = useRef(editTitle)
  editTitleRef.current = editTitle

  const { resetAutoScroll } = useAutoScroll({
    scrollContainerRef,
    isDragging: draggedTab !== null || draggedQueueId !== null,
    enabled: settings.autoScrollOnDrag,
    onDragEndGlobal: clearDragState
  })

  // Load settings & saved queues and keep them in sync across windows
  useEffect(() => {
    getSettings().then((loaded) => {
      setSettings(loaded)
      applyThemeClass(loaded.theme)
    })
    getSavedQueues().then(setSavedQueues)

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === "sync") {
        const partial: Partial<AppSettings> = {}
        let hasSettingChange = false
        for (const key of Object.keys(changes)) {
          if (key in defaultSettings) {
            const k = key as keyof AppSettings
            const nextVal = changes[key].newValue
            ;(partial as Record<string, unknown>)[k] =
              nextVal === undefined ? defaultSettings[k] : nextVal
            hasSettingChange = true
          }
        }
        if (hasSettingChange) {
          setSettings((prev) => ({ ...prev, ...partial }))
          if (partial.theme !== undefined) applyThemeClass(partial.theme)
        }
      } else if (areaName === "local" && changes.savedQueues) {
        const nextSaved = changes.savedQueues.newValue
        setSavedQueues(
          Array.isArray(nextSaved) ? (nextSaved as SavedQueue[]) : []
        )
      }
    }

    chrome.storage.onChanged.addListener(onStorageChange)
    const onRuntimeMessage = (request: {
      action?: string
      message?: string
    }) => {
      if (
        request?.action === "showToast" &&
        typeof request.message === "string"
      ) {
        showToast(request.message)
      }
    }
    chrome.runtime.onMessage.addListener(onRuntimeMessage)
    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange)
      chrome.runtime.onMessage.removeListener(onRuntimeMessage)
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current)
    }
  }, [showToast])

  const flashSaved = useCallback(() => {
    setSavedFlash(true)
    if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
    savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 1400)
  }, [])

  const handleSettingsChange = useCallback(
    async (updates: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...updates }
        if (updates.theme !== undefined) applyThemeClass(updates.theme)
        return next
      })
      await updateSettings(updates)
      flashSaved()
    },
    [flashSaved]
  )

  const handleRestoreDefaults = useCallback(async () => {
    setSettings(defaultSettings)
    applyThemeClass(defaultSettings.theme)
    await updateSettings(defaultSettings)
    setRestored(true)
    flashSaved()
    setTimeout(() => setRestored(false), 1800)
  }, [flashSaved])

  // Filtering (defer expensive title scanning/highlighting so typing stays instant)
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const hasActiveFilter =
    deferredSearchQuery.trim().length > 0 || statusFilter !== "all"

  const matchesTabFilter = useCallback(
    (tab: Tab, groupTitle?: string) => {
      if (statusFilter === "active" && tab.discarded) return false
      if (statusFilter === "asleep" && !tab.discarded) return false
      if (statusFilter === "audio" && !tab.audible && !tab.mutedInfo?.muted) {
        return false
      }
      const q = deferredSearchQuery.trim().toLowerCase()
      if (q) {
        const videoId = extractVideoId(tab.url || tab.pendingUrl)
        const rawTitle = (tab.title || "").trim()
        const isPlaceholder =
          !rawTitle ||
          rawTitle === "YouTube" ||
          /^https?:\/\//i.test(rawTitle) ||
          /^(www\.)?youtube\.com\b/i.test(rawTitle)
        const effectiveTitle =
          isPlaceholder && videoId && videoTitleMap[videoId]
            ? videoTitleMap[videoId]
            : tab.title
        const title = cleanVideoTitle(effectiveTitle).toLowerCase()
        const channel = (
          (videoId && videoMetaMap[videoId]?.channelName) ||
          ""
        ).toLowerCase()
        const gTitle = (groupTitle || "").toLowerCase()
        return title.includes(q) || channel.includes(q) || gTitle.includes(q)
      }
      return true
    },
    [deferredSearchQuery, statusFilter, videoTitleMap, videoMetaMap]
  )

  const filteredQueues = useMemo(() => {
    if (!hasActiveFilter) return queues
    return queues
      .map((queue) => ({
        ...queue,
        tabs: queue.tabs.filter((tab) =>
          matchesTabFilter(tab, queue.group.title)
        )
      }))
      .filter((queue) => queue.tabs.length > 0)
  }, [queues, hasActiveFilter, matchesTabFilter])

  const filteredUngrouped = useMemo(() => {
    if (!hasActiveFilter) return ungroupedTabs
    return ungroupedTabs.filter((tab) => matchesTabFilter(tab))
  }, [ungroupedTabs, hasActiveFilter, matchesTabFilter])

  // Contextual scroll button visibility
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el || view !== "queues") {
      setScrollDirection(null)
      return
    }

    const updateScrollState = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      if (scrollHeight <= clientHeight + 32) {
        setScrollDirection(null)
      } else if (scrollTop > 72) {
        setScrollDirection("up")
      } else {
        setScrollDirection("down")
      }
    }

    el.addEventListener("scroll", updateScrollState)
    window.addEventListener("resize", updateScrollState)
    updateScrollState()

    return () => {
      el.removeEventListener("scroll", updateScrollState)
      window.removeEventListener("resize", updateScrollState)
    }
  }, [view, filteredQueues, filteredUngrouped, collapsedGroupIds, savedQueues])

  const handleScrollClick = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    el.scrollTo({
      top: scrollDirectionRef.current === "up" ? 0 : el.scrollHeight,
      behavior: "smooth"
    })
  }, [])

  // --- Queue Actions (stabilized for memoized QueueItem/TabItem) ---
  const focusQueue = useCallback(async (queue: Queue) => {
    const firstId = queue.tabs[0]?.id
    if (!firstId) return
    const s = settingsRef.current
    if (s.openBrowserGroupOnExpand && !s.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(queue.group.id, { collapsed: false })
        .catch(() => {})
    }
    await chrome.windows.update(queue.group.windowId, { focused: true })
    await chrome.tabs.update(firstId, { active: true })
    if (s.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(queue.group.id, { collapsed: true })
        .catch(() => {})
    }
  }, [])

  const sleepQueue = useCallback(
    async (queue: Queue) => {
      let slept = 0
      for (const tab of queue.tabs) {
        if (tab.id && !tab.discarded && !tab.active) {
          await chrome.tabs.discard(tab.id).catch(() => {})
          slept++
        }
      }
      showToast(
        slept > 0
          ? `Slept ${slept} tab${slept === 1 ? "" : "s"}`
          : "Already asleep"
      )
      loadData()
    },
    [showToast, loadData]
  )

  const toggleQueueMute = useCallback(
    async (queue: Queue) => {
      const audioTabs = queue.tabs.filter((t) => t.audible || t.mutedInfo?.muted)
      if (audioTabs.length === 0) return
      const shouldMute = !audioTabs.every((t) => t.mutedInfo?.muted)
      for (const tab of audioTabs) {
        if (tab.id) {
          await chrome.tabs.update(tab.id, { muted: shouldMute }).catch(() => {})
        }
      }
      showToast(shouldMute ? "Muted queue audio" : "Unmuted queue audio")
      loadData()
    },
    [showToast, loadData]
  )

  const sortQueue = useCallback(
    async (queue: Queue, mode: QueueSortMode) => {
      if (queue.tabs.length < 2) return
      let baseIndex = queue.tabs[0].index
      for (let i = 1; i < queue.tabs.length; i++) {
        if (queue.tabs[i].index < baseIndex) baseIndex = queue.tabs[i].index
      }
      const sorted = [...queue.tabs]

      if (mode === "title") {
        sorted.sort((a, b) =>
          cleanVideoTitle(a.title).localeCompare(cleanVideoTitle(b.title))
        )
      } else if (mode === "active_first") {
        sorted.sort(
          (a, b) => Number(Boolean(a.discarded)) - Number(Boolean(b.discarded))
        )
      } else if (mode === "asleep_first") {
        sorted.sort(
          (a, b) => Number(Boolean(b.discarded)) - Number(Boolean(a.discarded))
        )
      } else if (mode === "reverse") {
        sorted.reverse()
      }

      const ids = sorted
        .map((t) => t.id)
        .filter((id): id is number => Boolean(id))
      if (ids.length > 0) {
        await chrome.tabs.move(ids, { index: baseIndex })
        const labels: Record<QueueSortMode, string> = {
          title: "Sorted by title",
          active_first: "Sorted active first",
          asleep_first: "Sorted asleep first",
          reverse: "Reversed queue order"
        }
        showToast(labels[mode])
        loadData()
      }
    },
    [showToast, loadData]
  )

  const archiveQueue = useCallback(
    async (queue: Queue) => {
      const saved = await saveQueueToStorage(queue.group, queue.tabs)
      setSavedQueues((prev) => [saved, ...prev])
      showToast(`Saved "${saved.title}"`)
    },
    [showToast]
  )

  const showUndoToast = useCallback(
    (message: string, onUndo: () => Promise<void> | void) => {
      if (settingsRef.current.enableUndoToast) {
        showToast(message, {
          label: "Undo",
          onClick: () => {
            dismissToast()
            void onUndo()
          }
        })
      } else {
        showToast(message)
      }
    },
    [showToast, dismissToast]
  )

  const restoreTabSnapshots = useCallback(
    async (
      items: {
        url: string
        windowId: number
        index: number
        groupId?: number
        groupTitle?: string
        groupColor?: chrome.tabGroups.ColorEnum
        groupCollapsed?: boolean
      }[]
    ) => {
      const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE
      const createdByGroupKey = new Map<
        string,
        {
          ids: number[]
          originalGroupId?: number
          title?: string
          color?: chrome.tabGroups.ColorEnum
          collapsed?: boolean
          windowId: number
        }
      >()

      for (const item of items) {
        if (!item.url) continue
        try {
          const newTab = await chrome.tabs.create({
            url: item.url,
            windowId: item.windowId,
            active: false
          })
          if (!newTab.id) continue
          if (item.groupId !== undefined && item.groupId !== noneGroupId) {
            const key = `${item.windowId}:${item.groupId}`
            let bucket = createdByGroupKey.get(key)
            if (!bucket) {
              bucket = {
                ids: [],
                originalGroupId: item.groupId,
                title: item.groupTitle,
                color: item.groupColor,
                collapsed: item.groupCollapsed,
                windowId: item.windowId
              }
              createdByGroupKey.set(key, bucket)
            }
            bucket.ids.push(newTab.id)
          }
        } catch {
          // Window may have closed
        }
      }

      for (const bucket of createdByGroupKey.values()) {
        if (bucket.ids.length === 0) continue
        let targetGroupExists = false
        if (bucket.originalGroupId !== undefined) {
          try {
            await chrome.tabGroups.get(bucket.originalGroupId)
            targetGroupExists = true
          } catch {
            targetGroupExists = false
          }
        }
        try {
          if (targetGroupExists && bucket.originalGroupId !== undefined) {
            await chrome.tabs.group({
              tabIds: bucket.ids,
              groupId: bucket.originalGroupId
            })
          } else {
            const newGroupId = await chrome.tabs.group({
              tabIds: bucket.ids,
              createProperties: { windowId: bucket.windowId }
            })
            await chrome.tabGroups.update(newGroupId, {
              title: bucket.title || "Restored Queue",
              color: bucket.color || "grey",
              collapsed:
                settingsRef.current.keepBrowserGroupsCollapsed ||
                Boolean(bucket.collapsed)
            })
          }
        } catch {
          // Non-fatal if group update fails
        }
      }
      loadData()
    },
    [loadData]
  )

  const deleteQueue = useCallback(
    async (queue: Queue) => {
      const snapshots = queue.tabs
        .filter((t) => Boolean(t.url || t.pendingUrl))
        .map((t) => ({
          url: (t.url || t.pendingUrl)!,
          windowId: t.windowId,
          index: t.index,
          groupId: queue.group.id,
          groupTitle: queue.group.title,
          groupColor: queue.group.color,
          groupCollapsed: queue.group.collapsed
        }))
      const tabIds = queue.tabs.map((t) => t.id!).filter(Boolean)
      await chrome.tabs.remove(tabIds)
      showUndoToast(
        `Closed "${queue.group.title || "Unnamed"}"`,
        () => restoreTabSnapshots(snapshots)
      )
    },
    [showUndoToast, restoreTabSnapshots]
  )

  const handleDeduplicateTabs = useCallback(async () => {
    const allTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
    const allGroups = await chrome.tabGroups.query({})
    const groupById = new Map<number, TabGroup>()
    for (const g of allGroups) groupById.set(g.id, g)

    const byVideoId = new Map<string, Tab[]>()
    for (const tab of allTabs) {
      const vId = extractVideoId(tab.url || tab.pendingUrl)
      if (!vId || !tab.id) continue
      const list = byVideoId.get(vId) || []
      list.push(tab)
      byVideoId.set(vId, list)
    }

    const toClose: Tab[] = []
    for (const list of byVideoId.values()) {
      if (list.length <= 1) continue
      // Keep active tab first, otherwise loaded copy, otherwise first copy
      list.sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1
        if (Boolean(a.discarded) !== Boolean(b.discarded)) {
          return a.discarded ? 1 : -1
        }
        return a.index - b.index
      })
      toClose.push(...list.slice(1))
    }

    if (toClose.length === 0) {
      showToast("No duplicate video tabs")
      return
    }

    const snapshots = toClose
      .filter((t) => Boolean(t.url || t.pendingUrl))
      .map((t) => {
        const g = groupById.get(t.groupId)
        return {
          url: (t.url || t.pendingUrl)!,
          windowId: t.windowId,
          index: t.index,
          groupId: t.groupId,
          groupTitle: g?.title,
          groupColor: g?.color,
          groupCollapsed: g?.collapsed
        }
      })

    await chrome.tabs.remove(toClose.map((t) => t.id!)).catch(() => {})
    showUndoToast(
      `Closed ${toClose.length} duplicate tab${toClose.length === 1 ? "" : "s"}`,
      () => restoreTabSnapshots(snapshots)
    )
    loadData()
  }, [showToast, showUndoToast, restoreTabSnapshots, loadData])

  const handleGroupStraysByChannel = useCallback(async () => {
    const strays = ungroupedTabsRef.current
    if (strays.length < 2) {
      showToast("Need at least 2 ungrouped tabs")
      return
    }

    const metaMap = videoMetaMapRef.current
    const buckets = new Map<string, Tab[]>()
    for (const tab of strays) {
      if (!tab.id) continue
      const vId = extractVideoId(tab.url || tab.pendingUrl)
      const channel = (vId && metaMap[vId]?.channelName?.trim()) || ""
      if (!channel) continue
      const list = buckets.get(channel) || []
      list.push(tab)
      buckets.set(channel, list)
    }

    const palette: chrome.tabGroups.ColorEnum[] = [
      "blue",
      "green",
      "purple",
      "orange",
      "cyan",
      "pink",
      "yellow",
      "red"
    ]
    let groupedTabs = 0
    let createdGroups = 0

    for (const [channel, tabs] of buckets.entries()) {
      if (tabs.length < 2) continue
      // Group per window so Chrome never errors across windows
      const byWin = new Map<number, number[]>()
      for (const t of tabs) {
        if (!t.id) continue
        const ids = byWin.get(t.windowId) || []
        ids.push(t.id)
        byWin.set(t.windowId, ids)
      }
      for (const [winId, tabIds] of byWin.entries()) {
        if (tabIds.length < 2) continue
        try {
          const groupId = await chrome.tabs.group({
            tabIds,
            createProperties: { windowId: winId }
          })
          await chrome.tabGroups.update(groupId, {
            title: channel,
            color: palette[createdGroups % palette.length],
            collapsed: settingsRef.current.keepBrowserGroupsCollapsed
          })
          groupedTabs += tabIds.length
          createdGroups++
        } catch {
          // Skip transient errors
        }
      }
    }

    if (createdGroups > 0) {
      showToast(
        `Grouped ${groupedTabs} tabs into ${createdGroups} queue${createdGroups === 1 ? "" : "s"}`
      )
      loadData()
    } else {
      for (const t of strays) fetchVideoMeta(t)
      showToast("No matching channels yet — loading metadata, try again shortly")
    }
  }, [showToast, fetchVideoMeta, loadData])

  const handleMoveQueueToWindow = useCallback(
    async (queue: Queue, windowId: number) => {
      try {
        await chrome.tabGroups.move(queue.group.id, { windowId, index: -1 })
        const target = windowsRef.current.find((w) => w.id === windowId)
        showToast(
          `Moved "${queue.group.title || "Unnamed"}" to W${target?.index ?? "?"}`
        )
        loadData()
      } catch {
        showToast("Couldn't move queue")
      }
    },
    [showToast, loadData]
  )

  const handleMoveQueueToNewWindow = useCallback(
    async (queue: Queue) => {
      try {
        const newWin = await chrome.windows.create({ focused: true })
        if (!newWin?.id) return
        const placeholderTabId = newWin.tabs?.[0]?.id
        await chrome.tabGroups.move(queue.group.id, {
          windowId: newWin.id,
          index: -1
        })
        if (placeholderTabId !== undefined) {
          await chrome.tabs.remove(placeholderTabId).catch(() => {})
        }
        showToast(`Moved "${queue.group.title || "Unnamed"}" to new window`)
        loadData()
      } catch {
        showToast("Couldn't move queue to new window")
      }
    },
    [showToast, loadData]
  )

  const handleFocusWindow = useCallback(
    async (windowId: number) => {
      try {
        await chrome.windows.update(windowId, { focused: true })
        loadData()
      } catch {
        showToast("Window is no longer open")
      }
    },
    [showToast, loadData]
  )

  const changeQueueColor = useCallback(
    async (queue: Queue, color: chrome.tabGroups.ColorEnum) => {
      await chrome.tabGroups.update(queue.group.id, { color }).catch(() => {})
      loadData()
    },
    [loadData]
  )

  const allCollapsed =
    queues.length > 0 && queues.every((q) => collapsedGroupIds.has(q.group.id))

  const handleToggleCollapseAll = useCallback(async () => {
    const currentQueues = queuesRef.current
    const currentCollapsed = collapsedGroupIdsRef.current
    const s = settingsRef.current
    const shouldCollapse = !(
      currentQueues.length > 0 &&
      currentQueues.every((q) => currentCollapsed.has(q.group.id))
    )
    setCollapsedGroupIds(
      shouldCollapse ? new Set(currentQueues.map((q) => q.group.id)) : new Set()
    )
    if (!s.keepBrowserGroupsCollapsed && s.openBrowserGroupOnExpand) {
      setTimeout(() => {
        void Promise.all(
          currentQueues.map((q) =>
            chrome.tabGroups
              .update(q.group.id, { collapsed: shouldCollapse })
              .catch(() => {})
          )
        )
      }, 0)
    }
    showToast(shouldCollapse ? "Collapsed all queues" : "Expanded all queues")
  }, [setCollapsedGroupIds, showToast])

  const handleToggleViewMode = useCallback(() => {
    const next =
      settingsRef.current.tabViewMode === "detailed" ? "compact" : "detailed"
    handleSettingsChange({ tabViewMode: next })
    showToast(next === "detailed" ? "Thumbnail view" : "Compact view")
  }, [handleSettingsChange, showToast])

  const handleJumpToCurrentQueue = useCallback(() => {
    const currentActiveId = activeTabIdRef.current
    if (!currentActiveId) {
      showToast("No active tab")
      return
    }
    const targetQueue = queuesRef.current.find((q) =>
      q.tabs.some((t) => t.id === currentActiveId)
    )
    if (!targetQueue) {
      showToast("Active tab is not in a queue")
      return
    }
    if (collapsedGroupIdsRef.current.has(targetQueue.group.id)) {
      setCollapsedGroupIds((prev) => {
        const next = new Set(prev)
        next.delete(targetQueue.group.id)
        return next
      })
    }
    requestAnimationFrame(() => {
      const el = scrollContainerRef.current?.querySelector(
        `[data-queue-id="${targetQueue.group.id}"]`
      )
      el?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }, [setCollapsedGroupIds, showToast])

  const submitNewQueue = async () => {
    const raw = newQueueName.trim()
    if (!raw) {
      setIsCreatingQueue(false)
      return
    }
    const listId = extractPlaylistId(raw)
    if (listId) {
      setIsCreatingQueue(false)
      setNewQueueName("")
      showToast("Loading playlist...")
      const res = await chrome.runtime.sendMessage({
        action: "openPlaylistAsQueue",
        listId
      })
      showToast(
        res?.success
          ? `Opened ${res.count} videos in "${res.title}"`
          : "Couldn't load playlist"
      )
      loadData()
      return
    }
    const newTab = await chrome.tabs.create({
      url: "https://www.youtube.com",
      active: false
    })
    const groupId = await chrome.tabs.group({ tabIds: newTab.id! })
    await chrome.tabGroups.update(groupId, {
      title: raw,
      color: "red",
      collapsed: settings.keepBrowserGroupsCollapsed
    })
    setIsCreatingQueue(false)
    setNewQueueName("")
    showToast("Created new queue")
    loadData()
  }

  const toggleCollapse = useCallback(
    async (queue: Queue) => {
      const isNowCollapsed = !collapsedGroupIdsRef.current.has(queue.group.id)
      setCollapsedGroupIds((prev) => {
        const next = new Set(prev)
        isNowCollapsed ? next.add(queue.group.id) : next.delete(queue.group.id)
        return next
      })

      setTimeout(() => {
        const s = settingsRef.current
        if (s.keepBrowserGroupsCollapsed) {
          chrome.tabGroups
            .update(queue.group.id, { collapsed: true })
            .catch(() => {})
        } else if (s.openBrowserGroupOnExpand) {
          chrome.tabGroups
            .update(queue.group.id, { collapsed: isNowCollapsed })
            .catch(() => {})
        }
      }, 0)
    },
    [setCollapsedGroupIds]
  )

  const startRename = useCallback((group: TabGroup, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditTitle(group.title || "")
    setEditingGroupId(group.id)
  }, [])

  const saveRename = useCallback(
    async (groupId: number) => {
      await chrome.tabGroups.update(groupId, {
        title: editTitleRef.current.trim() || "Unnamed Queue"
      })
      setEditingGroupId(null)
      loadData()
    },
    [loadData]
  )

  const cancelRename = useCallback(() => setEditingGroupId(null), [])

  // --- Saved Queues ---
  const handleRestoreSavedQueue = useCallback(
    async (sq: SavedQueue) => {
      await chrome.runtime.sendMessage({
        action: "restoreSavedQueue",
        title: sq.title,
        color: sq.color,
        items: sq.items
      })
      showToast(`Restoring "${sq.title}"...`)
      setTimeout(loadData, 400)
    },
    [showToast, loadData]
  )

  const handleCopySavedMarkdown = useCallback(
    async (sq: SavedQueue) => {
      await navigator.clipboard.writeText(exportQueueAsMarkdown(sq))
      showToast("Copied as Markdown")
    },
    [showToast]
  )

  const handleDeleteSavedQueue = useCallback(
    async (id: string) => {
      setSavedQueues(await deleteSavedQueue(id))
      showToast("Removed saved queue")
    },
    [showToast]
  )

  // --- Tab Actions ---
  const handleOpenNewYoutubeTab = useCallback(async () => {
    await chrome.runtime.sendMessage({
      action: "openNewYoutubeTab",
      location: settingsRef.current.newYoutubeTabLocation
    })
    loadData()
  }, [loadData])

  const closeTab = useCallback(
    async (tabId: number, e: React.MouseEvent) => {
      e.stopPropagation()
      let snapshot: {
        url: string
        windowId: number
        index: number
        groupId?: number
        groupTitle?: string
        groupColor?: chrome.tabGroups.ColorEnum
        groupCollapsed?: boolean
      } | null = null
      try {
        const tab = await chrome.tabs.get(tabId)
        const url = tab.url || tab.pendingUrl
        if (url) {
          const q = queuesRef.current.find(
            (queue) => queue.group.id === tab.groupId
          )
          snapshot = {
            url,
            windowId: tab.windowId,
            index: tab.index,
            groupId: tab.groupId,
            groupTitle: q?.group.title,
            groupColor: q?.group.color,
            groupCollapsed: q?.group.collapsed
          }
        }
      } catch {
        // Tab may already be closing
      }
      await chrome.tabs.remove(tabId).catch(() => {})
      if (snapshot) {
        showUndoToast("Closed tab", () => restoreTabSnapshots([snapshot!]))
      }
    },
    [showUndoToast, restoreTabSnapshots]
  )

  const unloadTab = useCallback(
    async (tabId: number, e: React.MouseEvent) => {
      e.stopPropagation()
      await chrome.tabs.discard(tabId).catch(() => {})
      loadData()
    },
    [loadData]
  )

  const toggleMuteTab = useCallback(
    async (tabId: number, e: React.MouseEvent) => {
      e.stopPropagation()
      try {
        const tab = await chrome.tabs.get(tabId)
        await chrome.tabs.update(tabId, { muted: !tab.mutedInfo?.muted })
        loadData()
      } catch {
        // Tab may be closed
      }
    },
    [loadData]
  )

  const togglePlayPauseTab = useCallback(
    async (tabId: number, e: React.MouseEvent) => {
      e.stopPropagation()
      try {
        const res = await chrome.tabs.sendMessage(tabId, {
          action: "togglePlayPause"
        })
        if (res?.success) {
          setTabPlaying(tabId, !res.paused)
          showToast(res.paused ? "Paused" : "Playing")
        } else {
          showToast("No video player ready yet")
        }
      } catch {
        showToast("Reload tab to control playback")
      }
    },
    [setTabPlaying, showToast]
  )

  const handleUnloadAllOtherTabs = useCallback(async () => {
    const allYoutubeTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
    let count = 0
    for (const tab of allYoutubeTabs) {
      if (!tab.active && !tab.discarded && tab.id) {
        await chrome.tabs.discard(tab.id).catch(() => {})
        count++
      }
    }
    showToast(
      count > 0
        ? `Slept ${count} inactive tab${count === 1 ? "" : "s"}`
        : "No other active tabs"
    )
    loadData()
  }, [showToast, loadData])

  const handleGoToTab = useCallback(async (tab: Tab) => {
    if (!tab.id) return
    const s = settingsRef.current
    const isGrouped = tab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE
    if (isGrouped && s.openBrowserGroupOnExpand && !s.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(tab.groupId, { collapsed: false })
        .catch(() => {})
    }
    if (tab.discarded && extractVideoId(tab.url || tab.pendingUrl)) {
      await chrome.runtime
        .sendMessage({ action: "markAutoplay", tabId: tab.id })
        .catch(() => {})
    }
    await chrome.windows.update(tab.windowId, { focused: true })
    await chrome.tabs.update(tab.id, { active: true })
    if (isGrouped && s.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(tab.groupId, { collapsed: true })
        .catch(() => {})
    }
  }, [])

  const handleKeyboardMove = useCallback(
    async (tab: Tab, direction: "up" | "down") => {
      if (!tab.id) return
      const queue = queuesRef.current.find((q) => q.group.id === tab.groupId)
      if (!queue) return
      const idx = queue.tabs.findIndex((t) => t.id === tab.id)
      const targetTab = queue.tabs[direction === "up" ? idx - 1 : idx + 1]
      if (!targetTab) return
      await chrome.tabs.move(tab.id, { index: targetTab.index })
      loadData()
    },
    [loadData]
  )

  const handleDragEnd = useCallback(() => {
    clearDragState()
    resetAutoScroll()
  }, [clearDragState, resetAutoScroll])

  const handleTabContextMenu = useCallback((e: React.MouseEvent, tab: Tab) => {
    setContextMenu({ x: e.clientX, y: e.clientY, tab })
  }, [])

  const handleOpenSettings = useCallback(() => setView("settings"), [])
  const handleBackFromSettings = useCallback(() => setView("queues"), [])

  // --- HTML5 Drag & Drop (Queues) ---
  const handleQueueDragStart = useCallback(
    (e: React.DragEvent, queue: Queue) => {
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current)
      draggedTabRef.current = null
      dragOverTabIdRef.current = null
      dragOverTabGroupIdRef.current = null
      draggedQueueIdRef.current = queue.group.id
      setDraggedTab(null)
      setDragOverTabId(null)
      setDragOverTabGroupId(null)
      e.dataTransfer.effectAllowed = "move"
      e.dataTransfer.setData("application/x-ytq-queue", String(queue.group.id))
      // Defer hiding so Chrome captures a crisp native drag ghost first
      dragRafRef.current = requestAnimationFrame(() => {
        dragRafRef.current = null
        setDraggedQueueId(queue.group.id)
      })
    },
    []
  )

  const handleQueueDragOver = useCallback(
    (e: React.DragEvent, queue: Queue) => {
      const srcId = draggedQueueIdRef.current
      if (srcId === null || srcId === queue.group.id) return
      e.preventDefault()
      e.dataTransfer.dropEffect = "move"
      const rect = e.currentTarget.getBoundingClientRect()
      const containerRect = scrollContainerRef.current?.getBoundingClientRect()
      // Use the visible slice of the queue so dragging over an expanded 800-tab queue
      // still flips to "after" in the bottom half of the viewport
      const visTop = containerRect
        ? Math.max(rect.top, containerRect.top)
        : rect.top
      const visBottom = containerRect
        ? Math.min(rect.bottom, containerRect.bottom)
        : rect.bottom
      const midY = visBottom > visTop ? (visTop + visBottom) / 2 : rect.top + rect.height / 2
      const pos: "before" | "after" = e.clientY < midY ? "before" : "after"
      if (
        dragOverQueueIdRef.current !== queue.group.id ||
        dragQueuePositionRef.current !== pos
      ) {
        dragOverQueueIdRef.current = queue.group.id
        dragQueuePositionRef.current = pos
        setDragOverQueueId(queue.group.id)
        setDragQueuePosition(pos)
      }
    },
    []
  )

  const handleQueueDrop = useCallback(
    async (e: React.DragEvent, targetQueue: Queue) => {
      e.preventDefault()
      const srcId = draggedQueueIdRef.current
      const pos = dragQueuePositionRef.current
      clearDragState()
      resetAutoScroll()

      if (srcId === null || srcId === targetQueue.group.id) return
      const draggedQueue = queuesRef.current.find((q) => q.group.id === srcId)
      if (!draggedQueue) return

      const srcWindowId = draggedQueue.group.windowId
      const dstWindowId = targetQueue.group.windowId
      const sameWindow = srcWindowId === dstWindowId

      try {
        // Query real Chrome tabs (not only YouTube-filtered tabs) so mixed groups,
        // pinned tabs, and end-of-window moves never land mid-group or out of bounds.
        const [dstWindowTabs, srcTabs, dstTabs] = await Promise.all([
          chrome.tabs.query({ windowId: dstWindowId }),
          chrome.tabs.query({ groupId: srcId }),
          chrome.tabs.query({ groupId: targetQueue.group.id })
        ])

        if (srcTabs.length === 0 || dstTabs.length === 0) return

        let srcFirst = srcTabs[0].index
        for (let i = 1; i < srcTabs.length; i++) {
          if (srcTabs[i].index < srcFirst) srcFirst = srcTabs[i].index
        }
        let dstFirst = dstTabs[0].index
        let dstLast = dstTabs[0].index
        for (let i = 1; i < dstTabs.length; i++) {
          const idx = dstTabs[i].index
          if (idx < dstFirst) dstFirst = idx
          if (idx > dstLast) dstLast = idx
        }

        const pinnedCount = dstWindowTabs.reduce(
          (count, t) => count + (t.pinned ? 1 : 0),
          0
        )

        let targetIndex: number
        if (pos === "after" && dstLast >= dstWindowTabs.length - 1) {
          targetIndex = -1
        } else if (sameWindow && srcFirst < dstFirst) {
          targetIndex =
            pos === "before"
              ? Math.max(pinnedCount, dstFirst - srcTabs.length)
              : Math.max(pinnedCount, dstLast + 1 - srcTabs.length)
        } else {
          targetIndex =
            pos === "before"
              ? Math.max(pinnedCount, dstFirst)
              : Math.max(pinnedCount, dstLast + 1)
        }

        const moveProps: chrome.tabGroups.MoveProperties = sameWindow
          ? { index: targetIndex }
          : { windowId: dstWindowId, index: targetIndex }

        await chrome.tabGroups.move(srcId, moveProps)
        showToast(`Moved "${draggedQueue.group.title || "Unnamed"}"`)
        loadData()
      } catch (err) {
        console.warn("[YTQ] Queue reorder failed:", err)
        showToast("Couldn't reorder queue")
      }
    },
    [clearDragState, resetAutoScroll, showToast, loadData]
  )

  const handleMainQueueDragOver = useCallback((e: React.DragEvent) => {
    const srcId = draggedQueueIdRef.current
    if (srcId === null) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const currentQueues = queuesRef.current
    const lastQueue = currentQueues[currentQueues.length - 1]
    if (!lastQueue || lastQueue.group.id === srcId) return
    if (
      dragOverQueueIdRef.current !== lastQueue.group.id ||
      dragQueuePositionRef.current !== "after"
    ) {
      dragOverQueueIdRef.current = lastQueue.group.id
      dragQueuePositionRef.current = "after"
      setDragOverQueueId(lastQueue.group.id)
      setDragQueuePosition("after")
    }
  }, [])

  const handleMainQueueDrop = useCallback(
    async (e: React.DragEvent) => {
      const srcId = draggedQueueIdRef.current
      if (srcId === null) return
      e.preventDefault()
      clearDragState()
      resetAutoScroll()

      const currentQueues = queuesRef.current
      const lastQueue = currentQueues[currentQueues.length - 1]
      const draggedQueue = currentQueues.find((q) => q.group.id === srcId)
      if (!draggedQueue || !lastQueue || lastQueue.group.id === srcId) return
      try {
        await chrome.tabGroups.move(srcId, { index: -1 })
        showToast(`Moved "${draggedQueue.group.title || "Unnamed"}"`)
        loadData()
      } catch (err) {
        console.warn("[YTQ] Move queue to end failed:", err)
        showToast("Couldn't reorder queue")
      }
    },
    [clearDragState, resetAutoScroll, showToast, loadData]
  )

  // --- HTML5 Drag & Drop (Tabs) ---
  const handleTabDragStart = useCallback((e: React.DragEvent, tab: Tab) => {
    if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current)
    draggedQueueIdRef.current = null
    dragOverQueueIdRef.current = null
    draggedTabRef.current = tab
    setDraggedQueueId(null)
    setDragOverQueueId(null)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("application/x-ytq-tab", String(tab.id))
    // Defer hiding so Chrome captures a crisp native drag ghost first
    dragRafRef.current = requestAnimationFrame(() => {
      dragRafRef.current = null
      setDraggedTab(tab)
    })
  }, [])

  const handleTabDragOver = useCallback((e: React.DragEvent, tab: Tab) => {
    const srcTab = draggedTabRef.current
    if (!srcTab || srcTab.id === tab.id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const rect = e.currentTarget.getBoundingClientRect()
    const pos: "before" | "after" =
      e.clientY < rect.top + rect.height / 2 ? "before" : "after"
    if (
      dragOverTabIdRef.current !== tab.id ||
      dragOverTabGroupIdRef.current !== tab.groupId ||
      dragTabPositionRef.current !== pos
    ) {
      dragOverTabIdRef.current = tab.id!
      dragOverTabGroupIdRef.current = tab.groupId
      dragTabPositionRef.current = pos
      setDragOverTabId(tab.id!)
      setDragOverTabGroupId(tab.groupId)
      setDragTabPosition(pos)
    }
  }, [])

  const handleTabDrop = useCallback(
    async (e: React.DragEvent, targetTab: Tab) => {
      e.preventDefault()
      const srcTab = draggedTabRef.current
      const pos = dragTabPositionRef.current
      clearDragState()
      resetAutoScroll()

      if (!srcTab?.id || srcTab.id === targetTab.id) return

      const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE
      let dropIndex = targetTab.index + (pos === "after" ? 1 : 0)

      if (srcTab.groupId !== targetTab.groupId) {
        if (targetTab.groupId === noneGroupId) {
          await chrome.tabs.ungroup(srcTab.id).catch(() => {})
        } else {
          await chrome.tabs
            .group({ tabIds: srcTab.id, groupId: targetTab.groupId })
            .catch(() => {})
          if (settingsRef.current.keepBrowserGroupsCollapsed) {
            await chrome.tabGroups
              .update(targetTab.groupId, { collapsed: true })
              .catch(() => {})
          }
        }
      }

      if (srcTab.windowId === targetTab.windowId && srcTab.index < dropIndex) {
        dropIndex = Math.max(0, dropIndex - 1)
      }

      await chrome.tabs.move(srcTab.id, { index: dropIndex }).catch(() => {})
      loadData()
    },
    [clearDragState, resetAutoScroll, loadData]
  )

  const handleTabDropOnHeader = useCallback(
    async (queue: Queue) => {
      const srcTab = draggedTabRef.current
      clearDragState()
      resetAutoScroll()
      if (!srcTab?.id || srcTab.groupId === queue.group.id) return
      await chrome.tabs
        .group({ tabIds: srcTab.id, groupId: queue.group.id })
        .catch(() => {})
      if (settingsRef.current.keepBrowserGroupsCollapsed) {
        await chrome.tabGroups
          .update(queue.group.id, { collapsed: true })
          .catch(() => {})
      }
      showToast(`Moved to "${queue.group.title || "Unnamed"}"`)
      loadData()
    },
    [clearDragState, resetAutoScroll, showToast, loadData]
  )

  const handleDropToUngroup = useCallback(async () => {
    const srcTab = draggedTabRef.current
    clearDragState()
    resetAutoScroll()
    if (!srcTab?.id || srcTab.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE) {
      return
    }
    await chrome.tabs.ungroup(srcTab.id).catch(() => {})
    showToast("Removed from queue")
    loadData()
  }, [clearDragState, resetAutoScroll, showToast, loadData])

  // --- Context Menu Actions ---
  const handleMoveToQueue = async (tab: Tab, targetGroupId: number) => {
    await chrome.tabs.group({ tabIds: tab.id!, groupId: targetGroupId })
    if (settings.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(targetGroupId, { collapsed: true })
        .catch(() => {})
    }
    loadData()
  }

  const handleMoveToNewQueue = async (tab: Tab) => {
    const groupId = await chrome.tabs.group({ tabIds: tab.id! })
    await chrome.tabGroups.update(groupId, {
      title: "YouTube Queue",
      color: "red",
      collapsed: settings.keepBrowserGroupsCollapsed
    })
    showToast("Moved to new queue")
    loadData()
  }

  const handleRemoveFromQueue = async (tab: Tab) => {
    if (!tab.id) return
    await chrome.tabs.ungroup(tab.id)
    showToast("Removed from queue")
    loadData()
  }

  const handleOpenPlaylistAsQueue = async (tab: Tab) => {
    const listId = extractPlaylistId(tab.url || tab.pendingUrl)
    showToast("Loading playlist...")
    const res = await chrome.runtime.sendMessage({
      action: "openPlaylistAsQueue",
      listId,
      sourceTabId: tab.discarded ? undefined : tab.id
    })
    showToast(
      res?.success
        ? `Opened ${res.count} videos in "${res.title}"`
        : "Couldn't load playlist"
    )
    loadData()
  }

  const handleOpenChannelHome = useCallback(
    async (channelUrl: string, tab: Tab) => {
      try {
        await chrome.tabs.create({
          url: channelUrl,
          active: true,
          windowId: tab.windowId,
          index: tab.index + 1
        })
        loadData()
      } catch {
        showToast("Couldn't open channel page")
      }
    },
    [loadData, showToast]
  )

  const handleDuplicateTab = async (tab: Tab) => {
    if (!tab.id) return
    await chrome.runtime.sendMessage({
      action: "duplicateTab",
      tabId: tab.id,
      active: true
    })
    showToast("Duplicated tab")
    loadData()
  }

  const handleBookmarkTab = async (tab: Tab) => {
    try {
      const ok = await bookmarkTab(tab)
      showToast(ok ? "Bookmarked tab" : "Couldn't bookmark tab")
    } catch {
      showToast("Bookmark permission required")
    }
  }

  const handleBookmarkQueue = useCallback(
    async (queue: Queue) => {
      try {
        const count = await bookmarkQueue(queue.group, queue.tabs)
        showToast(`Bookmarked ${count} tab${count === 1 ? "" : "s"}`)
      } catch {
        showToast("Bookmark permission required")
      }
    },
    [showToast]
  )

  const handleCopyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url)
    showToast("Copied URL")
  }

  const ramMb = loadedTabs * 240
  const isDraggingTab = draggedTab !== null
  const isDraggingQueue = draggedQueueId !== null
  const isDraggingGroupedTab =
    draggedTab !== null &&
    draggedTab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE

  return (
    <div className="h-screen flex flex-col bg-background text-foreground font-sans selection:bg-brand/30 overflow-hidden overflow-x-hidden relative">
      <Header
        view={view}
        savedFlash={savedFlash}
        onBackFromSettings={handleBackFromSettings}
        onOpenSettings={handleOpenSettings}
        hasQueues={queues.length > 0}
        hasTabs={totalTabs > 0}
        allCollapsed={allCollapsed}
        tabViewMode={settings.tabViewMode}
        showDeduplicateButton={settings.enableDeduplicateButton}
        onJumpToCurrentQueue={handleJumpToCurrentQueue}
        onToggleViewMode={handleToggleViewMode}
        onToggleCollapseAll={handleToggleCollapseAll}
        onUnloadAllOtherTabs={handleUnloadAllOtherTabs}
        onDeduplicateTabs={handleDeduplicateTabs}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {view === "settings" ? (
        <main className="ytq-view-in flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3 min-w-0">
          <SettingsForm
            settings={settings}
            onChange={handleSettingsChange}
            onRestoreDefaults={handleRestoreDefaults}
            restored={restored}
            compact
          />
        </main>
      ) : (
        <>
          <main
            ref={scrollContainerRef}
            onDragOver={handleMainQueueDragOver}
            onDrop={handleMainQueueDrop}
            className="ytq-view-in flex-1 overflow-y-auto overflow-x-hidden px-2 pt-0 pb-2 relative min-w-0">
            {queues.length === 0 && !hasActiveFilter && (
              <div
                className={cn(
                  "flex flex-col items-center justify-center text-center px-4 mx-0.5 rounded-2xl border border-dashed border-border/80 bg-card/40",
                  ungroupedTabs.length > 0
                    ? "py-6 mt-2 mb-2 space-y-2"
                    : "py-12 mt-4 space-y-3"
                )}>
                <div className="w-10 h-10 rounded-xl bg-surface-active border border-border/80 flex items-center justify-center text-muted-foreground">
                  <ListVideo size={20} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="space-y-1 max-w-[240px]">
                  <p className="text-[13px] font-semibold text-foreground">
                    No queues on any window
                  </p>
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                    {ungroupedTabs.length > 0
                      ? `You have ${ungroupedTabs.length} ungrouped YouTube tab${ungroupedTabs.length === 1 ? "" : "s"} below. Create a queue or right-click a tab to group it.`
                      : "Create a queue from a playlist URL, name a new one, or open YouTube to start organizing."}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsCreatingQueue(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-brand-foreground text-[11.5px] font-medium hover:opacity-90 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Plus size={13} strokeWidth={2.25} aria-hidden="true" />
                    <span>New queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenNewYoutubeTab}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-foreground text-[11.5px] font-medium hover:bg-surface-hover active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <YouTubeIcon size={14} />
                    <span>Open YouTube</span>
                  </button>
                </div>
              </div>
            )}

            {(queues.length > 0 || ungroupedTabs.length > 0) &&
              filteredQueues.length === 0 &&
              filteredUngrouped.length === 0 &&
              hasActiveFilter && (
                <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-muted-foreground space-y-2">
                  <Search size={20} strokeWidth={1.75} aria-hidden="true" />
                  <p className="text-xs">
                    No videos match your current filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("")
                      setStatusFilter("all")
                    }}
                    className="text-xs text-foreground underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
                    Reset filters
                  </button>
                </div>
              )}

            {filteredQueues.map((queue) => (
              <QueueItem
                key={queue.group.id}
                queue={queue}
                windows={windows}
                isDark={isDark}
                editingGroupId={
                  editingGroupId === queue.group.id ? editingGroupId : null
                }
                editTitle={editingGroupId === queue.group.id ? editTitle : ""}
                activeTabId={activeTabId}
                draggedTabId={
                  draggedTab?.groupId === queue.group.id
                    ? draggedTab.id ?? null
                    : null
                }
                dragOverTabId={
                  dragOverTabGroupId === queue.group.id ? dragOverTabId : null
                }
                dragTabPosition={
                  dragOverTabGroupId === queue.group.id
                    ? dragTabPosition
                    : "after"
                }
                isDraggingTab={isDraggingTab}
                isDraggingQueue={isDraggingQueue}
                isQueueBeingDragged={draggedQueueId === queue.group.id}
                queueDropIndicator={
                  dragOverQueueId === queue.group.id &&
                  draggedQueueId !== queue.group.id
                    ? dragQueuePosition
                    : null
                }
                isCollapsed={
                  hasActiveFilter ? false : collapsedGroupIds.has(queue.group.id)
                }
                stickyHeaders={settings.stickyQueueHeaders && !hasActiveFilter}
                showAudioIndicator={settings.showAudioIndicator}
                showWatchProgress={settings.showWatchProgress}
                showQueueColorTint={settings.showQueueColorTint}
                tabViewMode={settings.tabViewMode}
                searchQuery={deferredSearchQuery}
                tabMemoryMap={tabMemoryMap}
                pageImageMap={pageImageMap}
                videoTitleMap={videoTitleMap}
                videoMetaMap={videoMetaMap}
                watchProgressMap={watchProgressMap}
                playbackStateMap={playbackStateMap}
                fetchTabMemory={fetchTabDetails}
                fetchVideoMeta={fetchVideoMeta}
                closeButtonBehavior={settings.closeButtonBehavior}
                setEditTitle={setEditTitle}
                startRename={startRename}
                saveRename={saveRename}
                cancelRename={cancelRename}
                toggleCollapse={toggleCollapse}
                focusQueue={focusQueue}
                sleepQueue={sleepQueue}
                toggleQueueMute={toggleQueueMute}
                sortQueue={sortQueue}
                changeQueueColor={changeQueueColor}
                bookmarkWholeQueue={handleBookmarkQueue}
                archiveQueue={archiveQueue}
                moveQueueToWindow={handleMoveQueueToWindow}
                moveQueueToNewWindow={handleMoveQueueToNewWindow}
                deleteQueue={deleteQueue}
                onQueueDragStart={handleQueueDragStart}
                onQueueDragOver={handleQueueDragOver}
                onQueueDragEnd={handleDragEnd}
                onQueueDrop={handleQueueDrop}
                onTabDropOnHeader={handleTabDropOnHeader}
                onTabDragStart={handleTabDragStart}
                onTabDragOver={handleTabDragOver}
                onTabDragEnd={handleDragEnd}
                onTabDrop={handleTabDrop}
                handleGoToTab={handleGoToTab}
                handleKeyboardMove={handleKeyboardMove}
                closeTab={closeTab}
                unloadTab={unloadTab}
                toggleMuteTab={toggleMuteTab}
                togglePlayPauseTab={togglePlayPauseTab}
                onContextMenu={handleTabContextMenu}
              />
            ))}

            <UngroupedTabsSection
              tabs={filteredUngrouped}
              windows={windows}
              hasQueues={filteredQueues.length > 0}
              isDraggingGroupedTab={isDraggingGroupedTab}
              tabViewMode={settings.tabViewMode}
              searchQuery={deferredSearchQuery}
              showAudioIndicator={settings.showAudioIndicator}
              showWatchProgress={settings.showWatchProgress}
              showGroupStraysButton={settings.enableGroupStraysButton}
              onGroupStrays={handleGroupStraysByChannel}
              closeButtonBehavior={settings.closeButtonBehavior}
              activeTabId={activeTabId}
              draggedTabId={
                draggedTab?.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE
                  ? draggedTab.id ?? null
                  : null
              }
              dragOverTabId={
                dragOverTabGroupId === chrome.tabGroups.TAB_GROUP_ID_NONE
                  ? dragOverTabId
                  : null
              }
              dragTabPosition={
                dragOverTabGroupId === chrome.tabGroups.TAB_GROUP_ID_NONE
                  ? dragTabPosition
                  : "after"
              }
              tabMemoryMap={tabMemoryMap}
              pageImageMap={pageImageMap}
              videoTitleMap={videoTitleMap}
              videoMetaMap={videoMetaMap}
              watchProgressMap={watchProgressMap}
              playbackStateMap={playbackStateMap}
              fetchTabMemory={fetchTabDetails}
              fetchVideoMeta={fetchVideoMeta}
              onDropToUngroup={handleDropToUngroup}
              onTabDragStart={handleTabDragStart}
              onTabDragOver={handleTabDragOver}
              onTabDragEnd={handleDragEnd}
              onTabDrop={handleTabDrop}
              handleGoToTab={handleGoToTab}
              closeTab={closeTab}
              unloadTab={unloadTab}
              toggleMuteTab={toggleMuteTab}
              togglePlayPauseTab={togglePlayPauseTab}
              onContextMenu={handleTabContextMenu}
            />

            <SavedQueuesSection
              savedQueues={savedQueues}
              onRestore={handleRestoreSavedQueue}
              onCopyMarkdown={handleCopySavedMarkdown}
              onDelete={handleDeleteSavedQueue}
            />
          </main>

          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="ytq-toast absolute bottom-14 left-1/2 -translate-x-1/2 z-50 bg-popover text-popover-foreground border border-border px-3 py-1 rounded-full shadow-lg text-[11.5px] font-medium whitespace-nowrap flex items-center gap-2">
              <span className="pointer-events-none">{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={toast.action.onClick}
                  className="text-brand font-semibold hover:opacity-80 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-0.5">
                  {toast.action.label}
                </button>
              )}
            </div>
          )}

          <Fab
            isCreatingQueue={isCreatingQueue}
            setIsCreatingQueue={setIsCreatingQueue}
            newQueueName={newQueueName}
            setNewQueueName={setNewQueueName}
            submitNewQueue={submitNewQueue}
            totalTabs={totalTabs}
            loadedTabs={loadedTabs}
            ramMb={ramMb}
            windows={windows}
            onFocusWindow={handleFocusWindow}
            showScrollHelperButtons={settings.showScrollHelperButtons}
            scrollDirection={scrollDirection}
            onScrollClick={handleScrollClick}
            onOpenNewYoutubeTab={handleOpenNewYoutubeTab}
          />
        </>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          tab={contextMenu.tab}
          channelUrl={(() => {
            const vId = extractVideoId(
              contextMenu.tab.url || contextMenu.tab.pendingUrl
            )
            return vId ? videoMetaMap[vId]?.channelUrl : undefined
          })()}
          queues={queues}
          isDark={isDark}
          onClose={() => setContextMenu(null)}
          onMoveToQueue={handleMoveToQueue}
          onMoveToNewQueue={handleMoveToNewQueue}
          onRemoveFromQueue={handleRemoveFromQueue}
          onOpenChannelHome={handleOpenChannelHome}
          onDuplicateTab={handleDuplicateTab}
          onOpenPlaylistAsQueue={handleOpenPlaylistAsQueue}
          onBookmarkTab={handleBookmarkTab}
          onBookmarkQueue={handleBookmarkQueue}
          onArchiveQueue={archiveQueue}
          onUnloadTab={(tabId) => {
            chrome.tabs.discard(tabId).catch(() => {})
            loadData()
          }}
          onUnloadAllOtherTabs={handleUnloadAllOtherTabs}
          onCloseTab={async (tabId) => {
            let snapshot: {
              url: string
              windowId: number
              index: number
              groupId?: number
              groupTitle?: string
              groupColor?: chrome.tabGroups.ColorEnum
              groupCollapsed?: boolean
            } | null = null
            try {
              const tab = await chrome.tabs.get(tabId)
              const url = tab.url || tab.pendingUrl
              if (url) {
                const q = queuesRef.current.find(
                  (queue) => queue.group.id === tab.groupId
                )
                snapshot = {
                  url,
                  windowId: tab.windowId,
                  index: tab.index,
                  groupId: tab.groupId,
                  groupTitle: q?.group.title,
                  groupColor: q?.group.color,
                  groupCollapsed: q?.group.collapsed
                }
              }
            } catch {
              // Tab may already be closing
            }
            await chrome.tabs.remove(tabId).catch(() => {})
            if (snapshot) {
              showUndoToast("Closed tab", () => restoreTabSnapshots([snapshot!]))
            }
            loadData()
          }}
          onCopyUrl={handleCopyUrl}
        />
      )}
    </div>
  )
}

export default SidePanel
