import type { PlasmoCSConfig } from "plasmo"

import { extractPlaylistFromDocument } from "../lib/playlist"
import { AppSettings, defaultSettings } from "../lib/settings"
import {
  extractVideoId,
  extractYoutubeRedirectTarget,
  isYoutubeRedirectUrl,
  isYoutubeUrl
} from "../lib/utils"
import { extractVideoMetadataFromDocument } from "../lib/video-metadata"
import { shouldResumePlayback, WatchProgressEntry } from "../lib/watch-progress"

export const config: PlasmoCSConfig = {
  matches: ["*://*.youtube.com/*"],
  all_frames: false,
  run_at: "document_start"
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
    Array.from(document.querySelectorAll<HTMLVideoElement>("video")).find(
      (v) => !v.paused
    ) ||
    document.querySelector<HTMLVideoElement>("video")
  )
}

function getPageAvatarOrImage(): string | null {
  const selectors = [
    "yt-avatar-shape img",
    "ytd-c4-tabbed-header-renderer #avatar img",
    "#channel-header-container img#img",
    "yt-img-shadow#avatar img",
    "yt-page-header-view-model img"
  ]
  for (const selector of selectors) {
    const el = document.querySelector<HTMLImageElement>(selector)
    const src = el?.currentSrc || el?.src
    if (src && src.startsWith("http") && !src.includes("data:")) {
      return src
    }
  }

  const imageSrc = document
    .querySelector<HTMLLinkElement>('link[rel="image_src"]')
    ?.href?.trim()
  if (imageSrc && imageSrc.startsWith("http")) return imageSrc

  const ogImage = document
    .querySelector<HTMLMetaElement>('meta[property="og:image"]')
    ?.content?.trim()
  if (ogImage && ogImage.startsWith("http")) return ogImage

  return null
}

// Respond to memory, metadata, and playback control requests from the side panel
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === "getMemory") {
    const perf = window.performance as Performance & {
      memory?: { usedJSHeapSize: number; totalJSHeapSize: number }
    }
    if (perf.memory) {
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
    sendResponse({ imageUrl: getPageAvatarOrImage() })
    return true
  }

  if (request.action === "getVideoMetadata") {
    const videoId = extractVideoId(window.location.href)
    sendResponse({
      metadata: videoId
        ? extractVideoMetadataFromDocument(document, videoId)
        : null
    })
    return true
  }

  if (request.action === "getPlaylistVideos") {
    sendResponse({ playlist: extractPlaylistFromDocument(document) })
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

  if (request.action === "pauseVideo") {
    // Never pause a tab the user actively has focused unless explicitly overridden
    if (!request.force && !document.hidden && document.hasFocus()) {
      sendResponse({ success: false, skippedFocused: true })
      return true
    }
    const video = getMainVideo()
    if (video && !video.paused) {
      video.pause()
    }
    sendResponse({ success: true })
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
          try {
            chrome.runtime
              .sendMessage({
                action: "playbackStateChanged",
                paused: false,
                userInitiated: true
              })
              .catch(() => {})
          } catch {
            // Extension context invalidated
          }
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

// Notify side panel and background immediately when the active video plays, pauses, or ends
function emitPlaybackState(target: EventTarget | null, eventType: string) {
  if (!(target instanceof HTMLVideoElement)) return
  if (
    document.querySelector("video.html5-main-video") &&
    !target.classList.contains("html5-main-video")
  ) {
    return
  }
  const isPlayEvent = eventType === "play" || eventType === "playing"
  // Never let hidden tabs or non-video inline hover previews broadcast "play"
  // and inadvertently pause the user's active video or a newly opening tab.
  if (isPlayEvent) {
    if (document.hidden || !getCachedCurrentVideoId()) return
  }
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

window.addEventListener("play", (e) => emitPlaybackState(e.target, "play"), true)
window.addEventListener("playing", (e) => emitPlaybackState(e.target, "playing"), true)
window.addEventListener("pause", (e) => emitPlaybackState(e.target, "pause"), true)
window.addEventListener("ended", (e) => emitPlaybackState(e.target, "ended"), true)

// --- Watch progress tracking, resume playback & auto-advance ---
const PROGRESS_THROTTLE_MS = 5_000
const resumedVideoIds = new Set<string>()
let lastProgressSentAt = 0
let lastProgressVideoId: string | null = null
let cachedHref = ""
let cachedVideoId: string | null = null
let resumeObserver: MutationObserver | null = null

function getCachedCurrentVideoId(): string | null {
  const href = window.location.href
  if (href !== cachedHref) {
    cachedHref = href
    cachedVideoId = extractVideoId(href)
  }
  return cachedVideoId
}

function reportWatchProgress(force = false): void {
  if (
    !cachedSettings.showWatchProgress &&
    !cachedSettings.enableResumePlayback
  ) {
    return
  }
  const videoId = getCachedCurrentVideoId()
  if (!videoId) return
  if (document.querySelector(".ad-showing")) return

  const video = getMainVideo()
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return

  const now = Date.now()
  if (
    !force &&
    videoId === lastProgressVideoId &&
    now - lastProgressSentAt < PROGRESS_THROTTLE_MS
  ) {
    return
  }
  lastProgressSentAt = now
  lastProgressVideoId = videoId

  try {
    chrome.runtime
      .sendMessage({
        action: "saveWatchProgress",
        videoId,
        currentTime: video.currentTime,
        duration: video.duration
      })
      .catch(() => {})
  } catch {
    // Extension context invalidated
  }
}

function trySeekVideo(video: HTMLVideoElement, targetTime: number): void {
  const apply = () => {
    if (video.duration > 0 && targetTime < video.duration * 0.95) {
      video.currentTime = targetTime
    }
  }
  if (video.readyState >= 1) {
    apply()
  } else {
    video.addEventListener("loadedmetadata", apply, { once: true })
  }
}

function clearResumeObserver(): void {
  if (resumeObserver) {
    resumeObserver.disconnect()
    resumeObserver = null
  }
}

async function attemptResumePlayback(): Promise<void> {
  clearResumeObserver()
  if (!cachedSettings.enableResumePlayback) return

  const url = new URL(window.location.href)
  if (url.searchParams.has("t") || url.hash.includes("t=")) return

  const videoId = extractVideoId(url.href)
  if (!videoId || resumedVideoIds.has(videoId)) return
  resumedVideoIds.add(videoId)

  try {
    const res = await chrome.runtime.sendMessage({
      action: "getWatchProgress",
      videoId
    })
    const entry = res?.entry as WatchProgressEntry | undefined
    if (!shouldResumePlayback(entry) || !entry) return

    const targetTime = entry.currentTime
    const video = getMainVideo()
    if (video) {
      trySeekVideo(video, targetTime)
      return
    }
    if (!document.body) return
    resumeObserver = new MutationObserver(() => {
      const v = getMainVideo()
      if (v) {
        clearResumeObserver()
        trySeekVideo(v, targetTime)
      }
    })
    resumeObserver.observe(document.body, { childList: true, subtree: true })
    setTimeout(clearResumeObserver, 10_000)
  } catch {
    // Ignore when extension reloads
  }
}

window.addEventListener(
  "timeupdate",
  (e) => {
    if (
      !cachedSettings.showWatchProgress &&
      !cachedSettings.enableResumePlayback
    ) {
      return
    }
    if (!(e.target instanceof HTMLVideoElement)) return
    if (
      !e.target.classList.contains("html5-main-video") &&
      document.querySelector("video.html5-main-video")
    ) {
      return
    }
    reportWatchProgress(false)
  },
  true
)

window.addEventListener(
  "pause",
  (e) => {
    if (e.target instanceof HTMLVideoElement) reportWatchProgress(true)
  },
  true
)

window.addEventListener(
  "ended",
  (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return
    const mainVideo = document.querySelector("video.html5-main-video")
    if (mainVideo && e.target !== mainVideo) return
    if (document.querySelector(".ad-showing")) return

    reportWatchProgress(true)
    if (cachedSettings.autoAdvanceQueue) {
      try {
        chrome.runtime.sendMessage({ action: "advanceQueue" }).catch(() => {})
      } catch {
        // Extension context invalidated
      }
    }
  },
  true
)

let autoplayCheckDone = false

function tryAutoplayVideo(video: HTMLVideoElement): void {
  if (!video.paused || document.hidden) return
  video.play().catch(() => {
    // Browser autoplay policy may still block without direct page gesture
  })
}

async function checkAutoplayIntent(): Promise<void> {
  if (autoplayCheckDone) return
  const videoId = getCachedCurrentVideoId()
  if (!videoId) return
  autoplayCheckDone = true

  try {
    const res = await chrome.runtime.sendMessage({
      action: "consumeAutoplayIntent"
    })
    if (!res?.shouldAutoplay || document.hidden) return

    const video = getMainVideo()
    if (video) {
      if (video.readyState >= 1) {
        tryAutoplayVideo(video)
      } else {
        video.addEventListener("canplay", () => tryAutoplayVideo(video), {
          once: true
        })
      }
      return
    }
    if (!document.body) return
    const obs = new MutationObserver(() => {
      const v = getMainVideo()
      if (v) {
        obs.disconnect()
        if (v.readyState >= 1) {
          tryAutoplayVideo(v)
        } else {
          v.addEventListener("canplay", () => tryAutoplayVideo(v), {
            once: true
          })
        }
      }
    })
    obs.observe(document.body, { childList: true, subtree: true })
    setTimeout(() => obs.disconnect(), 10_000)
  } catch {
    // Extension reloaded
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) reportWatchProgress(true)
})
window.addEventListener("pagehide", () => reportWatchProgress(true))
window.addEventListener("yt-navigate-finish", () => {
  void attemptResumePlayback()
  void checkAutoplayIntent()
})
if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      void attemptResumePlayback()
      void checkAutoplayIntent()
    },
    { once: true }
  )
} else {
  void attemptResumePlayback()
  void checkAutoplayIntent()
}

type ResolvedLink =
  | { kind: "external"; url: string }
  | { kind: "video"; url: URL; cleanUrl: URL }

function findAnchorFromEvent(e: MouseEvent): {
  anchor: HTMLAnchorElement | null
  isPlaylistPanelItem: boolean
} {
  const path = e.composedPath()
  let anchor: HTMLAnchorElement | null = null
  let isPlaylistPanelItem = false

  for (const el of path) {
    if (el instanceof HTMLElement) {
      const tag = el.tagName.toLowerCase()
      if (
        tag === "ytd-playlist-panel-video-renderer" ||
        el.classList.contains("ytd-playlist-panel-video-renderer")
      ) {
        isPlaylistPanelItem = true
      }
      // Keep the FIRST (innermost) anchor with a valid href
      if (!anchor && tag === "a" && (el as HTMLAnchorElement).href) {
        anchor = el as HTMLAnchorElement
      }
    }
  }

  // Fallback for overlays inside search results/cards
  if (!anchor && e.target instanceof Element) {
    const closest = e.target.closest<HTMLAnchorElement>("a[href]")
    if (closest) anchor = closest
  }

  return { anchor, isPlaylistPanelItem }
}

function resolveClickLink(e: MouseEvent): ResolvedLink | null {
  const { anchor, isPlaylistPanelItem } = findAnchorFromEvent(e)
  if (!anchor || !anchor.href) return null

  let url: URL
  try {
    url = new URL(anchor.href, window.location.origin)
  } catch {
    return null
  }

  if (isYoutubeRedirectUrl(url.href)) {
    const target = extractYoutubeRedirectTarget(url.href)
    if (!target || !isYoutubeUrl(target)) {
      if (!cachedSettings.openExternalLinksOutsideGroup) return null
      return { kind: "external", url: target ?? url.href }
    }
    url = new URL(target)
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
  }

  const cleanUrl = new URL(`https://www.youtube.com/watch?v=${videoId}`)
  if (hasTimestamp) {
    const t = url.searchParams.get("t")
    if (t) cleanUrl.searchParams.set("t", t)
  }
  if (listId) {
    cleanUrl.searchParams.set("list", listId)
    const index = url.searchParams.get("index")
    if (index) cleanUrl.searchParams.set("index", index)
  }

  return { kind: "video", url, cleanUrl }
}

function dispatchBehavior(
  behavior: "background" | "new_active" | "same_tab",
  resolved: Extract<ResolvedLink, { kind: "video" }>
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

// Primary left-click interception on window capture phase (runs ahead of YouTube SPA router)
window.addEventListener(
  "click",
  (e) => {
    if (e.button !== 0) return

    const resolved = resolveClickLink(e)
    if (!resolved) return

    if (resolved.kind === "external") {
      if (e.shiftKey || e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      chrome.runtime.sendMessage({
        action: "openExternalTab",
        url: resolved.url,
        active: !(e.ctrlKey || e.metaKey)
      })
      return
    }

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

// Middle-click (auxclick) interception on window capture phase
window.addEventListener(
  "auxclick",
  (e) => {
    if (e.button !== 1) return

    const resolved = resolveClickLink(e)
    if (!resolved) return

    if (resolved.kind === "external") {
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      chrome.runtime.sendMessage({
        action: "openExternalTab",
        url: resolved.url,
        active: false
      })
      return
    }

    if (cachedSettings.middleClickBehavior === "default") return

    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()

    dispatchBehavior(cachedSettings.middleClickBehavior, resolved)
  },
  true
)
