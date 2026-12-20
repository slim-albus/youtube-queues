import {
  extractPlaylistId,
  fetchPlaylistVideos,
  PlaylistData,
  VIDEO_TITLE_CACHE_KEY
} from "./lib/playlist"
import { AppSettings, defaultSettings } from "./lib/settings"
import { extractVideoId, isYoutubeUrl } from "./lib/utils"

let lruTabs: number[] = []
let cachedSettings: AppSettings = { ...defaultSettings }
let settingsLoaded = false

// Pending background tabs awaiting discard + 10s fallback timers
const pendingDiscard = new Set<number>()
const pendingDiscardTimers = new Map<number, ReturnType<typeof setTimeout>>()

// In-memory videoId -> tabId index to prevent duplicate race conditions
const videoIdToTabId = new Map<string, number>()
const tabIdToVideoId = new Map<number, string>()
let cacheSeedPromise: Promise<void> | null = null

// Intentional duplicate tabs allowed to coexist with duplicateCheckBehavior = "focus_existing"
const allowedDuplicateTabIds = new Map<number, string | null>()

// Tabs opened from a grouped YouTube tab whose final URL wasn't known yet
const pendingExternalCheck = new Map<number, number>()

const DISCARD_FALLBACK_MS = 10_000

async function getCachedSettings(): Promise<AppSettings> {
  if (!settingsLoaded) {
    const raw = await chrome.storage.sync.get(defaultSettings)
    cachedSettings = { ...defaultSettings, ...(raw as Partial<AppSettings>) }
    settingsLoaded = true
  }
  return cachedSettings
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync") return
  const next = { ...cachedSettings }
  for (const [key, change] of Object.entries(changes)) {
    ;(next as Record<string, unknown>)[key] = change.newValue
  }
  cachedSettings = next
  settingsLoaded = true
})

function indexTabVideo(tabId: number, url?: string): void {
  const prevVideoId = tabIdToVideoId.get(tabId)
  const nextVideoId = extractVideoId(url)

  if (prevVideoId && prevVideoId !== nextVideoId) {
    if (videoIdToTabId.get(prevVideoId) === tabId) {
      videoIdToTabId.delete(prevVideoId)
    }
    tabIdToVideoId.delete(tabId)
  }

  if (nextVideoId) {
    tabIdToVideoId.set(tabId, nextVideoId)
    if (!videoIdToTabId.has(nextVideoId)) {
      videoIdToTabId.set(nextVideoId, tabId)
    }
  }
}

function unindexTab(tabId: number): void {
  const videoId = tabIdToVideoId.get(tabId)
  if (videoId) {
    if (videoIdToTabId.get(videoId) === tabId) {
      videoIdToTabId.delete(videoId)
    }
    tabIdToVideoId.delete(tabId)
  }
}

async function ensureVideoCacheSeeded(): Promise<void> {
  if (cacheSeedPromise) return cacheSeedPromise
  cacheSeedPromise = (async () => {
    try {
      const tabs = await chrome.tabs.query({})
      videoIdToTabId.clear()
      tabIdToVideoId.clear()
      for (const tab of tabs) {
        if (tab.id) {
          indexTabVideo(tab.id, tab.url || tab.pendingUrl)
        }
      }
    } catch {
      // Ignore query errors on startup
    }
  })()
  return cacheSeedPromise
}

// Seed immediately when service worker wakes
ensureVideoCacheSeeded()

function clearPendingDiscard(tabId: number): void {
  pendingDiscard.delete(tabId)
  const timer = pendingDiscardTimers.get(tabId)
  if (timer) {
    clearTimeout(timer)
    pendingDiscardTimers.delete(tabId)
  }
}

function schedulePendingDiscard(tabId: number): void {
  pendingDiscard.add(tabId)
  const existing = pendingDiscardTimers.get(tabId)
  if (existing) clearTimeout(existing)

  // Fallback timer: discard even if YouTube kept title as "YouTube"
  const timer = setTimeout(async () => {
    pendingDiscardTimers.delete(tabId)
    if (!pendingDiscard.has(tabId)) return
    pendingDiscard.delete(tabId)

    const settings = await getCachedSettings()
    if (!settings.autoUnload) return

    try {
      const tab = await chrome.tabs.get(tabId)
      if (
        !tab.active &&
        !tab.discarded &&
        !tab.pendingUrl &&
        tab.url &&
        isYoutubeUrl(tab.url)
      ) {
        chrome.tabs.discard(tabId).catch(() => {})
        removeTabFromLru(tabId)
      }
    } catch {
      // Tab was already closed
    }
  }, DISCARD_FALLBACK_MS)

  pendingDiscardTimers.set(tabId, timer)
}

// Find if any open tab already has this video ID open (cache-first, verified)
async function findDuplicateTab(
  videoId: string,
  excludeTabId?: number
): Promise<chrome.tabs.Tab | null> {
  await ensureVideoCacheSeeded()

  const cachedTabId = videoIdToTabId.get(videoId)
  if (cachedTabId && cachedTabId !== excludeTabId) {
    try {
      const cachedTab = await chrome.tabs.get(cachedTabId)
      const currentVid = extractVideoId(cachedTab.url || cachedTab.pendingUrl)
      if (currentVid === videoId) {
        return cachedTab
      }
      // Stale entry — clean up and fall back to scan
      unindexTab(cachedTabId)
    } catch {
      unindexTab(cachedTabId)
    }
  }

  // Fallback scan (also handles multiple tabs with same video after cache miss)
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    if (!tab.id || tab.id === excludeTabId) continue
    const targetUrl = tab.url || tab.pendingUrl
    if (!targetUrl) continue
    const vId = extractVideoId(targetUrl)
    if (vId) {
      indexTabVideo(tab.id, targetUrl)
      if (vId === videoId) {
        return tab
      }
    }
  }
  return null
}

async function focusExistingTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!tab.id) return
  if (tab.windowId) {
    await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {})
  }
  await chrome.tabs.update(tab.id, { active: true }).catch(() => {})
}

// Helper to remove tab from LRU
function removeTabFromLru(tabId: number): void {
  lruTabs = lruTabs.filter((id) => id !== tabId)
}

// Helper to mark tab as recently used
function markTabAsUsed(tabId: number): void {
  removeTabFromLru(tabId)
  lruTabs.push(tabId)
}

// Handle RAM manager
let manageRamTimer: ReturnType<typeof setTimeout> | null = null

function scheduleManageRam(): void {
  if (manageRamTimer) clearTimeout(manageRamTimer)
  manageRamTimer = setTimeout(() => {
    manageRamTimer = null
    void manageRam()
  }, 150)
}

async function manageRam(): Promise<void> {
  const settings = await getCachedSettings()

  const allTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
  const activeTabs = allTabs.filter((t) => !t.discarded)

  const activeTabById = new Map<number, chrome.tabs.Tab>()
  for (const tab of activeTabs) {
    if (tab.id !== undefined) activeTabById.set(tab.id, tab)
  }

  lruTabs = lruTabs.filter((id) => activeTabById.has(id))
  const lruSet = new Set(lruTabs)

  for (const tab of activeTabs) {
    if (tab.id !== undefined && !lruSet.has(tab.id)) {
      lruTabs.unshift(tab.id)
      lruSet.add(tab.id)
    }
  }

  if (lruTabs.length > settings.maxActiveTabs) {
    const tabsToDiscard = lruTabs.slice(
      0,
      lruTabs.length - settings.maxActiveTabs
    )
    for (const tabId of tabsToDiscard) {
      const tab = activeTabById.get(tabId)
      if (tab && !tab.active) {
        chrome.tabs.discard(tabId).catch(() => {})
        removeTabFromLru(tabId)
        clearPendingDiscard(tabId)
      }
    }
  }
}

// Track recently routed tab IDs and in-flight video IDs so onCreated doesn't race message handlers
const managedCreations = new Set<number>()
const inFlightVideoIds = new Set<string>()

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  clearPendingDiscard(activeInfo.tabId)
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId)
    if (tab.url?.includes("youtube.com")) {
      markTabAsUsed(activeInfo.tabId)
    }
    scheduleManageRam()
  } catch {
    // Ignore if tab was closed
  }
})

function isHttpUrl(url?: string): boolean {
  if (!url) return false
  return url.startsWith("http://") || url.startsWith("https://")
}

async function ungroupExternalTab(
  tabId: number,
  groupId: number
): Promise<void> {
  try {
    const groupTabs = await chrome.tabs.query({ groupId })
    const lastIndex = groupTabs.reduce(
      (max, t) => Math.max(max, t.index),
      -1
    )
    await chrome.tabs.ungroup(tabId)
    if (lastIndex >= 0) {
      await chrome.tabs.move(tabId, { index: lastIndex }).catch(() => {})
    }
  } catch {
    // Tab or group may already be closed
  }
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Check duplicate URL on actual video navigation (not wakeup/reload of same video)
  if (changeInfo.url) {
    // If tab was opened from a grouped YouTube tab and navigates to a non-YouTube URL, pull it out
    const openerGroupId = pendingExternalCheck.get(tabId)
    if (openerGroupId !== undefined && isHttpUrl(changeInfo.url)) {
      pendingExternalCheck.delete(tabId)
      const settings = await getCachedSettings()
      if (
        settings.openExternalLinksOutsideGroup &&
        !isYoutubeUrl(changeInfo.url) &&
        tab.groupId === openerGroupId
      ) {
        await ungroupExternalTab(tabId, openerGroupId)
      }
    }

    const prevVideoId = tabIdToVideoId.get(tabId)
    const vId = extractVideoId(changeInfo.url)
    indexTabVideo(tabId, changeInfo.url)

    if (vId && prevVideoId !== vId) {
      // Allow intentional duplicates on their original videoId
      if (allowedDuplicateTabIds.has(tabId)) {
        const allowedVid = allowedDuplicateTabIds.get(tabId)
        if (!allowedVid || allowedVid === vId) {
          allowedDuplicateTabIds.set(tabId, vId)
        } else {
          // User navigated to a different video — resume normal duplicate checking
          allowedDuplicateTabIds.delete(tabId)
        }
      }

      if (!allowedDuplicateTabIds.has(tabId)) {
        const settings = await getCachedSettings()
        if (settings.duplicateCheckBehavior === "focus_existing") {
          const dup = await findDuplicateTab(vId, tabId)
          if (dup && dup.id) {
            clearPendingDiscard(tabId)
            unindexTab(tabId)
            chrome.tabs.remove(tabId).catch(() => {})
            await focusExistingTab(dup)
            return
          }
        }
      }
    }
  }

  const tabUrl = tab.url || tab.pendingUrl
  if (tabUrl?.includes("youtube.com")) {
    const settings = await getCachedSettings()

    // Discard background tab as soon as we receive a real title
    if (
      settings.autoUnload &&
      pendingDiscard.has(tabId) &&
      changeInfo.title &&
      changeInfo.title !== "YouTube" &&
      !changeInfo.title.startsWith("http")
    ) {
      clearPendingDiscard(tabId)
      chrome.tabs.discard(tabId).catch(() => {})
      removeTabFromLru(tabId)
      return
    }

    if (changeInfo.status === "complete" && !tab.discarded) {
      indexTabVideo(tabId, tabUrl)
      markTabAsUsed(tabId)
      scheduleManageRam()
    }
  }
})

chrome.tabs.onRemoved.addListener((tabId) => {
  removeTabFromLru(tabId)
  clearPendingDiscard(tabId)
  unindexTab(tabId)
  managedCreations.delete(tabId)
  allowedDuplicateTabIds.delete(tabId)
  pendingExternalCheck.delete(tabId)
})

// Fallback routing logic (only for links opened outside our click interceptor)
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.id) return
  if (managedCreations.has(tab.id)) {
    managedCreations.delete(tab.id)
    return
  }

  const url = tab.url || tab.pendingUrl
  const settings = await getCachedSettings()
  const isYt = isYoutubeUrl(url)

  if (url && isYt) {
    // Duplicate check (skip if message handler is currently creating this videoId or intentional dup)
    const videoId = extractVideoId(url)
    if (
      videoId &&
      settings.duplicateCheckBehavior === "focus_existing" &&
      !inFlightVideoIds.has(videoId) &&
      !allowedDuplicateTabIds.has(tab.id)
    ) {
      const dup = await findDuplicateTab(videoId, tab.id)
      if (dup && dup.id) {
        chrome.tabs.remove(tab.id).catch(() => {})
        await focusExistingTab(dup)
        return
      }
    }

    indexTabVideo(tab.id, url)

    // Schedule background tab for instant discard (+ 10s fallback)
    if (!tab.active && settings.autoUnload) {
      schedulePendingDiscard(tab.id)
    }
  }

  if (tab.openerTabId) {
    try {
      const opener = await chrome.tabs.get(tab.openerTabId)
      const noneGroupId = chrome.tabGroups.TAB_GROUP_ID_NONE
      const openerIsGroupedYt =
        isYoutubeUrl(opener.url) &&
        opener.groupId !== noneGroupId

      if (openerIsGroupedYt) {
        if (url && isHttpUrl(url)) {
          if (isYt) {
            // Keep YouTube links inside the queue group
            await chrome.tabs.group({ groupId: opener.groupId, tabIds: tab.id })
            if (settings.keepBrowserGroupsCollapsed) {
              chrome.tabGroups
                .update(opener.groupId, { collapsed: true })
                .catch(() => {})
            }
          } else if (
            settings.openExternalLinksOutsideGroup &&
            tab.groupId === opener.groupId
          ) {
            // Non-YouTube link opened from a grouped YouTube tab: pull it outside the group
            await ungroupExternalTab(tab.id, opener.groupId)
          }
        } else {
          // URL not populated yet (e.g. blank tab transitioning to external link)
          pendingExternalCheck.set(tab.id, opener.groupId)
        }
      }
    } catch {
      // Opener might be closed
    }
  }
})

// Context menu and side panel setup
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
  }
  refreshContextMenus(true)
})

// Toggle sidebar in Firefox when toolbar action icon is clicked
chrome.action?.onClicked?.addListener(async () => {
  const browserGlobal = (globalThis as any).browser
  if (browserGlobal?.sidebarAction?.toggle) {
    try {
      await browserGlobal.sidebarAction.toggle()
    } catch (e) {
      console.warn("Could not toggle Firefox sidebarAction:", e)
    }
  }
})

let menuRefreshTimer: ReturnType<typeof setTimeout> | null = null
let menuRefreshInFlight = false
let menuRefreshQueued = false
let lastMenuSignature = ""

function createMenuItem(props: chrome.contextMenus.CreateProperties): void {
  chrome.contextMenus.create(props, () => {
    // Consume lastError so rapid tabGroup churn never logs unchecked runtime errors
    void chrome.runtime.lastError
  })
}

function removeAllMenus(): Promise<void> {
  return new Promise((resolve) => {
    chrome.contextMenus.removeAll(() => {
      void chrome.runtime.lastError
      resolve()
    })
  })
}

function scheduleContextMenuRefresh(): void {
  if (menuRefreshTimer) clearTimeout(menuRefreshTimer)
  menuRefreshTimer = setTimeout(() => {
    menuRefreshTimer = null
    void refreshContextMenus()
  }, 250)
}

async function refreshContextMenus(force = false): Promise<void> {
  if (!chrome.tabGroups || !chrome.contextMenus) return
  if (menuRefreshInFlight) {
    menuRefreshQueued = true
    return
  }

  menuRefreshInFlight = true
  try {
    const [groups, ytTabs] = await Promise.all([
      chrome.tabGroups.query({}),
      chrome.tabs.query({ url: "*://*.youtube.com/*" })
    ])

    const noneGroupId = chrome.tabGroups?.TAB_GROUP_ID_NONE ?? -1
    const activeGroupIds = new Set<number>()
    for (const tab of ytTabs) {
      if (tab.groupId !== noneGroupId) activeGroupIds.add(tab.groupId)
    }

    const menuGroups = groups.filter((g) => activeGroupIds.has(g.id))
    const signature = menuGroups
      .map((g) => `${g.id}:${g.title || ""}:${g.color || ""}`)
      .sort()
      .join("|")

    // Skip removeAll+recreate when only collapse state changed (huge win at 800+ tabs)
    if (!force && signature === lastMenuSignature) return
    lastMenuSignature = signature

    await removeAllMenus()

    createMenuItem({
      id: "youtube-queues-root",
      title: "Open in YouTube Queue",
      contexts: ["link"],
      documentUrlPatterns: ["*://*/*"]
    })
    createMenuItem({
      id: "queue-new",
      parentId: "youtube-queues-root",
      title: "Create New Queue",
      contexts: ["link"]
    })
    createMenuItem({
      id: "queue-playlist",
      parentId: "youtube-queues-root",
      title: "Open Playlist as Queue",
      contexts: ["link"]
    })

    for (const group of menuGroups) {
      createMenuItem({
        id: `queue-${group.id}`,
        parentId: "youtube-queues-root",
        title: `Queue: ${group.title || group.color}`,
        contexts: ["link"]
      })
    }
  } catch {
    // Ignore transient Chrome API errors during shutdown/reload
  } finally {
    menuRefreshInFlight = false
    if (menuRefreshQueued) {
      menuRefreshQueued = false
      scheduleContextMenuRefresh()
    }
  }
}

if (chrome.tabGroups) {
  chrome.tabGroups.onUpdated?.addListener(() => scheduleContextMenuRefresh())
  chrome.tabGroups.onCreated?.addListener(() => scheduleContextMenuRefresh())
  chrome.tabGroups.onRemoved?.addListener(() => scheduleContextMenuRefresh())
}

async function cacheVideoTitles(
  items: { videoId: string; title: string }[]
): Promise<void> {
  try {
    const existing = await chrome.storage.local.get({
      [VIDEO_TITLE_CACHE_KEY]: {}
    })
    const map = {
      ...((existing[VIDEO_TITLE_CACHE_KEY] as Record<string, string>) || {})
    }
    for (const item of items) {
      if (item.videoId && item.title && item.title !== "Untitled video") {
        map[item.videoId] = item.title
      }
    }
    await chrome.storage.local.set({ [VIDEO_TITLE_CACHE_KEY]: map })
  } catch {
    // Non-fatal
  }
}

function waitForVideoUrlCommit(
  tabId: number,
  expectedVideoId: string,
  timeoutMs = 5000
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (committed: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      chrome.tabs.onUpdated.removeListener(onUpdated)
      chrome.tabs.onRemoved.removeListener(onRemoved)
      resolve(committed)
    }

    const matches = (tab: chrome.tabs.Tab) =>
      Boolean(
        tab.url &&
          !tab.pendingUrl &&
          extractVideoId(tab.url) === expectedVideoId
      )

    const onUpdated = (
      id: number,
      _changeInfo: chrome.tabs.TabChangeInfo,
      tab: chrome.tabs.Tab
    ) => {
      if (id === tabId && matches(tab)) {
        finish(true)
      }
    }

    const onRemoved = (id: number) => {
      if (id === tabId) finish(false)
    }

    const timer = setTimeout(async () => {
      try {
        const tab = await chrome.tabs.get(tabId)
        finish(matches(tab))
      } catch {
        finish(false)
      }
    }, timeoutMs)

    chrome.tabs.onUpdated.addListener(onUpdated)
    chrome.tabs.onRemoved.addListener(onRemoved)

    chrome.tabs
      .get(tabId)
      .then((tab) => {
        if (matches(tab)) finish(true)
      })
      .catch(() => finish(false))
  })
}

async function openPlaylistIntoQueue(options: {
  listId?: string | null
  sourceTabId?: number
  fallbackTitle?: string
}): Promise<{ success: boolean; count: number; title: string }> {
  const settings = await getCachedSettings()
  let playlist: PlaylistData | null = null

  if (options.sourceTabId) {
    try {
      const res = await chrome.tabs.sendMessage(options.sourceTabId, {
        action: "getPlaylistVideos"
      })
      if (res?.playlist?.items?.length) {
        playlist = res.playlist as PlaylistData
      }
    } catch {
      // Fall back to direct fetch when tab is sleeping or missing content script
    }
  }

  if (!playlist && options.listId) {
    playlist = await fetchPlaylistVideos(options.listId)
  }

  if (!playlist || playlist.items.length === 0) {
    return { success: false, count: 0, title: "" }
  }

  // Persist real video titles so sleeping tabs display cleanly right away
  await cacheVideoTitles(playlist.items)

  const title = playlist.title || options.fallbackTitle || "YouTube Playlist"
  let targetWindowId: number | undefined
  if (options.sourceTabId) {
    try {
      const sourceTab = await chrome.tabs.get(options.sourceTabId)
      targetWindowId = sourceTab.windowId
    } catch {
      // Source tab may have closed
    }
  }
  if (targetWindowId === undefined) {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    })
    targetWindowId = activeTab?.windowId
  }

  let groupId: number | null = null
  let createdCount = 0

  const createAndSleepItem = async (item: PlaylistData["items"][number]) => {
    inFlightVideoIds.add(item.videoId)
    try {
      const newTab = await chrome.tabs.create({
        url: item.url,
        active: false,
        windowId: targetWindowId
      })
      if (!newTab.id) return

      const tabId = newTab.id
      managedCreations.add(tabId)
      allowedDuplicateTabIds.set(tabId, item.videoId)
      indexTabVideo(tabId, item.url)

      if (groupId === null) {
        groupId = await chrome.tabs.group({ tabIds: tabId })
        await chrome.tabGroups.update(groupId, {
          title,
          color: "red",
          collapsed: settings.keepBrowserGroupsCollapsed
        })
      } else {
        await chrome.tabs.group({ tabIds: tabId, groupId })
      }

      createdCount++

      if (settings.autoUnload) {
        // Wait for the real video URL to commit BEFORE discarding (prevents blank tabs!)
        const committed = await waitForVideoUrlCommit(tabId, item.videoId)
        if (committed) {
          try {
            const tab = await chrome.tabs.get(tabId)
            if (!tab.active && !tab.discarded) {
              await chrome.tabs.discard(tabId)
              clearPendingDiscard(tabId)
              removeTabFromLru(tabId)
            }
          } catch {
            // Tab closed or already discarded
          }
        } else {
          // URL hasn't committed yet — leave fallback discard armed instead of discarding blank
          schedulePendingDiscard(tabId)
        }
      }
    } catch {
      // Skip individual failed tab without aborting the group
    } finally {
      inFlightVideoIds.delete(item.videoId)
    }
  }

  // Create and name the group on the first succeeding tab before batching the rest
  let nextIndex = 0
  while (nextIndex < playlist.items.length && groupId === null) {
    await createAndSleepItem(playlist.items[nextIndex])
    nextIndex++
  }

  const batchSize = 2
  for (let i = nextIndex; i < playlist.items.length; i += batchSize) {
    const batch = playlist.items.slice(i, i + batchSize)
    await Promise.all(batch.map(createAndSleepItem))
  }

  return { success: createdCount > 0, count: createdCount, title }
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (
    !info.linkUrl ||
    (!info.linkUrl.includes("youtube.com") && !info.linkUrl.includes("youtu.be"))
  ) {
    return
  }

  if (info.menuItemId === "queue-playlist") {
    const listId = extractPlaylistId(info.linkUrl)
    if (listId) {
      await openPlaylistIntoQueue({ listId })
    }
    return
  }

  const settings = await getCachedSettings()
  const videoId = extractVideoId(info.linkUrl)
  if (videoId && settings.duplicateCheckBehavior === "focus_existing") {
    const dup = await findDuplicateTab(videoId)
    if (dup && dup.id) {
      await focusExistingTab(dup)
      return
    }
  }

  if (info.menuItemId === "queue-new") {
    if (videoId) inFlightVideoIds.add(videoId)
    try {
      const newTab = await chrome.tabs.create({
        url: info.linkUrl,
        active: false
      })
      if (newTab.id) {
        managedCreations.add(newTab.id)
        indexTabVideo(newTab.id, info.linkUrl)
        if (settings.autoUnload) schedulePendingDiscard(newTab.id)
        const groupId = await chrome.tabs.group({ tabIds: newTab.id })
        await chrome.tabGroups.update(groupId, {
          title: "YouTube Queue",
          color: "red",
          collapsed: settings.keepBrowserGroupsCollapsed
        })
      }
    } finally {
      if (videoId) inFlightVideoIds.delete(videoId)
    }
  } else if (
    typeof info.menuItemId === "string" &&
    info.menuItemId.startsWith("queue-")
  ) {
    const groupId = parseInt(info.menuItemId.replace("queue-", ""), 10)
    if (videoId) inFlightVideoIds.add(videoId)
    try {
      const newTab = await chrome.tabs.create({
        url: info.linkUrl,
        active: false
      })
      if (newTab.id) {
        managedCreations.add(newTab.id)
        indexTabVideo(newTab.id, info.linkUrl)
        if (settings.autoUnload) schedulePendingDiscard(newTab.id)
        await chrome.tabs.group({ tabIds: newTab.id, groupId })
        if (settings.keepBrowserGroupsCollapsed) {
          await chrome.tabGroups
            .update(groupId, { collapsed: true })
            .catch(() => {})
        }
      }
    } finally {
      if (videoId) inFlightVideoIds.delete(videoId)
    }
  }
})

// Handle manual tab opening and control messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Pause other playing YouTube videos when one starts playing (if enabled)
  if (
    request.action === "playbackStateChanged" &&
    request.paused === false &&
    sender.tab?.id
  ) {
    ;(async () => {
      const settings = await getCachedSettings()
      if (!settings.pauseOtherVideos) return
      const allTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
      for (const tab of allTabs) {
        if (tab.id && tab.id !== sender.tab!.id && !tab.discarded) {
          chrome.tabs.sendMessage(tab.id, { action: "pauseVideo" }).catch(() => {})
        }
      }
    })()
    return false
  }

  // Open in background (Queue)
  if (request.action === "openBackground" && request.url && sender.tab) {
    ;(async () => {
      const settings = await getCachedSettings()
      const videoId = extractVideoId(request.url)

      if (videoId && settings.duplicateCheckBehavior === "focus_existing") {
        const dup = await findDuplicateTab(videoId)
        if (dup && dup.id) {
          await focusExistingTab(dup)
          sendResponse({ duplicate: true, tabId: dup.id })
          return
        }
      }

      if (videoId) inFlightVideoIds.add(videoId)
      try {
        const newTab = await chrome.tabs.create({
          url: request.url,
          active: false,
          index: sender.tab!.index + 1,
          openerTabId: sender.tab!.id
        })

        if (newTab.id) {
          managedCreations.add(newTab.id)
          indexTabVideo(newTab.id, request.url)

          if (
            sender.tab!.groupId &&
            sender.tab!.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE
          ) {
            await chrome.tabs.group({
              tabIds: newTab.id,
              groupId: sender.tab!.groupId
            })
            if (settings.keepBrowserGroupsCollapsed) {
              await chrome.tabGroups
                .update(sender.tab!.groupId, { collapsed: true })
                .catch(() => {})
            }
          }

          if (settings.autoUnload) {
            schedulePendingDiscard(newTab.id)
          }
        }

        sendResponse({ success: true, tabId: newTab.id })
      } finally {
        if (videoId) inFlightVideoIds.delete(videoId)
      }
    })()
    return true
  }

  // Open in new active tab
  if (request.action === "openTab" && request.url && sender.tab) {
    ;(async () => {
      const settings = await getCachedSettings()
      const videoId = extractVideoId(request.url)

      if (videoId && settings.duplicateCheckBehavior === "focus_existing") {
        const dup = await findDuplicateTab(videoId)
        if (dup && dup.id) {
          await focusExistingTab(dup)
          sendResponse({ duplicate: true, tabId: dup.id })
          return
        }
      }

      if (videoId) inFlightVideoIds.add(videoId)
      try {
        const newTab = await chrome.tabs.create({
          url: request.url,
          active: true,
          index: sender.tab!.index + 1,
          openerTabId: sender.tab!.id
        })

        if (newTab.id) {
          managedCreations.add(newTab.id)
          indexTabVideo(newTab.id, request.url)

          if (
            sender.tab!.groupId &&
            sender.tab!.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE
          ) {
            await chrome.tabs.group({
              tabIds: newTab.id,
              groupId: sender.tab!.groupId
            })
          }
        }

        sendResponse({ success: true, tabId: newTab.id })
      } finally {
        if (videoId) inFlightVideoIds.delete(videoId)
      }
    })()
    return true
  }

  // Discard single tab
  if (request.action === "discardTab" && request.tabId) {
    clearPendingDiscard(request.tabId)
    chrome.tabs.discard(request.tabId).catch(() => {})
    removeTabFromLru(request.tabId)
    sendResponse({ success: true })
    return true
  }

  // Discard all other tabs (keep active loaded)
  if (request.action === "discardAllOtherTabs") {
    ;(async () => {
      const allTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
      for (const tab of allTabs) {
        if (!tab.active && !tab.discarded && tab.id) {
          clearPendingDiscard(tab.id)
          chrome.tabs.discard(tab.id).catch(() => {})
          removeTabFromLru(tab.id)
        }
      }
      sendResponse({ success: true })
    })()
    return true
  }

  // Intentionally duplicate a tab (bypasses duplicate checking)
  if (request.action === "duplicateTab" && request.tabId) {
    ;(async () => {
      try {
        const source = await chrome.tabs.get(request.tabId)
        const targetUrl = source.url || source.pendingUrl
        if (!targetUrl) {
          sendResponse({ success: false })
          return
        }

        const videoId = extractVideoId(targetUrl)
        if (videoId) inFlightVideoIds.add(videoId)
        try {
          const newTab = await chrome.tabs.create({
            url: targetUrl,
            active: Boolean(request.active),
            index: source.index + 1,
            windowId: source.windowId
          })

          if (newTab.id) {
            managedCreations.add(newTab.id)
            // Mark BOTH original and duplicated tabs as allowed duplicates for this videoId
            allowedDuplicateTabIds.set(source.id!, videoId)
            allowedDuplicateTabIds.set(newTab.id, videoId)
            indexTabVideo(newTab.id, targetUrl)

            if (source.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE) {
              await chrome.tabs.group({
                tabIds: newTab.id,
                groupId: source.groupId
              })
            }

            if (!request.active) {
              const settings = await getCachedSettings()
              if (settings.autoUnload) {
                schedulePendingDiscard(newTab.id)
              }
            }
          }

          sendResponse({ success: true, tabId: newTab.id })
        } finally {
          if (videoId) inFlightVideoIds.delete(videoId)
        }
      } catch {
        sendResponse({ success: false })
      }
    })()
    return true
  }

  // Open a new YouTube home tab (outside group or beside active tab)
  if (request.action === "openNewYoutubeTab") {
    ;(async () => {
      try {
        const settings = await getCachedSettings()
        const location =
          request.location || settings.newYoutubeTabLocation || "outside_group"

        if (location === "beside_active") {
          const [activeTab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
          })
          const newTab = await chrome.tabs.create({
            url: "https://www.youtube.com",
            active: true,
            index: activeTab ? activeTab.index + 1 : undefined,
            windowId: activeTab?.windowId
          })
          if (newTab.id) {
            managedCreations.add(newTab.id)
            if (
              activeTab &&
              activeTab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE
            ) {
              await chrome.tabs
                .group({ tabIds: newTab.id, groupId: activeTab.groupId })
                .catch(() => {})
            }
          }
          sendResponse({ success: true, tabId: newTab.id })
        } else {
          const newTab = await chrome.tabs.create({
            url: "https://www.youtube.com",
            active: true
          })
          if (newTab.id) {
            managedCreations.add(newTab.id)
            if (newTab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE) {
              await chrome.tabs.ungroup(newTab.id).catch(() => {})
            }
          }
          sendResponse({ success: true, tabId: newTab.id })
        }
      } catch {
        sendResponse({ success: false })
      }
    })()
    return true
  }

  // Open a YouTube playlist or sidebar playlist as a new tab queue
  if (request.action === "openPlaylistAsQueue") {
    ;(async () => {
      const result = await openPlaylistIntoQueue({
        listId: request.listId,
        sourceTabId: request.sourceTabId,
        fallbackTitle: request.title
      })
      sendResponse(result)
    })()
    return true
  }

  // Restore a saved queue into a new tab group with sleeping tabs
  if (request.action === "restoreSavedQueue" && Array.isArray(request.items)) {
    ;(async () => {
      const settings = await getCachedSettings()
      const createdIds: number[] = []

      for (const item of request.items as { url: string }[]) {
        if (!item?.url) continue
        const itemVideoId = extractVideoId(item.url)
        if (itemVideoId) inFlightVideoIds.add(itemVideoId)
        try {
          const newTab = await chrome.tabs.create({
            url: item.url,
            active: false
          })
          if (newTab.id) {
            managedCreations.add(newTab.id)
            indexTabVideo(newTab.id, item.url)
            if (settings.autoUnload) schedulePendingDiscard(newTab.id)
            createdIds.push(newTab.id)
          }
        } catch {
          // Skip invalid URLs
        } finally {
          if (itemVideoId) inFlightVideoIds.delete(itemVideoId)
        }
      }

      if (createdIds.length > 0) {
        const groupId = await chrome.tabs.group({ tabIds: createdIds })
        await chrome.tabGroups.update(groupId, {
          title: request.title || "Restored Queue",
          color: request.color || "grey",
          collapsed: settings.keepBrowserGroupsCollapsed
        })
      }

      sendResponse({ success: true, count: createdIds.length })
    })()
    return true
  }
})
