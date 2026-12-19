import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { VIDEO_TITLE_CACHE_KEY } from "../lib/playlist"
import { Queue, Tab } from "../lib/types"
import { debounce, extractVideoId, getYoutubePageType } from "../lib/utils"

const AVATAR_CACHE_KEY = "ytPageImageCache"

function normalizePageKey(url?: string): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.pathname === "/playlist") {
      const list = parsed.searchParams.get("list")
      return list ? `playlist:${list}` : null
    }
    // Canonical channel key (strip /videos, /shorts, /streams, etc.)
    const match = parsed.pathname.match(
      /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/
    )
    return match ? `channel:${match[1].toLowerCase()}` : parsed.pathname
  } catch {
    return null
  }
}

async function fetchYoutubePageImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: "omit" })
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

export function useQueuesData() {
  const [queues, setQueues] = useState<Queue[]>([])
  const [ungroupedTabs, setUngroupedTabs] = useState<Tab[]>([])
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
  const [playbackStateMap, setPlaybackStateMap] = useState<
    Record<number, boolean>
  >({})

  const avatarCacheRef = useRef<Record<string, string>>({})
  const inFlightKeysRef = useRef<Set<string>>(new Set())

  // Load persistent avatar & video title caches and keep titles synced
  useEffect(() => {
    chrome.storage.local.get(
      { [AVATAR_CACHE_KEY]: {}, [VIDEO_TITLE_CACHE_KEY]: {} },
      (res) => {
        const cachedAvatars = res[AVATAR_CACHE_KEY]
        if (cachedAvatars && typeof cachedAvatars === "object") {
          avatarCacheRef.current = cachedAvatars as Record<string, string>
        }
        const cachedTitles = res[VIDEO_TITLE_CACHE_KEY]
        if (cachedTitles && typeof cachedTitles === "object") {
          setVideoTitleMap(cachedTitles as Record<string, string>)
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
    }

    chrome.storage.onChanged.addListener(onStorageChange)
    return () => chrome.storage.onChanged.removeListener(onStorageChange)
  }, [])

  const persistPageImage = useCallback(
    (tabId: number, key: string | null, imageUrl: string) => {
      if (key && avatarCacheRef.current[key] !== imageUrl) {
        avatarCacheRef.current = { ...avatarCacheRef.current, [key]: imageUrl }
        chrome.storage.local.set({ [AVATAR_CACHE_KEY]: avatarCacheRef.current })
      }
      setPageImageMap((prev) =>
        prev[tabId] === imageUrl ? prev : { ...prev, [tabId]: imageUrl }
      )
    },
    []
  )

  const resolvePageImage = useCallback(
    async (tab: Tab) => {
      if (!tab.id) return
      const url = tab.url || tab.pendingUrl
      if (!url) return
      const type = getYoutubePageType(url)
      if (type !== "channel" && type !== "playlist") return

      const key = normalizePageKey(url)
      if (key && avatarCacheRef.current[key]) {
        const cached = avatarCacheRef.current[key]
        setPageImageMap((prev) =>
          prev[tab.id!] === cached ? prev : { ...prev, [tab.id!]: cached }
        )
        return
      }

      if (key && inFlightKeysRef.current.has(key)) return
      if (key) inFlightKeysRef.current.add(key)

      try {
        // 1. Try active content script if tab is loaded
        if (!tab.discarded) {
          try {
            const imgRes = await chrome.tabs.sendMessage(tab.id, {
              action: "getPageImage"
            })
            if (imgRes?.imageUrl) {
              persistPageImage(tab.id, key, imgRes.imageUrl)
              return
            }
          } catch {
            // Tab may not have content script injected yet
          }
        }

        // 2. Fallback: fetch page metadata directly without waking sleeping tabs
        const fetched = await fetchYoutubePageImage(url)
        if (fetched) {
          persistPageImage(tab.id, key, fetched)
        }
      } finally {
        if (key) inFlightKeysRef.current.delete(key)
      }
    },
    [persistPageImage]
  )

  const fetchTabDetails = useCallback(
    async (tabId: number) => {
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
        // Tab might be sleeping
      }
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
        // Ignore tabs without content script
      }
      try {
        const tab = await chrome.tabs.get(tabId)
        await resolvePageImage(tab)
      } catch {
        // Ignore closed tabs
      }
    },
    [resolvePageImage]
  )

  const setTabPlaying = useCallback((tabId: number, playing: boolean) => {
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
      if (tab.groupId === noneGroupId) {
        standalone.push(tab)
        continue
      }
      if (!queueMap.has(tab.groupId)) {
        const group = allGroups.find((g) => g.id === tab.groupId)
        if (!group) {
          standalone.push(tab)
          continue
        }
        queueMap.set(tab.groupId, { group, tabs: [] })
      }
      queueMap.get(tab.groupId)?.tabs.push(tab)
    }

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

    // Populate channel avatars & playlist covers (even for sleeping tabs!)
    for (const tab of allYoutubeTabs) {
      const type = getYoutubePageType(tab.url || tab.pendingUrl)
      if (type === "channel" || type === "playlist") {
        resolvePageImage(tab)
      }
    }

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
      chrome.tabGroups.onMoved
    ]
    events.forEach((e) => e?.addListener(debouncedLoadData))
    return () => {
      debouncedLoadData.cancel()
      events.forEach((e) => e?.removeListener(debouncedLoadData))
    }
  }, [loadData, debouncedLoadData])

  return {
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
  }
}
