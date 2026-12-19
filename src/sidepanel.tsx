import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react"
import { Search } from "lucide-react"

import "./style.css"

import { ContextMenu } from "./components/ContextMenu"
import { Fab } from "./components/Fab"
import { Header, StatusFilter } from "./components/Header"
import { QueueItem, QueueSortMode } from "./components/QueueItem"
import { SavedQueuesSection } from "./components/SavedQueuesSection"
import { SettingsForm } from "./components/SettingsForm"
import { UngroupedTabsSection } from "./components/UngroupedTabsSection"
import { bookmarkQueue, bookmarkTab } from "./lib/bookmarks"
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
import { cleanVideoTitle, debounce, extractVideoId } from "./lib/utils"

type TabGroup = chrome.tabGroups.TabGroup
type Tab = chrome.tabs.Tab

interface Queue {
  group: TabGroup
  tabs: Tab[]
}

function SidePanel() {
  const [view, setView] = useState<"queues" | "settings">("queues")
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [savedFlash, setSavedFlash] = useState(false)
  const [restored, setRestored] = useState(false)
  const savedFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [queues, setQueues] = useState<Queue[]>([])
  const [ungroupedTabs, setUngroupedTabs] = useState<Tab[]>([])
  const [savedQueues, setSavedQueues] = useState<SavedQueue[]>([])
  const [activeTabId, setActiveTabId] = useState<number | null>(null)

  // Stats
  const [totalTabs, setTotalTabs] = useState(0)
  const [loadedTabs, setLoadedTabs] = useState(0)

  // Search & filter state
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")

  // Edit states
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState("")

  // Create state
  const [isCreatingQueue, setIsCreatingQueue] = useState(false)
  const [newQueueName, setNewQueueName] = useState("")

  // Tab drag state
  const [draggedTab, setDraggedTab] = useState<Tab | null>(null)
  const [dragOverTabId, setDragOverTabId] = useState<number | null>(null)
  const [dragPosition, setDragPosition] = useState<"before" | "after">("after")

  // Queue drag state (reorder queues themselves)
  const [draggedQueueId, setDraggedQueueId] = useState<number | null>(null)
  const [dragOverQueueId, setDragOverQueueId] = useState<number | null>(null)
  const [queueDragPosition, setQueueDragPosition] = useState<
    "before" | "after"
  >("after")

  // Sidebar collapse state managed directly in React
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(
    new Set()
  )
  const hasInitializedCollapseRef = useRef(false)

  // Context Menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    tab: Tab
  } | null>(null)

  // Scroll container & helper state
  const scrollContainerRef = useRef<HTMLElement>(null)
  const [scrollDirection, setScrollDirection] = useState<"up" | "down" | null>(
    null
  )

  // Lightweight non-blocking toast
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 2200)
  }, [])

  // Tab live memory cache & real-time video playback state
  const [tabMemoryMap, setTabMemoryMap] = useState<Record<number, number>>({})
  const [playbackStateMap, setPlaybackStateMap] = useState<
    Record<number, boolean>
  >({})

  const fetchTabMemory = useCallback(async (tabId: number) => {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { action: "getMemory" })
      if (res && res.usedJSHeapSize) {
        const mb = Math.round(res.usedJSHeapSize / (1024 * 1024))
        setTabMemoryMap((prev) =>
          prev[tabId] === mb ? prev : { ...prev, [tabId]: mb }
        )
      }
    } catch {
      // Tab might be sleeping or not injected yet
    }
    try {
      const playRes = await chrome.tabs.sendMessage(tabId, {
        action: "getPlaybackState"
      })
      if (playRes && playRes.hasVideo) {
        const playing = !playRes.paused
        setPlaybackStateMap((prev) =>
          prev[tabId] === playing ? prev : { ...prev, [tabId]: playing }
        )
      }
    } catch {
      // Ignore if tab has no content script
    }
  }, [])

  // Subscribe to real-time play/pause/ended events from YouTube content scripts
  useEffect(() => {
    const onMessage = (
      request: any,
      sender: chrome.runtime.MessageSender
    ) => {
      if (request?.action === "playbackStateChanged" && sender.tab?.id) {
        const tabId = sender.tab.id
        const playing = !request.paused
        setPlaybackStateMap((prev) =>
          prev[tabId] === playing ? prev : { ...prev, [tabId]: playing }
        )
      }
    }
    chrome.runtime.onMessage.addListener(onMessage)
    return () => chrome.runtime.onMessage.removeListener(onMessage)
  }, [])

  // Track effective dark/light theme matching browser automatically
  const [systemIsDark, setSystemIsDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  )

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = (e: MediaQueryListEvent) => setSystemIsDark(e.matches)
    setSystemIsDark(mq.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  const isDark =
    settings.theme === "light"
      ? false
      : settings.theme === "system"
        ? systemIsDark
        : true

  // Progressive enhancement: follow live browser theme frame colors when available (Firefox)
  useEffect(() => {
    const browserGlobal = (globalThis as any).browser
    if (!browserGlobal?.theme?.getCurrent) return

    const applyBrowserColors = (theme: any) => {
      const root = document.documentElement
      if (settings.theme !== "system") {
        root.style.removeProperty("--browser-bg")
        return
      }
      const frame = theme?.colors?.frame || theme?.colors?.toolbar
      if (frame) {
        document.body.style.backgroundColor = frame
      } else {
        document.body.style.backgroundColor = ""
      }
    }

    browserGlobal.theme.getCurrent().then(applyBrowserColors).catch(() => {})
    const listener = (updateInfo: any) => applyBrowserColors(updateInfo?.theme)
    browserGlobal.theme.onUpdated?.addListener?.(listener)
    return () => {
      browserGlobal.theme.onUpdated?.removeListener?.(listener)
      document.body.style.backgroundColor = ""
    }
  }, [settings.theme])

  // Load Settings & Saved Queues
  useEffect(() => {
    getSettings().then((loaded) => {
      setSettings(loaded)
      applyThemeClass(loaded.theme)
    })
    getSavedQueues().then(setSavedQueues)

    const handleStorageChange = (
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

    chrome.storage.onChanged.addListener(handleStorageChange)
    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
    }
  }, [])

  const handleSettingsChange = useCallback(
    async (updates: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...updates }
        if (updates.theme !== undefined) applyThemeClass(updates.theme)
        return next
      })
      await updateSettings(updates)
      setSavedFlash(true)
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
      savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 1400)
    },
    []
  )

  const handleRestoreDefaults = useCallback(async () => {
    setSettings(defaultSettings)
    applyThemeClass(defaultSettings.theme)
    await updateSettings(defaultSettings)
    setRestored(true)
    setSavedFlash(true)
    setTimeout(() => setRestored(false), 1800)
    if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current)
    savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 1400)
  }, [])

  const loadData = useCallback(async () => {
    const [allGroups, allYoutubeTabs, activeTabs] = await Promise.all([
      chrome.tabGroups.query({}),
      chrome.tabs.query({ url: "*://*.youtube.com/*" }),
      chrome.tabs.query({ active: true, currentWindow: true })
    ])

    setTotalTabs(allYoutubeTabs.length)
    setLoadedTabs(allYoutubeTabs.filter((t) => !t.discarded).length)

    if (activeTabs.length > 0) {
      setActiveTabId(activeTabs[0].id || null)
    }

    if (!hasInitializedCollapseRef.current) {
      const initialCollapsed = new Set<number>()
      for (const group of allGroups) {
        if (group.collapsed) {
          initialCollapsed.add(group.id)
        }
      }
      setCollapsedGroupIds(initialCollapsed)
      hasInitializedCollapseRef.current = true
    }

    const queueMap = new Map<number, Queue>()
    const standalone: Tab[] = []
    const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE

    for (const tab of allYoutubeTabs) {
      if (tab.groupId !== noneGroupId) {
        if (!queueMap.has(tab.groupId)) {
          const group = allGroups.find((g) => g.id === tab.groupId)
          if (group) {
            queueMap.set(tab.groupId, { group, tabs: [] })
          } else {
            standalone.push(tab)
            continue
          }
        }
        queueMap.get(tab.groupId)?.tabs.push(tab)
      } else {
        standalone.push(tab)
      }
    }

    // Sort tabs inside each queue and sort queues themselves by Chrome tab strip order
    const orderedQueues = Array.from(queueMap.values())
      .map((q) => ({
        ...q,
        tabs: [...q.tabs].sort((a, b) => a.index - b.index)
      }))
      .sort((a, b) => {
        const aIdx = a.tabs[0]?.index ?? 0
        const bIdx = b.tabs[0]?.index ?? 0
        return aIdx - bIdx
      })

    standalone.sort((a, b) => a.index - b.index)

    setQueues(orderedQueues)
    setUngroupedTabs(standalone)

    // Sync real <video> play/pause state for loaded video tabs
    const loadedVideoTabIds = allYoutubeTabs
      .filter((t) => t.id && !t.discarded && extractVideoId(t.url))
      .map((t) => t.id!)
    if (loadedVideoTabIds.length > 0) {
      Promise.all(
        loadedVideoTabIds.map(async (id) => {
          try {
            const res = await chrome.tabs.sendMessage(id, {
              action: "getPlaybackState"
            })
            if (res?.hasVideo) {
              return [id, !res.paused] as const
            }
          } catch {
            // Ignore tabs without content script
          }
          return null
        })
      ).then((results) => {
        setPlaybackStateMap((prev) => {
          let changed = false
          const next = { ...prev }
          for (const entry of results) {
            if (!entry) continue
            const [id, playing] = entry
            if (next[id] !== playing) {
              next[id] = playing
              changed = true
            }
          }
          return changed ? next : prev
        })
      })
    }
  }, [])

  // Debounced sync to prevent flooding during playback/buffering
  const debouncedLoadData = useMemo(() => debounce(loadData, 120), [loadData])

  useEffect(() => {
    loadData()
    const events = [
      chrome.tabs.onUpdated,
      chrome.tabs.onCreated,
      chrome.tabs.onRemoved,
      chrome.tabs.onMoved,
      chrome.tabs.onActivated,
      chrome.tabGroups.onUpdated,
      chrome.tabGroups.onRemoved,
      chrome.tabGroups.onMoved
    ]
    events.forEach((e) => e?.addListener(debouncedLoadData))
    return () => {
      debouncedLoadData.cancel()
      events.forEach((e) => e?.removeListener(debouncedLoadData))
    }
  }, [loadData, debouncedLoadData])

  // Filtered queues & ungrouped tabs based on search query & status chips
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
        const title = cleanVideoTitle(tab.title).toLowerCase()
        const gTitle = (groupTitle || "").toLowerCase()
        return title.includes(q) || gTitle.includes(q)
      }
      return true
    },
    [searchQuery, statusFilter]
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

  // Contextual scroll calculation on the main scroll container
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
    if (scrollDirection === "up") {
      el.scrollTo({ top: 0, behavior: "smooth" })
    } else if (scrollDirection === "down") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
    }
  }

  const focusQueue = async (queue: Queue) => {
    if (queue.tabs.length > 0 && queue.tabs[0].id) {
      if (
        settings.openBrowserGroupOnExpand &&
        !settings.keepBrowserGroupsCollapsed
      ) {
        await chrome.tabGroups
          .update(queue.group.id, { collapsed: false })
          .catch(() => {})
      }
      await chrome.windows.update(queue.group.windowId, { focused: true })
      await chrome.tabs.update(queue.tabs[0].id, { active: true })
    }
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
    const md = exportQueueAsMarkdown(sq)
    await navigator.clipboard.writeText(md)
    showToast("Copied as Markdown")
  }

  const handleDeleteSavedQueue = async (id: string) => {
    const next = await deleteSavedQueue(id)
    setSavedQueues(next)
    showToast("Removed saved queue")
  }

  const deleteQueue = async (queue: Queue) => {
    const tabIds = queue.tabs.map((t) => t.id!).filter(Boolean)
    await chrome.tabs.remove(tabIds)
    showToast(`Closed "${queue.group.title || "Unnamed"}"`)
  }

  const submitNewQueue = async () => {
    if (!newQueueName.trim()) {
      setIsCreatingQueue(false)
      return
    }
    const newTab = await chrome.tabs.create({
      url: "https://www.youtube.com",
      active: false
    })
    const groupId = await chrome.tabs.group({ tabIds: newTab.id! })
    await chrome.tabGroups.update(groupId, {
      title: newQueueName.trim(),
      color: "red",
      collapsed: settings.keepBrowserGroupsCollapsed
    })
    setIsCreatingQueue(false)
    setNewQueueName("")
    showToast("Created new queue")
    loadData()
  }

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
      const isMuted = !!tab.mutedInfo?.muted
      await chrome.tabs.update(tabId, { muted: !isMuted })
      loadData()
    } catch {
      // Tab might be closed
    }
  }

  const togglePlayPauseTab = async (tabId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const res = await chrome.tabs.sendMessage(tabId, {
        action: "togglePlayPause"
      })
      if (res?.success) {
        setPlaybackStateMap((prev) => ({
          ...prev,
          [tabId]: !res.paused
        }))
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

  const toggleCollapse = async (queue: Queue) => {
    const isNowCollapsed = !collapsedGroupIds.has(queue.group.id)

    setCollapsedGroupIds((prev) => {
      const next = new Set(prev)
      if (isNowCollapsed) {
        next.add(queue.group.id)
      } else {
        next.delete(queue.group.id)
      }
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
      // Ignore if group was removed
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

  const cancelRename = () => {
    setEditingGroupId(null)
  }

  // --- Smooth Continuous Auto-Scroll During Drag ---
  const autoScrollSpeedRef = useRef<number>(0)
  const animFrameIdRef = useRef<number | null>(null)

  useEffect(() => {
    const scrollStep = () => {
      if (autoScrollSpeedRef.current !== 0 && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop += autoScrollSpeedRef.current
      }
      animFrameIdRef.current = requestAnimationFrame(scrollStep)
    }

    animFrameIdRef.current = requestAnimationFrame(scrollStep)

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!draggedTab && draggedQueueId === null) {
      autoScrollSpeedRef.current = 0
      return
    }

    const onDragOverContainer = (e: DragEvent) => {
      if (!settings.autoScrollOnDrag || !scrollContainerRef.current) {
        autoScrollSpeedRef.current = 0
        return
      }
      e.preventDefault()

      const rect = scrollContainerRef.current.getBoundingClientRect()
      const edgeThreshold = 72
      const relY = e.clientY - rect.top

      if (relY < edgeThreshold) {
        const factor = (edgeThreshold - Math.max(0, relY)) / edgeThreshold
        autoScrollSpeedRef.current = -Math.max(4, Math.round(factor * 16))
      } else if (relY > rect.height - edgeThreshold) {
        const factor =
          (Math.min(rect.height, relY) - (rect.height - edgeThreshold)) /
          edgeThreshold
        autoScrollSpeedRef.current = Math.max(4, Math.round(factor * 16))
      } else {
        autoScrollSpeedRef.current = 0
      }
    }

    const onDragEndGlobal = () => {
      autoScrollSpeedRef.current = 0
      setDraggedTab(null)
      setDragOverTabId(null)
      setDraggedQueueId(null)
      setDragOverQueueId(null)
    }

    window.addEventListener("dragover", onDragOverContainer)
    window.addEventListener("dragend", onDragEndGlobal)
    window.addEventListener("drop", onDragEndGlobal)

    return () => {
      window.removeEventListener("dragover", onDragOverContainer)
      window.removeEventListener("dragend", onDragEndGlobal)
      window.removeEventListener("drop", onDragEndGlobal)
    }
  }, [draggedTab, draggedQueueId, settings.autoScrollOnDrag])

  // --- Queue Reordering Drag Handlers ---
  const handleQueueDragStart = (e: React.DragEvent, queue: Queue) => {
    setDraggedQueueId(queue.group.id)
    setDraggedTab(null)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("application/x-ytq-queue", String(queue.group.id))
  }

  const handleQueueDragOver = (e: React.DragEvent, queue: Queue) => {
    if (draggedQueueId === null || draggedQueueId === queue.group.id) return
    e.preventDefault()

    const rect = e.currentTarget.getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    const pos = e.clientY < midY ? "before" : "after"

    if (dragOverQueueId !== queue.group.id || queueDragPosition !== pos) {
      setDragOverQueueId(queue.group.id)
      setQueueDragPosition(pos)
    }
  }

  const handleQueueDragLeave = () => {
    setDragOverQueueId(null)
  }

  const handleQueueDragEnd = () => {
    setDraggedQueueId(null)
    setDragOverQueueId(null)
    autoScrollSpeedRef.current = 0
  }

  const handleQueueDrop = async (e: React.DragEvent, targetQueue: Queue) => {
    e.preventDefault()
    setDragOverQueueId(null)
    autoScrollSpeedRef.current = 0

    if (draggedQueueId === null || draggedQueueId === targetQueue.group.id) {
      setDraggedQueueId(null)
      return
    }

    const draggedQueue = queues.find((q) => q.group.id === draggedQueueId)
    setDraggedQueueId(null)
    if (!draggedQueue || draggedQueue.tabs.length === 0) return

    const srcTabs = draggedQueue.tabs
    const dstTabs = targetQueue.tabs
    if (dstTabs.length === 0) return

    const srcFirst = Math.min(...srcTabs.map((t) => t.index))
    const srcLen = srcTabs.length
    const dstFirst = Math.min(...dstTabs.map((t) => t.index))
    const dstLast = Math.max(...dstTabs.map((t) => t.index))

    let targetIndex: number
    if (srcFirst < dstFirst) {
      targetIndex =
        queueDragPosition === "before"
          ? Math.max(0, dstFirst - srcLen)
          : Math.max(0, dstLast - srcLen + 1)
    } else {
      targetIndex = queueDragPosition === "before" ? dstFirst : dstLast + 1
    }

    try {
      await chrome.tabGroups.move(draggedQueue.group.id, { index: targetIndex })
      showToast(`Moved "${draggedQueue.group.title || "Unnamed"}"`)
      loadData()
    } catch {
      showToast("Couldn't reorder queue")
    }
  }

  // --- Tab Drag Handlers ---
  const handleDragStart = (e: React.DragEvent, tab: Tab) => {
    setDraggedTab(tab)
    setDraggedQueueId(null)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("application/x-ytq-tab", String(tab.id))
  }

  const handleDragEnd = () => {
    setDraggedTab(null)
    setDragOverTabId(null)
    autoScrollSpeedRef.current = 0
  }

  const handleDragOver = (e: React.DragEvent, tab: Tab) => {
    e.preventDefault()
    if (!draggedTab || draggedTab.id === tab.id) return

    const rect = e.currentTarget.getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    const pos = e.clientY < midY ? "before" : "after"

    if (dragOverTabId !== tab.id || dragPosition !== pos) {
      setDragOverTabId(tab.id!)
      setDragPosition(pos)
    }
  }

  const handleDrop = async (e: React.DragEvent, targetTab: Tab) => {
    e.preventDefault()
    setDragOverTabId(null)
    autoScrollSpeedRef.current = 0

    if (!draggedTab || draggedTab.id === targetTab.id) return

    const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE
    let dropIndex = targetTab.index
    if (dragPosition === "after") {
      dropIndex += 1
    }

    if (draggedTab.groupId !== targetTab.groupId) {
      if (targetTab.groupId === noneGroupId) {
        await chrome.tabs.ungroup(draggedTab.id!)
      } else {
        await chrome.tabs.group({
          tabIds: draggedTab.id!,
          groupId: targetTab.groupId
        })
        if (settings.keepBrowserGroupsCollapsed) {
          await chrome.tabGroups
            .update(targetTab.groupId, { collapsed: true })
            .catch(() => {})
        }
      }
    }
    await chrome.tabs.move(draggedTab.id!, { index: dropIndex })
    setDraggedTab(null)
    loadData()
  }

  const handleTabDropOnHeader = async (queue: Queue) => {
    if (!draggedTab || !draggedTab.id) return
    if (draggedTab.groupId !== queue.group.id) {
      await chrome.tabs.group({
        tabIds: draggedTab.id,
        groupId: queue.group.id
      })
      if (settings.keepBrowserGroupsCollapsed) {
        await chrome.tabGroups
          .update(queue.group.id, { collapsed: true })
          .catch(() => {})
      }
      showToast(`Moved to "${queue.group.title || "Unnamed"}"`)
    }
    setDraggedTab(null)
    loadData()
  }

  const handleDropToUngroup = async () => {
    if (!draggedTab || !draggedTab.id) return
    if (draggedTab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE) {
      await chrome.tabs.ungroup(draggedTab.id)
      showToast("Removed from queue")
    }
    setDraggedTab(null)
    loadData()
  }

  const handleKeyboardMove = async (tab: Tab, direction: "up" | "down") => {
    if (!tab.id) return
    const queue = queues.find((q) => q.group.id === tab.groupId)
    if (!queue) return
    const idx = queue.tabs.findIndex((t) => t.id === tab.id)
    const targetIdx = direction === "up" ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= queue.tabs.length) return
    const targetTab = queue.tabs[targetIdx]
    await chrome.tabs.move(tab.id, { index: targetTab.index })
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

  const handleContextMenu = (e: React.MouseEvent, tab: Tab) => {
    setContextMenu({ x: e.clientX, y: e.clientY, tab })
  }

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
        totalTabs={totalTabs}
        loadedTabs={loadedTabs}
        statsDisplayLocation={settings.statsDisplayLocation}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {view === "settings" ? (
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3 min-w-0">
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
            className="flex-1 overflow-y-auto overflow-x-hidden px-2 pt-0 pb-2 relative min-w-0">
            {queues.length === 0 && ungroupedTabs.length === 0 && (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4 text-muted-foreground space-y-2">
                <p className="text-sm font-medium text-foreground/90">
                  No YouTube tabs yet
                </p>
                <p className="text-xs leading-relaxed">
                  Open a YouTube video or press{" "}
                  <span className="font-semibold text-foreground">+ Queue</span>{" "}
                  below to start.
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

            {filteredQueues.map((queue) => {
              const isCollapsed = hasActiveFilter
                ? false
                : collapsedGroupIds.has(queue.group.id)

              return (
                <QueueItem
                  key={queue.group.id}
                  queue={queue}
                  isDark={isDark}
                  editingGroupId={editingGroupId}
                  editTitle={editTitle}
                  activeTabId={activeTabId}
                  dragOverTabId={dragOverTabId}
                  dragPosition={dragPosition}
                  isDraggingTab={isDraggingTab}
                  draggedQueueId={draggedQueueId}
                  dragOverQueueId={dragOverQueueId}
                  queueDragPosition={queueDragPosition}
                  isCollapsed={isCollapsed}
                  stickyHeaders={settings.stickyQueueHeaders && !hasActiveFilter}
                  showAudioIndicator={settings.showAudioIndicator}
                  showQueueColorTint={settings.showQueueColorTint}
                  showActiveQueueColorIndicator={
                    settings.showActiveQueueColorIndicator
                  }
                  tabViewMode={settings.tabViewMode}
                  tabMemoryMap={tabMemoryMap}
                  playbackStateMap={playbackStateMap}
                  fetchTabMemory={fetchTabMemory}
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
                  archiveQueue={archiveQueue}
                  deleteQueue={deleteQueue}
                  handleQueueDragStart={handleQueueDragStart}
                  handleQueueDragOver={handleQueueDragOver}
                  handleQueueDragLeave={handleQueueDragLeave}
                  handleQueueDragEnd={handleQueueDragEnd}
                  handleQueueDrop={handleQueueDrop}
                  handleTabDropOnHeader={handleTabDropOnHeader}
                  handleDragStart={handleDragStart}
                  handleDragOver={handleDragOver}
                  handleDragLeave={() => setDragOverTabId(null)}
                  handleDragEnd={handleDragEnd}
                  handleDrop={handleDrop}
                  handleGoToTab={handleGoToTab}
                  handleKeyboardMove={handleKeyboardMove}
                  closeTab={closeTab}
                  unloadTab={unloadTab}
                  toggleMuteTab={toggleMuteTab}
                  togglePlayPauseTab={togglePlayPauseTab}
                  onContextMenu={handleContextMenu}
                />
              )
            })}

            <UngroupedTabsSection
              tabs={filteredUngrouped}
              hasQueues={filteredQueues.length > 0}
              isDraggingGroupedTab={isDraggingGroupedTab}
              tabViewMode={settings.tabViewMode}
              showAudioIndicator={settings.showAudioIndicator}
              closeButtonBehavior={settings.closeButtonBehavior}
              activeTabId={activeTabId}
              dragOverTabId={dragOverTabId}
              dragPosition={dragPosition}
              tabMemoryMap={tabMemoryMap}
              playbackStateMap={playbackStateMap}
              fetchTabMemory={fetchTabMemory}
              onDropToUngroup={handleDropToUngroup}
              handleDragStart={handleDragStart}
              handleDragOver={handleDragOver}
              handleDragLeave={() => setDragOverTabId(null)}
              handleDragEnd={handleDragEnd}
              handleDrop={handleDrop}
              handleGoToTab={handleGoToTab}
              closeTab={closeTab}
              unloadTab={unloadTab}
              toggleMuteTab={toggleMuteTab}
              togglePlayPauseTab={togglePlayPauseTab}
              onContextMenu={handleContextMenu}
            />

            <SavedQueuesSection
              savedQueues={savedQueues}
              onRestore={handleRestoreSavedQueue}
              onCopyMarkdown={handleCopySavedMarkdown}
              onDelete={handleDeleteSavedQueue}
            />
          </main>

          {/* Non-blocking status toast */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="absolute bottom-14 left-1/2 -translate-x-1/2 z-50 bg-popover text-popover-foreground border border-border px-3 py-1 rounded-full shadow-lg text-[11.5px] font-medium whitespace-nowrap pointer-events-none">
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
            statsDisplayLocation={settings.statsDisplayLocation}
            showScrollHelperButtons={settings.showScrollHelperButtons}
            scrollDirection={scrollDirection}
            onScrollClick={handleScrollClick}
            onOpenNewYoutubeTab={handleOpenNewYoutubeTab}
            onUnloadAllOtherTabs={handleUnloadAllOtherTabs}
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
