import type { PlasmoCSConfig } from "plasmo"

import {
  DislikeData,
  formatCompactCount,
  formatDislikeTooltip
} from "../lib/dislikes"
import { defaultSettings } from "../lib/settings"
import { extractVideoId } from "../lib/utils"

export const config: PlasmoCSConfig = {
  matches: ["*://*.youtube.com/*"],
  all_frames: false,
  run_at: "document_idle"
}

const STYLE_ID = "ytq-dislike-style"
const COUNT_CLASS = "ytq-dislike-count"

const DISLIKE_CSS = `
button[${COUNT_CLASS}-attached] {
  width: auto !important;
  min-width: 0 !important;
  padding-right: 14px !important;
}
.${COUNT_CLASS} {
  margin-left: 6px;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
  white-space: nowrap;
  pointer-events: none;
}
`

let enabled = false
let currentVideoId: string | null = null
let requestSeq = 0
let latestData: DislikeData | null = null
let mountObserver: MutationObserver | null = null
let mountTimeout: ReturnType<typeof setTimeout> | null = null

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const root = document.head || document.documentElement
  if (!root) return
  const style = document.createElement("style")
  style.id = STYLE_ID
  style.textContent = DISLIKE_CSS
  root.appendChild(style)
}

function stopMountObserver(): void {
  if (mountObserver) {
    mountObserver.disconnect()
    mountObserver = null
  }
  if (mountTimeout !== null) {
    clearTimeout(mountTimeout)
    mountTimeout = null
  }
}

function clearDislikeUI(): void {
  stopMountObserver()
  for (const el of document.querySelectorAll(`.${COUNT_CLASS}`)) {
    el.remove()
  }
  for (const btn of document.querySelectorAll(`[${COUNT_CLASS}-attached]`)) {
    btn.removeAttribute(`${COUNT_CLASS}-attached`)
    if (btn.getAttribute("data-ytq-orig-title") !== null) {
      const orig = btn.getAttribute("data-ytq-orig-title") || ""
      if (orig) btn.setAttribute("title", orig)
      else btn.removeAttribute("title")
      btn.removeAttribute("data-ytq-orig-title")
    }
  }
}

function findDislikeButton(): HTMLButtonElement | null {
  const selectors = [
    "#actions dislike-button-view-model button",
    "#top-level-buttons-computed dislike-button-view-model button",
    "ytd-segmented-like-dislike-button-renderer #segmented-dislike-button button",
    "ytd-watch-metadata dislike-button-view-model button"
  ]
  for (const selector of selectors) {
    const btn = document.querySelector<HTMLButtonElement>(selector)
    if (btn) return btn
  }
  return null
}

function renderDislikeData(data: DislikeData): boolean {
  if (!enabled || data.videoId !== currentVideoId) return false
  const btn = findDislikeButton()
  if (!btn) return false

  ensureStyle()

  let span = btn.querySelector<HTMLSpanElement>(`.${COUNT_CLASS}`)
  if (!span) {
    span = document.createElement("span")
    span.className = COUNT_CLASS
    btn.appendChild(span)
  }

  span.textContent = formatCompactCount(data.dislikes)
  btn.setAttribute(`${COUNT_CLASS}-attached`, "1")

  if (!btn.hasAttribute("data-ytq-orig-title")) {
    btn.setAttribute("data-ytq-orig-title", btn.getAttribute("title") || "")
  }
  btn.setAttribute("title", formatDislikeTooltip(data.likes, data.dislikes))
  return true
}

function waitForButtonAndRender(data: DislikeData): void {
  if (renderDislikeData(data)) {
    stopMountObserver()
    return
  }
  stopMountObserver()
  if (!document.body) return
  mountObserver = new MutationObserver(() => {
    if (latestData && renderDislikeData(latestData)) {
      stopMountObserver()
    }
  })
  mountObserver.observe(document.body, { childList: true, subtree: true })
  mountTimeout = setTimeout(stopMountObserver, 15_000)
}

async function syncDislikesForPage(): Promise<void> {
  if (!enabled) {
    currentVideoId = null
    latestData = null
    clearDislikeUI()
    return
  }

  const videoId = extractVideoId(window.location.href)
  if (!videoId) {
    currentVideoId = null
    latestData = null
    clearDislikeUI()
    return
  }

  if (videoId === currentVideoId && latestData?.videoId === videoId) {
    waitForButtonAndRender(latestData)
    return
  }

  currentVideoId = videoId
  latestData = null
  clearDislikeUI()

  const seq = ++requestSeq
  try {
    const res = await chrome.runtime.sendMessage({
      action: "getDislikes",
      videoId
    })
    if (!enabled || seq !== requestSeq || videoId !== currentVideoId) return
    if (res?.success && res.data) {
      latestData = res.data as DislikeData
      waitForButtonAndRender(latestData)
    }
  } catch {
    // Extension reloaded or offline — fail silently without interrupting playback
  }
}

function setEnabled(next: boolean): void {
  if (enabled === next) return
  enabled = next
  if (!enabled) {
    currentVideoId = null
    latestData = null
    clearDislikeUI()
    document.getElementById(STYLE_ID)?.remove()
  } else {
    void syncDislikesForPage()
  }
}

chrome.storage.sync.get(
  { returnYoutubeDislikes: defaultSettings.returnYoutubeDislikes },
  (items) => {
    setEnabled(Boolean(items.returnYoutubeDislikes))
  }
)

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !("returnYoutubeDislikes" in changes)) return
  setEnabled(Boolean(changes.returnYoutubeDislikes.newValue))
})

window.addEventListener("yt-navigate-finish", () => {
  void syncDislikesForPage()
})
window.addEventListener("popstate", () => {
  void syncDislikesForPage()
})
