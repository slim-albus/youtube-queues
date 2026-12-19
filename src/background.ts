import { AppSettings, defaultSettings } from "./lib/settings"
import { extractVideoId } from "./lib/utils"

export { extractVideoId }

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
      if (!tab.active && !tab.discarded && tab.url?.includes("youtube.com")) {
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
async function manageRam(): Promise<void> {
  const settings = await getCachedSettings()

  const allTabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" })
  const activeTabs = allTabs.filter((t) => !t.discarded)

  const activeTabIds = new Set(activeTabs.map((t) => t.id))
  lruTabs = lruTabs.filter((id) => activeTabIds.has(id))

  for (const tab of activeTabs) {
    if (tab.id && !lruTabs.includes(tab.id)) {
      lruTabs.unshift(tab.id)
    }
  }

  if (lruTabs.length > settings.maxActiveTabs) {
    const tabsToDiscard = lruTabs.slice(
      0,
      lruTabs.length - settings.maxActiveTabs
    )
    for (const tabId of tabsToDiscard) {
      const tab = activeTabs.find((t) => t.id === tabId)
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
    manageRam()
  } catch {
    // Ignore if tab was closed
  }
})

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    indexTabVideo(tabId, changeInfo.url)

    const vId = extractVideoId(changeInfo.url)
    if (vId) {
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
      manageRam()
    }
  }
})

chrome.tabs.onRemoved.addListener((tabId) => {
  removeTabFromLru(tabId)
  clearPendingDiscard(tabId)
  unindexTab(tabId)
  managedCreations.delete(tabId)
})

// Fallback routing logic (only for links opened outside our click interceptor)
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.id) return
  if (managedCreations.has(tab.id)) {
    managedCreations.delete(tab.id)
    return
  }

  const url = tab.url || tab.pendingUrl

  if (url && (url.includes("youtube.com") || url.includes("youtu.be"))) {
    const settings = await getCachedSettings()

    // Duplicate check (skip if message handler is currently creating this videoId)
    const videoId = extractVideoId(url)
    if (
      videoId &&
      settings.duplicateCheckBehavior === "focus_existing" &&
      !inFlightVideoIds.has(videoId)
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
      if (
        opener.url?.includes("youtube.com") &&
        opener.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE
      ) {
        await chrome.tabs.group({ groupId: opener.groupId, tabIds: tab.id })

        const settings = await getCachedSettings()
        if (settings.keepBrowserGroupsCollapsed) {
          chrome.tabGroups
            .update(opener.groupId, { collapsed: true })
            .catch(() => {})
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
  refreshContextMenus()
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

async function refreshContextMenus(): Promise<void> {
  if (!chrome.tabGroups || !chrome.contextMenus) return
  const groups = await chrome.tabGroups.query({})
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "youtube-queues-root",
      title: "Open in YouTube Queue",
      contexts: ["link"],
      documentUrlPatterns: ["*://*/*"]
    })
    chrome.contextMenus.create({
      id: "queue-new",
      parentId: "youtube-queues-root",
      title: "Create New Queue",
      contexts: ["link"]
    })

    chrome.tabs.query({ url: "*://*.youtube.com/*" }, (tabs) => {
      const noneGroupId = chrome.tabGroups?.TAB_GROUP_ID_NONE ?? -1
      const groupIds = new Set(
        tabs.filter((t) => t.groupId !== noneGroupId).map((t) => t.groupId)
      )
      for (const groupId of groupIds) {
        const group = groups.find((g) => g.id === groupId)
        if (group) {
          chrome.contextMenus.create({
            id: `queue-${group.id}`,
            parentId: "youtube-queues-root",
            title: `Queue: ${group.title || group.color}`,
            contexts: ["link"]
          })
        }
      }
    })
  })
}

if (chrome.tabGroups) {
  chrome.tabGroups.onUpdated?.addListener(() => refreshContextMenus())
  chrome.tabGroups.onCreated?.addListener(() => refreshContextMenus())
  chrome.tabGroups.onRemoved?.addListener(() => refreshContextMenus())
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (
    !info.linkUrl ||
    (!info.linkUrl.includes("youtube.com") && !info.linkUrl.includes("youtu.be"))
  ) {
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
