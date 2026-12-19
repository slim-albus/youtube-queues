import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Search } from "lucide-react"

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
import { cleanVideoTitle, extractVideoId } from "./lib/utils"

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
  const [dragTabPosition, setDragTabPosition] = useState<"before" | "after">(
    "after"
  )

  const [draggedQueueId, setDraggedQueueId] = useState<number | null>(null)
  const [dragOverQueueId, setDragOverQueueId] = useState<number | null>(null)
  const [dragQueuePosition, setDragQueuePosition] = useState<
    "before" | "after"
  >("after")

  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    tab: Tab
  } | null>(null)

  const scrollContainerRef = useRef<HTMLElement>(null)
  const [scrollDirection, setScrollDirection] = useState<"up" | "down" | null>(
    null
  )

  const { toast, showToast } = useToast()
  const isDark = useTheme(settings.theme)
  const {
    queues,
    ungroupedTabs,
    activeTabId,
    totalTabs,
    loadedTabs,
    collapsedGroupIds,
    setCollapsedGroupIds,
    tabMemoryMap,
    pageImageMap,
    videoTitleMap,
    playbackStateMap,
    fetchTabDetails,
    setTabPlaying,
    loadData
  } = useQueuesData()

  const clearDragState = useCallback(() => {
    setDraggedTab(null)
    setDragOverTabId(null)
    setDraggedQueueId(null)
    setDragOverQueueId(null)
  }, [])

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
      _changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === "sync") {
        getSettings().then((loaded) => {
          setSettings(loaded)
          applyThemeClass(loaded.theme)
        })
      } else if (areaName === "local") {
        getSavedQueues().then(setSavedQueues)
      }
    }

    chrome.storage.onChanged.addListener(onStorageChange)
    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange)
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
    }
  }, [])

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

  // Filtering
  const hasActiveFilter =
    searchQuery.trim().length > 0 || statusFilter !== "all"

  const matchesTabFilter = useCallback(
    (tab: Tab, groupTitle?: string) => {
      if (statusFilter === "active" && tab.discarded) return false
      if (statusFilter === "asleep" && !tab.discarded) return false
      if (statusFilter === "audio" && !tab.audible && !tab.mutedInfo?.muted) {
        return false
      }
      const q = searchQuery.trim().toLowerCase()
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
        const gTitle = (groupTitle || "").toLowerCase()
        return title.includes(q) || gTitle.includes(q)
      }
      return true
    },
    [searchQuery, statusFilter, videoTitleMap]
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

  const handleScrollClick = () => {
    const el = scrollContainerRef.current
    if (!el) return
    el.scrollTo({
      top: scrollDirection === "up" ? 0 : el.scrollHeight,
      behavior: "smooth"
    })
  }

  // --- Queue Actions ---
  const focusQueue = async (queue: Queue) => {
    const firstId = queue.tabs[0]?.id
    if (!firstId) return
    if (
      settings.openBrowserGroupOnExpand &&
      !settings.keepBrowserGroupsCollapsed
    ) {
      await chrome.tabGroups
        .update(queue.group.id, { collapsed: false })
        .catch(() => {})
    }
    await chrome.windows.update(queue.group.windowId, { focused: true })
    await chrome.tabs.update(firstId, { active: true })
  }

  const sleepQueue = async (queue: Queue) => {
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
  }

  const toggleQueueMute = async (queue: Queue) => {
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
  }

  const sortQueue = async (queue: Queue, mode: QueueSortMode) => {
    if (queue.tabs.length < 2) return
    const baseIndex = Math.min(...queue.tabs.map((t) => t.index))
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

    const ids = sorted.map((t) => t.id).filter((id): id is number => Boolean(id))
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
  }

  const archiveQueue = async (queue: Queue) => {
    const saved = await saveQueueToStorage(queue.group, queue.tabs)
    setSavedQueues((prev) => [saved, ...prev])
    showToast(`Saved "${saved.title}"`)
  }

  const deleteQueue = async (queue: Queue) => {
    const tabIds = queue.tabs.map((t) => t.id!).filter(Boolean)
    await chrome.tabs.remove(tabIds)
    showToast(`Closed "${queue.group.title || "Unnamed"}"`)
  }

  const changeQueueColor = async (
    queue: Queue,
    color: chrome.tabGroups.ColorEnum
  ) => {
    await chrome.tabGroups.update(queue.group.id, { color }).catch(() => {})
    loadData()
  }

  const allCollapsed =
    queues.length > 0 && queues.every((q) => collapsedGroupIds.has(q.group.id))

  const handleToggleCollapseAll = async () => {
    const shouldCollapse = !allCollapsed
    setCollapsedGroupIds(
      shouldCollapse ? new Set(queues.map((q) => q.group.id)) : new Set()
    )
    if (
      !settings.keepBrowserGroupsCollapsed &&
      settings.openBrowserGroupOnExpand
    ) {
      await Promise.all(
        queues.map((q) =>
          chrome.tabGroups
            .update(q.group.id, { collapsed: shouldCollapse })
            .catch(() => {})
        )
      )
    }
    showToast(shouldCollapse ? "Collapsed all queues" : "Expanded all queues")
  }

  const handleToggleViewMode = () => {
    const next = settings.tabViewMode === "detailed" ? "compact" : "detailed"
    handleSettingsChange({ tabViewMode: next })
    showToast(next === "detailed" ? "Thumbnail view" : "Compact view")
  }

  const handleJumpToCurrentQueue = () => {
    if (!activeTabId) {
      showToast("No active tab")
      return
    }
    const targetQueue = queues.find((q) =>
      q.tabs.some((t) => t.id === activeTabId)
    )
    if (!targetQueue) {
      showToast("Active tab is not in a queue")
      return
    }
    if (collapsedGroupIds.has(targetQueue.group.id)) {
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
  }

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

  const toggleCollapse = async (queue: Queue) => {
    const isNowCollapsed = !collapsedGroupIds.has(queue.group.id)
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev)
      isNowCollapsed ? next.add(queue.group.id) : next.delete(queue.group.id)
      return next
    })

    try {
      if (settings.keepBrowserGroupsCollapsed) {
        await chrome.tabGroups.update(queue.group.id, { collapsed: true })
      } else if (settings.openBrowserGroupOnExpand) {
        await chrome.tabGroups.update(queue.group.id, {
          collapsed: isNowCollapsed
        })
      }
    } catch {
      // Group may have been removed
    }
  }

  const startRename = (group: TabGroup, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditTitle(group.title || "")
    setEditingGroupId(group.id)
  }

  const saveRename = async (groupId: number) => {
    await chrome.tabGroups.update(groupId, {
      title: editTitle.trim() || "Unnamed Queue"
    })
    setEditingGroupId(null)
    loadData()
  }

  // --- Saved Queues ---
  const handleRestoreSavedQueue = async (sq: SavedQueue) => {
    await chrome.runtime.sendMessage({
      action: "restoreSavedQueue",
      title: sq.title,
      color: sq.color,
      items: sq.items
    })
    showToast(`Restoring "${sq.title}"...`)
    setTimeout(loadData, 400)
  }

  const handleCopySavedMarkdown = async (sq: SavedQueue) => {
    await navigator.clipboard.writeText(exportQueueAsMarkdown(sq))
    showToast("Copied as Markdown")
  }

  const handleDeleteSavedQueue = async (id: string) => {
    setSavedQueues(await deleteSavedQueue(id))
    showToast("Removed saved queue")
  }

  // --- Tab Actions ---
  const handleOpenNewYoutubeTab = async () => {
    await chrome.runtime.sendMessage({
      action: "openNewYoutubeTab",
      location: settings.newYoutubeTabLocation
    })
    loadData()
  }

  const closeTab = async (tabId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    await chrome.tabs.remove(tabId)
  }

  const unloadTab = async (tabId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    await chrome.tabs.discard(tabId).catch(() => {})
    loadData()
  }

  const toggleMuteTab = async (tabId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const tab = await chrome.tabs.get(tabId)
      await chrome.tabs.update(tabId, { muted: !tab.mutedInfo?.muted })
      loadData()
    } catch {
      // Tab may be closed
    }
  }

  const togglePlayPauseTab = async (tabId: number, e: React.MouseEvent) => {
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
  }

  const handleUnloadAllOtherTabs = async () => {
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
  }

  const handleGoToTab = async (tab: Tab) => {
    if (!tab.id) return
    if (
      tab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE &&
      settings.openBrowserGroupOnExpand &&
      !settings.keepBrowserGroupsCollapsed
    ) {
      await chrome.tabGroups
        .update(tab.groupId, { collapsed: false })
        .catch(() => {})
    }
    await chrome.windows.update(tab.windowId, { focused: true })
    await chrome.tabs.update(tab.id, { active: true })
  }

  const handleKeyboardMove = async (tab: Tab, direction: "up" | "down") => {
    if (!tab.id) return
    const queue = queues.find((q) => q.group.id === tab.groupId)
    if (!queue) return
    const idx = queue.tabs.findIndex((t) => t.id === tab.id)
    const targetTab = queue.tabs[direction === "up" ? idx - 1 : idx + 1]
    if (!targetTab) return
    await chrome.tabs.move(tab.id, { index: targetTab.index })
    loadData()
  }

  // --- HTML5 Drag & Drop (Queues) ---
  const handleQueueDragStart = (e: React.DragEvent, queue: Queue) => {
    setDraggedTab(null)
    setDragOverTabId(null)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("application/x-ytq-queue", String(queue.group.id))
    // Defer hiding so Chrome captures a crisp native drag ghost first
    requestAnimationFrame(() => setDraggedQueueId(queue.group.id))
  }

  const handleQueueDragOver = (e: React.DragEvent, queue: Queue) => {
    if (draggedQueueId === null || draggedQueueId === queue.group.id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const rect = e.currentTarget.getBoundingClientRect()
    const pos: "before" | "after" =
      e.clientY < rect.top + rect.height / 2 ? "before" : "after"
    if (dragOverQueueId !== queue.group.id || dragQueuePosition !== pos) {
      setDragOverQueueId(queue.group.id)
      setDragQueuePosition(pos)
    }
  }

  const handleQueueDrop = async (e: React.DragEvent, targetQueue: Queue) => {
    e.preventDefault()
    const srcId = draggedQueueId
    const pos = dragQueuePosition
    clearDragState()
    resetAutoScroll()

    if (srcId === null || srcId === targetQueue.group.id) return
    const draggedQueue = queues.find((q) => q.group.id === srcId)
    if (!draggedQueue?.tabs.length || !targetQueue.tabs.length) return

    const srcFirst = Math.min(...draggedQueue.tabs.map((t) => t.index))
    const srcLen = draggedQueue.tabs.length
    const dstFirst = Math.min(...targetQueue.tabs.map((t) => t.index))
    const dstLast = Math.max(...targetQueue.tabs.map((t) => t.index))

    const targetIndex =
      srcFirst < dstFirst
        ? pos === "before"
          ? Math.max(0, dstFirst - srcLen)
          : Math.max(0, dstLast - srcLen + 1)
        : pos === "before"
          ? dstFirst
          : dstLast + 1

    try {
      await chrome.tabGroups.move(draggedQueue.group.id, { index: targetIndex })
      showToast(`Moved "${draggedQueue.group.title || "Unnamed"}"`)
      loadData()
    } catch {
      showToast("Couldn't reorder queue")
    }
  }

  // --- HTML5 Drag & Drop (Tabs) ---
  const handleTabDragStart = (e: React.DragEvent, tab: Tab) => {
    setDraggedQueueId(null)
    setDragOverQueueId(null)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("application/x-ytq-tab", String(tab.id))
    // Defer hiding so Chrome captures a crisp native drag ghost first
    requestAnimationFrame(() => setDraggedTab(tab))
  }

  const handleTabDragOver = (e: React.DragEvent, tab: Tab) => {
    if (!draggedTab || draggedTab.id === tab.id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const rect = e.currentTarget.getBoundingClientRect()
    const pos: "before" | "after" =
      e.clientY < rect.top + rect.height / 2 ? "before" : "after"
    if (dragOverTabId !== tab.id || dragTabPosition !== pos) {
      setDragOverTabId(tab.id!)
      setDragTabPosition(pos)
    }
  }

  const handleTabDrop = async (e: React.DragEvent, targetTab: Tab) => {
    e.preventDefault()
    const srcTab = draggedTab
    const pos = dragTabPosition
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
        if (settings.keepBrowserGroupsCollapsed) {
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
  }

  const handleTabDropOnHeader = async (queue: Queue) => {
    const srcTab = draggedTab
    clearDragState()
    resetAutoScroll()
    if (!srcTab?.id || srcTab.groupId === queue.group.id) return
    await chrome.tabs
      .group({ tabIds: srcTab.id, groupId: queue.group.id })
      .catch(() => {})
    if (settings.keepBrowserGroupsCollapsed) {
      await chrome.tabGroups
        .update(queue.group.id, { collapsed: true })
        .catch(() => {})
    }
    showToast(`Moved to "${queue.group.title || "Unnamed"}"`)
    loadData()
  }

  const handleDropToUngroup = async () => {
    const srcTab = draggedTab
    clearDragState()
    resetAutoScroll()
    if (!srcTab?.id || srcTab.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE) {
      return
    }
    await chrome.tabs.ungroup(srcTab.id).catch(() => {})
    showToast("Removed from queue")
    loadData()
  }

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

  const handleBookmarkQueue = async (queue: Queue) => {
    try {
      const count = await bookmarkQueue(queue.group, queue.tabs)
      showToast(`Bookmarked ${count} tab${count === 1 ? "" : "s"}`)
    } catch {
      showToast("Bookmark permission required")
    }
  }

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
        onBackFromSettings={() => setView("queues")}
        onOpenSettings={() => setView("settings")}
        hasQueues={queues.length > 0}
        hasTabs={totalTabs > 0}
        allCollapsed={allCollapsed}
        tabViewMode={settings.tabViewMode}
        onJumpToCurrentQueue={handleJumpToCurrentQueue}
        onToggleViewMode={handleToggleViewMode}
        onToggleCollapseAll={handleToggleCollapseAll}
        onUnloadAllOtherTabs={handleUnloadAllOtherTabs}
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
            className="ytq-view-in flex-1 overflow-y-auto overflow-x-hidden px-2 pt-0 pb-2 relative min-w-0">
            {queues.length === 0 && ungroupedTabs.length === 0 && (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4 text-muted-foreground space-y-2">
                <p className="text-sm font-medium text-foreground/90">
                  No YouTube tabs yet
                </p>
                <p className="text-xs leading-relaxed">
                  Open a YouTube video or press{" "}
                  <span className="font-semibold text-foreground">+</span> below
                  to start a queue.
                </p>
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
                isDark={isDark}
                editingGroupId={editingGroupId}
                editTitle={editTitle}
                activeTabId={activeTabId}
                draggedTabId={draggedTab?.id ?? null}
                dragOverTabId={dragOverTabId}
                dragTabPosition={dragTabPosition}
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
                showQueueColorTint={settings.showQueueColorTint}
                tabViewMode={settings.tabViewMode}
                searchQuery={searchQuery}
                tabMemoryMap={tabMemoryMap}
                pageImageMap={pageImageMap}
                videoTitleMap={videoTitleMap}
                playbackStateMap={playbackStateMap}
                fetchTabMemory={fetchTabDetails}
                closeButtonBehavior={settings.closeButtonBehavior}
                setEditTitle={setEditTitle}
                startRename={startRename}
                saveRename={saveRename}
                cancelRename={() => setEditingGroupId(null)}
                toggleCollapse={toggleCollapse}
                focusQueue={focusQueue}
                sleepQueue={sleepQueue}
                toggleQueueMute={toggleQueueMute}
                sortQueue={sortQueue}
                changeQueueColor={changeQueueColor}
                bookmarkWholeQueue={handleBookmarkQueue}
                archiveQueue={archiveQueue}
                deleteQueue={deleteQueue}
                onQueueDragStart={handleQueueDragStart}
                onQueueDragOver={handleQueueDragOver}
                onQueueDragEnd={() => {
                  clearDragState()
                  resetAutoScroll()
                }}
                onQueueDrop={handleQueueDrop}
                onTabDropOnHeader={handleTabDropOnHeader}
                onTabDragStart={handleTabDragStart}
                onTabDragOver={handleTabDragOver}
                onTabDragEnd={() => {
                  clearDragState()
                  resetAutoScroll()
                }}
                onTabDrop={handleTabDrop}
                handleGoToTab={handleGoToTab}
                handleKeyboardMove={handleKeyboardMove}
                closeTab={closeTab}
                unloadTab={unloadTab}
                toggleMuteTab={toggleMuteTab}
                togglePlayPauseTab={togglePlayPauseTab}
                onContextMenu={(e, tab) =>
                  setContextMenu({ x: e.clientX, y: e.clientY, tab })
                }
              />
            ))}

            <UngroupedTabsSection
              tabs={filteredUngrouped}
              hasQueues={filteredQueues.length > 0}
              isDraggingGroupedTab={isDraggingGroupedTab}
              tabViewMode={settings.tabViewMode}
              searchQuery={searchQuery}
              showAudioIndicator={settings.showAudioIndicator}
              closeButtonBehavior={settings.closeButtonBehavior}
              activeTabId={activeTabId}
              draggedTabId={draggedTab?.id ?? null}
              dragOverTabId={dragOverTabId}
              dragTabPosition={dragTabPosition}
              tabMemoryMap={tabMemoryMap}
              pageImageMap={pageImageMap}
              videoTitleMap={videoTitleMap}
              playbackStateMap={playbackStateMap}
              fetchTabMemory={fetchTabDetails}
              onDropToUngroup={handleDropToUngroup}
              onTabDragStart={handleTabDragStart}
              onTabDragOver={handleTabDragOver}
              onTabDragEnd={() => {
                clearDragState()
                resetAutoScroll()
              }}
              onTabDrop={handleTabDrop}
              handleGoToTab={handleGoToTab}
              closeTab={closeTab}
              unloadTab={unloadTab}
              toggleMuteTab={toggleMuteTab}
              togglePlayPauseTab={togglePlayPauseTab}
              onContextMenu={(e, tab) =>
                setContextMenu({ x: e.clientX, y: e.clientY, tab })
              }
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
              className="ytq-toast absolute bottom-14 left-1/2 -translate-x-1/2 z-50 bg-popover text-popover-foreground border border-border px-3 py-1 rounded-full shadow-lg text-[11.5px] font-medium whitespace-nowrap pointer-events-none">
              {toast}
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
          queues={queues}
          isDark={isDark}
          onClose={() => setContextMenu(null)}
          onMoveToQueue={handleMoveToQueue}
          onMoveToNewQueue={handleMoveToNewQueue}
          onRemoveFromQueue={handleRemoveFromQueue}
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
          onCloseTab={(tabId) => {
            chrome.tabs.remove(tabId).catch(() => {})
            loadData()
          }}
          onCopyUrl={handleCopyUrl}
        />
      )}
    </div>
  )
}

export default SidePanel
