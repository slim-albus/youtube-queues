import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Queue, Tab } from "../lib/types"
import { debounce, extractVideoId, getYoutubePageType } from "../lib/utils"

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
  const [playbackStateMap, setPlaybackStateMap] = useState<
    Record<number, boolean>
  >({})

  const fetchTabDetails = useCallback(async (tabId: number) => {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { action: "getMemory" })
      if (res?.usedJSHeapSize) {
        const mb = Math.round(res.usedJSHeapSize / (1024 * 1024))
        setTabMemoryMap((prev) =>
          prev[tabId] === mb ? prev : { ...prev, [tabId]: mb }
        )
      }
    } catch {
      // Tab might be sleeping or without content script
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
      const imgRes = await chrome.tabs.sendMessage(tabId, {
        action: "getPageImage"
      })
      if (imgRes?.imageUrl) {
        setPageImageMap((prev) =>
          prev[tabId] === imgRes.imageUrl
            ? prev
            : { ...prev, [tabId]: imgRes.imageUrl }
        )
      }
    } catch {
      // Ignore tabs without content script
    }
  }, [])

  const setTabPlaying = useCallback((tabId: number, playing: boolean) => {
    setPlaybackStateMap((prev) =>
      prev[tabId] === playing ? prev : { ...prev, [tabId]: playing }
    )
  }, [])

  useEffect(() => {
    const onMessage = (
      request: any,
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

    const loadedVideoTabIds = allYoutubeTabs
      .filter((t) => t.id && !t.discarded && extractVideoId(t.url))
      .map((t) => t.id!)

    const loadedProfileOrPlaylistTabIds = allYoutubeTabs
      .filter((t) => {
        if (!t.id || t.discarded) return false
        const type = getYoutubePageType(t.url)
        return type === "channel" || type === "playlist"
      })
      .map((t) => t.id!)

    if (loadedProfileOrPlaylistTabIds.length > 0) {
      Promise.all(
        loadedProfileOrPlaylistTabIds.map(async (id) => {
          try {
            const res = await chrome.tabs.sendMessage(id, {
              action: "getPageImage"
            })
            if (res?.imageUrl) return [id, res.imageUrl as string] as const
          } catch {
            // Ignore tabs without content script
          }
          return null
        })
      ).then((results) => {
        setPageImageMap((prev) => {
          let changed = false
          const next = { ...prev }
          for (const entry of results) {
            if (!entry) continue
            const [id, url] = entry
            if (next[id] !== url) {
              next[id] = url
              changed = true
            }
          }
          return changed ? next : prev
        })
      })
    }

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
    playbackStateMap,
    fetchTabDetails,
    setTabPlaying,
    loadData
  }
}
