import type { PlasmoCSConfig } from "plasmo"

import { AppSettings, defaultSettings } from "../lib/settings"
import { extractVideoId } from "../lib/utils"

export const config: PlasmoCSConfig = {
  matches: ["*://*.youtube.com/*"],
  all_frames: false
}

// In-memory cached settings for zero-latency synchronous click decisions
let cachedSettings: AppSettings = { ...defaultSettings }

chrome.storage.sync.get(defaultSettings, (items) => {
  cachedSettings = { ...defaultSettings, ...(items as Partial<AppSettings>) }
})

chrome.storage.onChanged.addListener((_changes, areaName) => {
  if (areaName !== "sync") return
  chrome.storage.sync.get(defaultSettings, (items) => {
    cachedSettings = { ...defaultSettings, ...(items as Partial<AppSettings>) }
  })
})

function getMainVideo(): HTMLVideoElement | null {
  return (
    document.querySelector<HTMLVideoElement>("video.html5-main-video") ||
    document.querySelector<HTMLVideoElement>("video")
  )
}

// Respond to memory and playback control requests from the side panel
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === "getMemory") {
    const perf = window.performance as any
    if (perf && perf.memory) {
      sendResponse({
        usedJSHeapSize: perf.memory.usedJSHeapSize,
        totalJSHeapSize: perf.memory.totalJSHeapSize
      })
    } else {
      sendResponse(null)
    }
    return true
  }

  if (request.action === "getPageImage") {
    const avatarEl = document.querySelector<HTMLImageElement>(
      "yt-avatar-shape img, #channel-header-container img#img, yt-page-header-view-model img"
    )
    const ogImage = document
      .querySelector<HTMLMetaElement>('meta[property="og:image"]')
      ?.content?.trim()
    const imageUrl =
      (avatarEl?.src && avatarEl.src.startsWith("http") ? avatarEl.src : "") ||
      (ogImage && ogImage.startsWith("http") ? ogImage : "")
    sendResponse({ imageUrl: imageUrl || null })
    return true
  }

  if (request.action === "getPlaybackState") {
    const video = getMainVideo()
    sendResponse({
      hasVideo: Boolean(video),
      paused: video ? video.paused : true
    })
    return true
  }

  if (request.action === "togglePlayPause") {
    const video = getMainVideo()
    if (!video) {
      sendResponse({ success: false })
      return true
    }
    if (video.paused) {
      video
        .play()
        .then(() => {
          sendResponse({ success: true, paused: false })
        })
        .catch(() => {
          sendResponse({ success: true, paused: video.paused })
        })
    } else {
      video.pause()
      sendResponse({ success: true, paused: true })
    }
    return true
  }
})

// Notify side panel immediately whenever the active video plays, pauses, or ends
function emitPlaybackState(target: EventTarget | null) {
  if (!(target instanceof HTMLVideoElement)) return
  // Ignore tiny ad/preview muted micro-elements if main player video exists
  const mainVideo = document.querySelector("video.html5-main-video")
  if (mainVideo && target !== mainVideo) return
  try {
    chrome.runtime
      .sendMessage({
        action: "playbackStateChanged",
        paused: target.paused
      })
      .catch(() => {})
  } catch {
    // Extension context invalidated or sidepanel closed
  }
}

document.addEventListener("play", (e) => emitPlaybackState(e.target), true)
document.addEventListener("pause", (e) => emitPlaybackState(e.target), true)
document.addEventListener("ended", (e) => emitPlaybackState(e.target), true)

interface ResolvedVideoLink {
  url: URL
  cleanUrl: URL
}

function resolveVideoLink(e: MouseEvent): ResolvedVideoLink | null {
  const path = e.composedPath()
  let anchor: HTMLAnchorElement | null = null
  let isPlaylistPanelItem = false

  for (const el of path) {
    if (el instanceof HTMLElement) {
      if (
        el.tagName.toLowerCase() === "ytd-playlist-panel-video-renderer" ||
        el.classList.contains("ytd-playlist-panel-video-renderer")
      ) {
        isPlaylistPanelItem = true
      }
    }
    if (el instanceof HTMLAnchorElement && el.href) {
      anchor = el
    }
  }

  if (!anchor || !anchor.href) return null

  let url: URL
  try {
    url = new URL(anchor.href, window.location.origin)
  } catch {
    return null
  }

  if (!url.hostname.includes("youtube.com") && url.hostname !== "youtu.be") {
    return null
  }

  const videoId = extractVideoId(url.href)
  if (!videoId) return null

  // Allow timestamp links within the currently playing video
  const currentVideoId = extractVideoId(window.location.href)
  const isSameVideo = currentVideoId && currentVideoId === videoId
  const hasTimestamp = url.searchParams.has("t") || url.hash.includes("t=")
  if (isSameVideo && hasTimestamp) {
    return null
  }

  // Respect Mix, Channel Upload, and Playlist Sidebar settings
  const listId = url.searchParams.get("list")
  if (listId) {
    const isMix = listId.startsWith("RD")
    const isChannelUploads = listId.startsWith("UL")
    const isRegularPlaylist = !isMix && !isChannelUploads

    if (isMix && !cachedSettings.queueMixVideos) return null
    if (isChannelUploads && !cachedSettings.queueChannelUploadVideos) return null
    if (
      isRegularPlaylist &&
      isPlaylistPanelItem &&
      !cachedSettings.queuePlaylistSidebarVideos
    ) {
      return null
    }
    if (
      isRegularPlaylist &&
      !isPlaylistPanelItem &&
      !cachedSettings.queuePlaylistSidebarVideos
    ) {
      return null
    }
  }

  const cleanUrl = new URL(`https://www.youtube.com/watch?v=${videoId}`)
  if (hasTimestamp) {
    const t = url.searchParams.get("t")
    if (t) cleanUrl.searchParams.set("t", t)
  }

  return { url, cleanUrl }
}

function dispatchBehavior(
  behavior: "background" | "new_active" | "same_tab",
  resolved: ResolvedVideoLink
): void {
  if (behavior === "same_tab") {
    window.location.href = resolved.url.href
  } else if (behavior === "new_active") {
    chrome.runtime.sendMessage({
      action: "openTab",
      url: resolved.cleanUrl.href,
      active: true
    })
  } else if (behavior === "background") {
    chrome.runtime.sendMessage({
      action: "openBackground",
      url: resolved.cleanUrl.href
    })
  }
}

// Primary left-click interception (capture phase)
document.addEventListener(
  "click",
  (e) => {
    if (e.button !== 0) return

    const resolved = resolveVideoLink(e)
    if (!resolved) return

    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()

    const isModifier = e.ctrlKey || e.metaKey
    const behavior = isModifier
      ? cachedSettings.ctrlClickBehavior
      : cachedSettings.leftClickBehavior

    dispatchBehavior(behavior, resolved)
  },
  true
)

// Middle-click (auxclick) interception (capture phase)
document.addEventListener(
  "auxclick",
  (e) => {
    if (e.button !== 1) return
    if (cachedSettings.middleClickBehavior === "default") return

    const resolved = resolveVideoLink(e)
    if (!resolved) return

    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()

    dispatchBehavior(cachedSettings.middleClickBehavior, resolved)
  },
  true
)
