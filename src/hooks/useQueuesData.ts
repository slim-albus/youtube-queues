import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { VIDEO_TITLE_CACHE_KEY } from "../lib/playlist"
import { Queue, Tab, TabGroup, WindowSummary } from "../lib/types"
import { debounce, extractVideoId, getYoutubePageType } from "../lib/utils"
import {
  pruneVideoMetaCache,
  VIDEO_META_CACHE_KEY,
  VIDEO_META_TTL_MS,
  VideoMetadata
} from "../lib/video-metadata"
import {
  WATCH_PROGRESS_CACHE_KEY,
  WatchProgressEntry
} from "../lib/watch-progress"

const AVATAR_CACHE_KEY = "ytPageImageCache"
const MAX_CONCURRENT_META_FETCHES = 2
const RATE_LIMIT_COOLDOWN_MS = 10 * 60 * 1000

let youtubeFetchCooldownUntil = 0

function isYoutubeRateLimited(): boolean {
  return Date.now() < youtubeFetchCooldownUntil
}

function noteYoutubeRateLimit(): void {
  youtubeFetchCooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS
}

function normalizePageKey(url?: string): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.pathname === "/playlist") {
      const list = parsed.searchParams.get("list")
      return list ? `playlist:${list}` : null
    }
    const match = parsed.pathname.match(
      /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/
    )
    return match ? `channel:${match[1].toLowerCase()}` : parsed.pathname
  } catch {
    return null
  }
}

async function fetchYoutubePageImage(url: string): Promise<string | null> {
  if (isYoutubeRateLimited()) return null
  try {
    const res = await fetch(url, { credentials: "omit", redirect: "manual" })
    if (res.type === "opaqueredirect" || res.status === 429 || res.status === 403) {
      noteYoutubeRateLimit()
      return null
    }
    if (!res.ok) return null
    const html = await res.text()
    const ogMatch = html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    )
    if (ogMatch?.[1]?.startsWith("http")) return ogMatch[1]
    const linkMatch = html.match(
      /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
    )
    if (linkMatch?.[1]?.startsWith("http")) return linkMatch[1]
  } catch {
    // Network error or blocked
  }
  return null
}

/**
 * Fetches lightweight video info via YouTube's official oEmbed JSON endpoint
 * (avoids scraping /watch HTML pages and triggering Google /sorry redirects).
 */
async function fetchYoutubeVideoMetadata(
  videoId: string
): Promise<VideoMetadata | null> {
  if (isYoutubeRateLimited()) return null
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
    const res = await fetch(oembedUrl, {
      credentials: "omit",
      redirect: "manual"
    })
    if (res.type === "opaqueredirect" || res.status === 429 || res.status === 403) {
      noteYoutubeRateLimit()
      return null
    }
    if (!res.ok) return null
    const json = (await res.json()) as {
      title?: string
      author_name?: string
      author_url?: string
    }
    if (!json.title && !json.author_name && !json.author_url) return null
    return {
      videoId,
      title: json.title?.trim() || undefined,
      channelName: json.author_name?.trim() || undefined,
      channelUrl: json.author_url?.trim() || undefined,
      fetchedAt: Date.now()
    }
  } catch {
    return null
  }
}

function sameWindowSummaries(a: WindowSummary[], b: WindowSummary[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const y = b[i]
    if (
      x.id !== y.id ||
      x.index !== y.index ||
      x.isCurrent !== y.isCurrent ||
      x.isFocused !== y.isFocused ||
      x.queueCount !== y.queueCount ||
      x.tabCount !== y.tabCount
    ) {
      return false
    }
  }
  return true
}

function sameTabSnapshot(a: Tab, b: Tab): boolean {
  return (
    a.id === b.id &&
    a.index === b.index &&
    a.groupId === b.groupId &&
    a.windowId === b.windowId &&
    a.title === b.title &&
    a.url === b.url &&
    a.pendingUrl === b.pendingUrl &&
    a.discarded === b.discarded &&
    a.audible === b.audible &&
    a.mutedInfo?.muted === b.mutedInfo?.muted &&
    a.favIconUrl === b.favIconUrl
  )
}

function sameGroupSnapshot(a: TabGroup, b: TabGroup): boolean {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.color === b.color &&
    a.collapsed === b.collapsed &&
    a.windowId === b.windowId
  )
}

function reuseTabs(prev: Tab[], next: Tab[]): Tab[] {
  if (prev.length === next.length) {
    let allSame = true
    for (let i = 0; i < next.length; i++) {
      if (!sameTabSnapshot(prev[i], next[i])) {
        allSame = false
        break
      }
    }
    if (allSame) return prev
  }
  const prevById = new Map<number, Tab>()
  for (const t of prev) {
    if (t.id !== undefined) prevById.set(t.id, t)
  }
  return next.map((t) => {
    const old = t.id !== undefined ? prevById.get(t.id) : undefined
    return old && sameTabSnapshot(old, t) ? old : t
  })
}

function reuseQueues(prev: Queue[], next: Queue[]): Queue[] {
  const prevById = new Map<number, Queue>()
  for (const q of prev) prevById.set(q.group.id, q)

  let allSame = prev.length === next.length
  const merged = next.map((q, idx) => {
    const old = prevById.get(q.group.id)
    if (!old) {
      allSame = false
      return q
    }
    const group = sameGroupSnapshot(old.group, q.group) ? old.group : q.group
    const tabs = reuseTabs(old.tabs, q.tabs)
    if (group === old.group && tabs === old.tabs) {
      if (prev[idx]?.group.id !== q.group.id) allSame = false
      return old
    }
    allSame = false
    return { group, tabs }
  })

  return allSame ? prev : merged
}

function pruneMapByIds<V>(
  map: Record<number, V>,
  liveIds: Set<number>
): Record<number, V> {
  let pruned = false
  for (const key of Object.keys(map)) {
    if (!liveIds.has(Number(key))) {
      pruned = true
      break
    }
  }
  if (!pruned) return map
  const next: Record<number, V> = {}
  for (const key of Object.keys(map)) {
    const id = Number(key)
    if (liveIds.has(id)) next[id] = map[id]
  }
  return next
}

export function useQueuesData() {
  const [queues, setQueues] = useState<Queue[]>([])
  const [ungroupedTabs, setUngroupedTabs] = useState<Tab[]>([])
  const [windows, setWindows] = useState<WindowSummary[]>([])
  const [activeTabId, setActiveTabId] = useState<number | null>(null)
  const [totalTabs, setTotalTabs] = useState(0)
  const [loadedTabs, setLoadedTabs] = useState(0)

  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(
    new Set()
  )
  const hasInitializedCollapseRef = useRef(false)

  const [tabMemoryMap, setTabMemoryMap] = useState<Record<number, number>>({})
  const [pageImageMap, setPageImageMap] = useState<Record<number, string>>({})
  const [videoTitleMap, setVideoTitleMap] = useState<Record<string, string>>({})
  const [videoMetaMap, setVideoMetaMap] = useState<Record<string, VideoMetadata>>({})
  const [watchProgressMap, setWatchProgressMap] = useState<
    Record<string, WatchProgressEntry>
  >({})
  const [playbackStateMap, setPlaybackStateMap] = useState<
    Record<number, boolean>
  >({})

  const avatarCacheRef = useRef<Record<string, string>>({})
  const avatarPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  )
  const videoMetaCacheRef = useRef<Record<string, VideoMetadata>>({})
  const videoMetaPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  )
  const inFlightKeysRef = useRef<Set<string>>(new Set())
  const failedKeysRef = useRef<Set<string>>(new Set())
  const inFlightVideoMetaRef = useRef<Set<string>>(new Set())
  const failedVideoMetaRef = useRef<Set<string>>(new Set())
  const queuedVideoMetaIdsRef = useRef<Set<string>>(new Set())
  const videoMetaQueueRef = useRef<{ tabId?: number; videoId: string; discarded?: boolean }[]>([])
  const activeVideoMetaFetchesRef = useRef(0)
  const probedPlaybackIdsRef = useRef<Set<number>>(new Set())
  const activeFetchesRef = useRef(0)
  const fetchQueueRef = useRef<Tab[]>([])

  // Load persistent avatar, title, and video metadata caches
  useEffect(() => {
    chrome.storage.local.get(
      {
        [AVATAR_CACHE_KEY]: {},
        [VIDEO_TITLE_CACHE_KEY]: {},
        [VIDEO_META_CACHE_KEY]: {},
        [WATCH_PROGRESS_CACHE_KEY]: {}
      },
      (res) => {
        const cachedAvatars = res[AVATAR_CACHE_KEY]
        if (cachedAvatars && typeof cachedAvatars === "object") {
          avatarCacheRef.current = cachedAvatars as Record<string, string>
        }
        const cachedTitles = res[VIDEO_TITLE_CACHE_KEY]
        if (cachedTitles && typeof cachedTitles === "object") {
          setVideoTitleMap(cachedTitles as Record<string, string>)
        }
        const cachedMeta = res[VIDEO_META_CACHE_KEY]
        if (cachedMeta && typeof cachedMeta === "object") {
          const typed = cachedMeta as Record<string, VideoMetadata>
          videoMetaCacheRef.current = typed
          setVideoMetaMap(typed)
        }
        const cachedProgress = res[WATCH_PROGRESS_CACHE_KEY]
        if (cachedProgress && typeof cachedProgress === "object") {
          setWatchProgressMap(
            cachedProgress as Record<string, WatchProgressEntry>
          )
        }
      }
    )

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== "local") return
      const titleChange = changes[VIDEO_TITLE_CACHE_KEY]
      if (titleChange?.newValue && typeof titleChange.newValue === "object") {
        setVideoTitleMap(titleChange.newValue as Record<string, string>)
      }
      const progressChange = changes[WATCH_PROGRESS_CACHE_KEY]
      if (
        progressChange?.newValue &&
        typeof progressChange.newValue === "object"
      ) {
        setWatchProgressMap(
          progressChange.newValue as Record<string, WatchProgressEntry>
        )
      }
      const metaChange = changes[VIDEO_META_CACHE_KEY]
      if (metaChange?.newValue && typeof metaChange.newValue === "object") {
        const typed = metaChange.newValue as Record<string, VideoMetadata>
        videoMetaCacheRef.current = typed
        setVideoMetaMap(typed)
      }
    }

    chrome.storage.onChanged.addListener(onStorageChange)
    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange)
      if (avatarPersistTimerRef.current) {
        clearTimeout(avatarPersistTimerRef.current)
      }
      if (videoMetaPersistTimerRef.current) {
        clearTimeout(videoMetaPersistTimerRef.current)
      }
    }
  }, [])

  const scheduleVideoMetaPersist = useCallback(() => {
    if (videoMetaPersistTimerRef.current) return
    videoMetaPersistTimerRef.current = setTimeout(() => {
      videoMetaPersistTimerRef.current = null
      const pruned = pruneVideoMetaCache(videoMetaCacheRef.current)
      videoMetaCacheRef.current = pruned
      chrome.storage.local.set({ [VIDEO_META_CACHE_KEY]: pruned })
    }, 600)
  }, [])

  const persistVideoMeta = useCallback(
    (meta: VideoMetadata) => {
      const prev = videoMetaCacheRef.current[meta.videoId]
      const merged: VideoMetadata = {
        ...prev,
        ...meta,
        title: meta.title || prev?.title,
        channelName: meta.channelName || prev?.channelName,
        channelUrl: meta.channelUrl || prev?.channelUrl,
        viewCount: meta.viewCount || prev?.viewCount,
        publishedText: meta.publishedText || prev?.publishedText,
        duration: meta.duration || prev?.duration,
        fetchedAt: Date.now()
      }
      videoMetaCacheRef.current[meta.videoId] = merged
      scheduleVideoMetaPersist()
      setVideoMetaMap((curr) =>
        curr[meta.videoId] === merged
          ? curr
          : { ...curr, [meta.videoId]: merged }
      )
    },
    [scheduleVideoMetaPersist]
  )

  const drainVideoMetaQueue = useCallback(() => {
    while (
      activeVideoMetaFetchesRef.current < MAX_CONCURRENT_META_FETCHES &&
      videoMetaQueueRef.current.length > 0
    ) {
      const req = videoMetaQueueRef.current.shift()!
      const { videoId, tabId, discarded } = req
      queuedVideoMetaIdsRef.current.delete(videoId)
      const cached = videoMetaCacheRef.current[videoId]
      const hasFreshFullMeta =
        cached &&
        Date.now() - cached.fetchedAt < VIDEO_META_TTL_MS &&
        (!cached.channelName || Boolean(cached.channelUrl))
      if (
        hasFreshFullMeta ||
        inFlightVideoMetaRef.current.has(videoId) ||
        failedVideoMetaRef.current.has(videoId)
      ) {
        continue
      }

      inFlightVideoMetaRef.current.add(videoId)
      activeVideoMetaFetchesRef.current++

      ;(async () => {
        try {
          if (tabId !== undefined && !discarded) {
            try {
              const res = await chrome.tabs.sendMessage(tabId, {
                action: "getVideoMetadata"
              })
              if (res?.metadata) {
                persistVideoMeta(res.metadata as VideoMetadata)
                return
              }
            } catch {
              // Fall back to watch-page fetch if content script isn't ready
            }
          }

          const fetched = await fetchYoutubeVideoMetadata(videoId)
          if (fetched) {
            persistVideoMeta(fetched)
          } else if (!isYoutubeRateLimited()) {
            failedVideoMetaRef.current.add(videoId)
          }
        } finally {
          inFlightVideoMetaRef.current.delete(videoId)
          activeVideoMetaFetchesRef.current--
          drainVideoMetaQueue()
        }
      })()
    }
  }, [persistVideoMeta])

  const fetchVideoMeta = useCallback(
    (tab: Tab) => {
      const videoId = extractVideoId(tab.url || tab.pendingUrl)
      if (!videoId) return
      const cached = videoMetaCacheRef.current[videoId]
      const hasFreshFullMeta =
        cached &&
        Date.now() - cached.fetchedAt < VIDEO_META_TTL_MS &&
        (!cached.channelName || Boolean(cached.channelUrl))
      if (hasFreshFullMeta) return
      if (
        isYoutubeRateLimited() ||
        inFlightVideoMetaRef.current.has(videoId) ||
        failedVideoMetaRef.current.has(videoId) ||
        queuedVideoMetaIdsRef.current.has(videoId)
      ) {
        return
      }
      queuedVideoMetaIdsRef.current.add(videoId)
      videoMetaQueueRef.current.push({
        tabId: tab.id,
        videoId,
        discarded: tab.discarded
      })
      drainVideoMetaQueue()
    },
    [drainVideoMetaQueue]
  )

  const scheduleAvatarPersist = useCallback(() => {
    if (avatarPersistTimerRef.current) return
    avatarPersistTimerRef.current = setTimeout(() => {
      avatarPersistTimerRef.current = null
      chrome.storage.local.set({ [AVATAR_CACHE_KEY]: avatarCacheRef.current })
    }, 500)
  }, [])

  const persistPageImage = useCallback(
    (tabId: number, key: string | null, imageUrl: string) => {
      if (key && avatarCacheRef.current[key] !== imageUrl) {
        avatarCacheRef.current[key] = imageUrl
        scheduleAvatarPersist()
      }
      setPageImageMap((prev) =>
        prev[tabId] === imageUrl ? prev : { ...prev, [tabId]: imageUrl }
      )
    },
    [scheduleAvatarPersist]
  )

  const drainFetchQueue = useCallback(() => {
    while (
      activeFetchesRef.current < MAX_CONCURRENT_META_FETCHES &&
      fetchQueueRef.current.length > 0
    ) {
      const tab = fetchQueueRef.current.shift()!
      const tabId = tab.id
      const url = tab.url || tab.pendingUrl
      if (!tabId || !url) continue

      const key = normalizePageKey(url)
      if (
        !key ||
        avatarCacheRef.current[key] ||
        inFlightKeysRef.current.has(key) ||
        failedKeysRef.current.has(key)
      ) {
        continue
      }

      inFlightKeysRef.current.add(key)
      activeFetchesRef.current++

      ;(async () => {
        try {
          if (!tab.discarded) {
            try {
              const imgRes = await chrome.tabs.sendMessage(tabId, {
                action: "getPageImage"
              })
              if (imgRes?.imageUrl) {
                persistPageImage(tabId, key, imgRes.imageUrl)
                return
              }
            } catch {
              // Tab may not have content script injected yet
            }
          }

          const fetched = await fetchYoutubePageImage(url)
          if (fetched) {
            persistPageImage(tabId, key, fetched)
          } else {
            failedKeysRef.current.add(key)
          }
        } finally {
          inFlightKeysRef.current.delete(key)
          activeFetchesRef.current--
          drainFetchQueue()
        }
      })()
    }
  }, [persistPageImage])

  const resolvePageImage = useCallback(
    (tab: Tab) => {
      const tabId = tab.id
      const url = tab.url || tab.pendingUrl
      if (!tabId || !url) return
      const type = getYoutubePageType(url)
      if (type !== "channel" && type !== "playlist") return

      const key = normalizePageKey(url)
      if (!key) return

      const cached = avatarCacheRef.current[key]
      if (cached) {
        setPageImageMap((prev) =>
          prev[tabId] === cached ? prev : { ...prev, [tabId]: cached }
        )
        return
      }

      if (inFlightKeysRef.current.has(key) || failedKeysRef.current.has(key)) {
        return
      }

      fetchQueueRef.current.push(tab)
      drainFetchQueue()
    },
    [drainFetchQueue]
  )

  const fetchTabDetails = useCallback(
    async (tabId: number) => {
      let tab: Tab | null = null
      try {
        tab = await chrome.tabs.get(tabId)
      } catch {
        return
      }

      // Skip expensive IPC on sleeping tabs
      if (!tab.discarded) {
        try {
          const res = await chrome.tabs.sendMessage(tabId, {
            action: "getMemory"
          })
          if (res?.usedJSHeapSize) {
            const mb = Math.round(res.usedJSHeapSize / (1024 * 1024))
            setTabMemoryMap((prev) =>
              prev[tabId] === mb ? prev : { ...prev, [tabId]: mb }
            )
          }
        } catch {
          // Content script may not be loaded
        }

        if (extractVideoId(tab.url)) {
          try {
            const playRes = await chrome.tabs.sendMessage(tabId, {
              action: "getPlaybackState"
            })
            if (playRes?.hasVideo) {
              const playing = !playRes.paused
              setPlaybackStateMap((prev) =>
                prev[tabId] === playing ? prev : { ...prev, [tabId]: playing }
              )
            }
          } catch {
            // Content script may not be loaded
          }
        }
      }

      resolvePageImage(tab)
      fetchVideoMeta(tab)
    },
    [resolvePageImage, fetchVideoMeta]
  )

  const setTabPlaying = useCallback((tabId: number, playing: boolean) => {
    probedPlaybackIdsRef.current.add(tabId)
    setPlaybackStateMap((prev) =>
      prev[tabId] === playing ? prev : { ...prev, [tabId]: playing }
    )
  }, [])

  useEffect(() => {
    const onMessage = (
      request: { action?: string; paused?: boolean },
      sender: chrome.runtime.MessageSender
    ) => {
      if (request?.action === "playbackStateChanged" && sender.tab?.id) {
        setTabPlaying(sender.tab.id, !request.paused)
      }
    }
    chrome.runtime.onMessage.addListener(onMessage)
    return () => chrome.runtime.onMessage.removeListener(onMessage)
  }, [setTabPlaying])

  const loadData = useCallback(async () => {
    const [allGroups, allYoutubeTabs, activeTabs, allWindows, currentWindow] =
      await Promise.all([
        chrome.tabGroups.query({}),
        chrome.tabs.query({ url: "*://*.youtube.com/*" }),
        chrome.tabs.query({ active: true, currentWindow: true }),
        chrome.windows.getAll({ windowTypes: ["normal"] }),
        chrome.windows.getCurrent().catch(() => null)
      ])

    const liveIds = new Set<number>()
    let activeCount = 0
    for (const tab of allYoutubeTabs) {
      if (tab.id !== undefined) liveIds.add(tab.id)
      if (!tab.discarded) activeCount++
    }

    setTotalTabs(allYoutubeTabs.length)
    setLoadedTabs(activeCount)

    const currentActiveId = activeTabs[0]?.id ?? null
    setActiveTabId((prev) => (prev === currentActiveId ? prev : currentActiveId))

    if (!hasInitializedCollapseRef.current) {
      const initialCollapsed = new Set<number>()
      for (const group of allGroups) {
        if (group.collapsed) initialCollapsed.add(group.id)
      }
      setCollapsedGroupIds(initialCollapsed)
      hasInitializedCollapseRef.current = true
    }

    const groupById = new Map<number, TabGroup>()
    for (const group of allGroups) groupById.set(group.id, group)

    const queueMap = new Map<number, Queue>()
    const standalone: Tab[] = []
    const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE
    const avatarBatchUpdates: Record<number, string> = {}
    let hasAvatarBatch = false
    const playbackToProbe: number[] = []

    for (const tab of allYoutubeTabs) {
      const tabUrl = tab.url || tab.pendingUrl
      const pageType = getYoutubePageType(tabUrl)

      // Fast-path cache lookup for channel/playlist images without IPC/fetch
      if (tab.id && (pageType === "channel" || pageType === "playlist")) {
        const key = normalizePageKey(tabUrl)
        const cached = key ? avatarCacheRef.current[key] : undefined
        if (cached) {
          avatarBatchUpdates[tab.id] = cached
          hasAvatarBatch = true
        } else {
          resolvePageImage(tab)
        }
      }

      // Probe playback state only once per newly loaded video tab
      if (
        tab.id &&
        !tab.discarded &&
        pageType === "video" &&
        !probedPlaybackIdsRef.current.has(tab.id)
      ) {
        probedPlaybackIdsRef.current.add(tab.id)
        playbackToProbe.push(tab.id)
      }

      if (tab.groupId === noneGroupId) {
        standalone.push(tab)
        continue
      }
      let queue = queueMap.get(tab.groupId)
      if (!queue) {
        const group = groupById.get(tab.groupId)
        if (!group) {
          standalone.push(tab)
          continue
        }
        queue = { group, tabs: [] }
        queueMap.set(tab.groupId, queue)
      }
      queue.tabs.push(tab)
    }

    const orderedQueues = Array.from(queueMap.values())
      .map((q) => ({
        group: q.group,
        tabs: q.tabs.sort((a, b) => a.index - b.index)
      }))
      .sort((a, b) => (a.tabs[0]?.index ?? 0) - (b.tabs[0]?.index ?? 0))

    standalone.sort((a, b) => a.index - b.index)

    // Summarize queue & YouTube tab counts per normal Chrome window (stable ID order)
    const queueCountByWin = new Map<number, number>()
    const tabCountByWin = new Map<number, number>()
    for (const q of orderedQueues) {
      queueCountByWin.set(
        q.group.windowId,
        (queueCountByWin.get(q.group.windowId) || 0) + 1
      )
    }
    for (const t of allYoutubeTabs) {
      tabCountByWin.set(t.windowId, (tabCountByWin.get(t.windowId) || 0) + 1)
    }
    const currentWinId = currentWindow?.id ?? activeTabs[0]?.windowId
    const sortedWindows = allWindows
      .filter((w): w is chrome.windows.Window & { id: number } => w.id !== undefined)
      .sort((a, b) => a.id - b.id)
      .map(
        (w, idx): WindowSummary => ({
          id: w.id,
          index: idx + 1,
          isCurrent: w.id === currentWinId,
          isFocused: Boolean(w.focused),
          queueCount: queueCountByWin.get(w.id) || 0,
          tabCount: tabCountByWin.get(w.id) || 0
        })
      )

    setQueues((prev) => reuseQueues(prev, orderedQueues))
    setUngroupedTabs((prev) => reuseTabs(prev, standalone))
    setWindows((prev) =>
      sameWindowSummaries(prev, sortedWindows) ? prev : sortedWindows
    )

    // Prune closed tabs from in-memory caches so RAM never leaks
    setTabMemoryMap((prev) => pruneMapByIds(prev, liveIds))
    setPlaybackStateMap((prev) => pruneMapByIds(prev, liveIds))
    setPageImageMap((prev) => {
      const pruned = pruneMapByIds(prev, liveIds)
      if (!hasAvatarBatch) return pruned
      let changed = pruned !== prev
      const next = changed ? pruned : { ...prev }
      for (const [idStr, url] of Object.entries(avatarBatchUpdates)) {
        const id = Number(idStr)
        if (next[id] !== url) {
          next[id] = url
          changed = true
        }
      }
      return changed ? next : prev
    })

    for (const id of probedPlaybackIdsRef.current) {
      if (!liveIds.has(id)) probedPlaybackIdsRef.current.delete(id)
    }

    if (playbackToProbe.length > 0) {
      const probeBatch = playbackToProbe.slice(0, 20)
      for (let i = 20; i < playbackToProbe.length; i++) {
        probedPlaybackIdsRef.current.delete(playbackToProbe[i])
      }
      Promise.all(
        probeBatch.map(async (id) => {
          try {
            const res = await chrome.tabs.sendMessage(id, {
              action: "getPlaybackState"
            })
            if (res?.hasVideo) return [id, !res.paused] as const
          } catch {
            // Content script not ready yet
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
  }, [resolvePageImage])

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
      chrome.tabGroups.onMoved,
      chrome.windows.onCreated,
      chrome.windows.onRemoved
    ]
    const onWindowFocusChanged = (windowId: number) => {
      if (windowId === chrome.windows.WINDOW_ID_NONE) return
      debouncedLoadData()
    }
    events.forEach((e) => e?.addListener(debouncedLoadData))
    chrome.windows.onFocusChanged?.addListener(onWindowFocusChanged)
    return () => {
      debouncedLoadData.cancel()
      events.forEach((e) => e?.removeListener(debouncedLoadData))
      chrome.windows.onFocusChanged?.removeListener(onWindowFocusChanged)
    }
  }, [loadData, debouncedLoadData])

  return {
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
  }
}
