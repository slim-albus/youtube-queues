import type { PlasmoCSConfig } from "plasmo"

import { AppSettings, defaultSettings } from "../lib/settings"
import { extractVideoId } from "../lib/utils"

export const config: PlasmoCSConfig = {
  matches: ["*://*.youtube.com/*"],
  all_frames: false,
  run_at: "document_start"
}

const STYLE_ID = "ytq-cleanup-style"
const ATTR_SHORTS = "data-ytq-hide-shorts"
const ATTR_PLAYABLES = "data-ytq-hide-playables"
const ATTR_DISTRACTIONS = "data-ytq-hide-distractions"
const ATTR_HIDDEN = "data-ytq-hidden"

const CLEANUP_CSS = `
/* Hidden via lightweight title/text pass */
html[${ATTR_SHORTS}="1"] [${ATTR_HIDDEN}="shorts"],
html[${ATTR_PLAYABLES}="1"] [${ATTR_HIDDEN}="playables"],
html[${ATTR_DISTRACTIONS}="1"] [${ATTR_HIDDEN}="distractions"] {
  display: none !important;
}

/* --- YouTube Shorts --- */
html[${ATTR_SHORTS}="1"] ytd-reel-shelf-renderer,
html[${ATTR_SHORTS}="1"] ytd-rich-shelf-renderer[is-shorts],
html[${ATTR_SHORTS}="1"] ytd-reel-item-renderer,
html[${ATTR_SHORTS}="1"] ytd-shorts,
html[${ATTR_SHORTS}="1"] ytd-rich-section-renderer:has(ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2),
html[${ATTR_SHORTS}="1"] ytd-rich-item-renderer:has(a[href^="/shorts/"], ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2),
html[${ATTR_SHORTS}="1"] ytd-video-renderer:has(a[href^="/shorts/"]),
html[${ATTR_SHORTS}="1"] ytd-grid-video-renderer:has(a[href^="/shorts/"]),
html[${ATTR_SHORTS}="1"] ytd-compact-video-renderer:has(a[href^="/shorts/"]),
html[${ATTR_SHORTS}="1"] yt-lockup-view-model:has(a[href^="/shorts/"]),
html[${ATTR_SHORTS}="1"] ytd-shelf-renderer:has(ytd-reel-shelf-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2),
html[${ATTR_SHORTS}="1"] grid-shelf-view-model:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href^="/shorts/"]),
html[${ATTR_SHORTS}="1"] ytd-guide-entry-renderer:has(a[title="Shorts"], a[href^="/shorts"]),
html[${ATTR_SHORTS}="1"] ytd-mini-guide-entry-renderer:has(a[title="Shorts"], a[href^="/shorts"]),
html[${ATTR_SHORTS}="1"] yt-tab-shape[tab-title="Shorts"],
html[${ATTR_SHORTS}="1"] tp-yt-paper-tab:has(a[href*="/shorts"]) {
  display: none !important;
}

/* --- YouTube Playables --- */
html[${ATTR_PLAYABLES}="1"] ytd-mini-game-card-view-model,
html[${ATTR_PLAYABLES}="1"] ytd-playables-shelf-renderer,
html[${ATTR_PLAYABLES}="1"] ytd-rich-section-renderer:has(a[href^="/playables"], ytd-mini-game-card-view-model, ytd-playables-shelf-renderer),
html[${ATTR_PLAYABLES}="1"] ytd-rich-shelf-renderer:has(a[href^="/playables"], ytd-mini-game-card-view-model),
html[${ATTR_PLAYABLES}="1"] ytd-shelf-renderer:has(a[href^="/playables"], ytd-mini-game-card-view-model),
html[${ATTR_PLAYABLES}="1"] grid-shelf-view-model:has(a[href^="/playables"], ytd-mini-game-card-view-model),
html[${ATTR_PLAYABLES}="1"] ytd-rich-item-renderer:has(a[href^="/playables"], ytd-mini-game-card-view-model),
html[${ATTR_PLAYABLES}="1"] ytd-video-renderer:has(a[href^="/playables"]),
html[${ATTR_PLAYABLES}="1"] ytd-guide-entry-renderer:has(a[href^="/playables"], a[title="Playables"]),
html[${ATTR_PLAYABLES}="1"] ytd-mini-guide-entry-renderer:has(a[href^="/playables"], a[title="Playables"]),
html[${ATTR_PLAYABLES}="1"] yt-tab-shape[tab-title="Playables"] {
  display: none !important;
}

/* --- Promos, shopping, ads & distracting shelves --- */
html[${ATTR_DISTRACTIONS}="1"] ytd-banner-promo-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-statement-banner-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-mealbar-promo-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-primetime-promo-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-brand-video-shelf-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-brand-video-singleton-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-merch-shelf-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-ticket-shelf-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-shopping-overlay-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-product-carousel-renderer,
html[${ATTR_DISTRACTIONS}="1"] yt-shopping-carousel-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-ad-slot-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-in-feed-ad-layout-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-promoted-sparkles-web-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-promoted-video-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-display-ad-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-action-companion-ad-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-companion-slot-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-player-legacy-desktop-watch-ads-renderer,
html[${ATTR_DISTRACTIONS}="1"] ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
html[${ATTR_DISTRACTIONS}="1"] ytd-rich-section-renderer:has(ytd-statement-banner-renderer, ytd-banner-promo-renderer, ytd-brand-video-shelf-renderer, ytd-brand-video-singleton-renderer, ytd-primetime-promo-renderer),
html[${ATTR_DISTRACTIONS}="1"] ytd-rich-item-renderer:has(ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer),
html[${ATTR_DISTRACTIONS}="1"] ytd-browse[page-subtype="home"] ytd-rich-section-renderer:has(ytd-post-renderer, ytd-backstage-post-thread-renderer),
html[${ATTR_DISTRACTIONS}="1"] ytd-browse[page-subtype="home"] ytd-rich-shelf-renderer:has(ytd-post-renderer, ytd-backstage-post-thread-renderer),
html[${ATTR_DISTRACTIONS}="1"] ytd-guide-entry-renderer:has(a[href^="/feed/storefront"], a[href^="/premium"], a[href^="/feed/news_destination"]) {
  display: none !important;
}
`

const PLAYABLES_TITLES = new Set(["playables", "youtube playables"])
const DISTRACTION_SHELF_TITLES = new Set([
  "latest youtube posts",
  "breaking news",
  "top news",
  "news",
  "youtube featured",
  "explore more topics",
  "people also watched",
  "previously watched",
  "try something new",
  "primetime",
  "movies & tv",
  "courses",
  "from youtube"
])

let hideShorts = false
let hidePlayables = false
let hideDistractions = false

let observer: MutationObserver | null = null
let scanTimer: ReturnType<typeof setTimeout> | null = null

function ensureStyleInjected(): void {
  if (document.getElementById(STYLE_ID)) return
  const root = document.head || document.documentElement
  if (!root) return
  const style = document.createElement("style")
  style.id = STYLE_ID
  style.textContent = CLEANUP_CSS
  root.appendChild(style)
}

function redirectIfShortsPage(): void {
  if (!hideShorts) return
  if (!window.location.pathname.startsWith("/shorts/")) return
  const videoId = extractVideoId(window.location.href)
  if (!videoId) return
  const target = new URL(`https://www.youtube.com/watch?v=${videoId}`)
  const current = new URL(window.location.href)
  const t = current.searchParams.get("t")
  if (t) target.searchParams.set("t", t)
  window.location.replace(target.href)
}

function getShelfTitle(el: Element): string {
  const heading = el.querySelector(
    "#title, h2, .yt-shelf-header-layout__title, yt-formatted-string#title-text"
  )
  return (heading?.textContent || "").trim().toLowerCase()
}

function markElement(el: Element, value: string): void {
  if (el.getAttribute(ATTR_HIDDEN) !== value) {
    el.setAttribute(ATTR_HIDDEN, value)
  }
}

function clearHiddenMarks(value: string): void {
  for (const el of document.querySelectorAll(`[${ATTR_HIDDEN}="${value}"]`)) {
    el.removeAttribute(ATTR_HIDDEN)
  }
}

function scanDynamicElements(): void {
  if (!hideShorts && !hidePlayables && !hideDistractions) return

  if (hideShorts) {
    // Hide "Shorts" filter chips in feeds/search
    for (const chip of document.querySelectorAll(
      "yt-chip-cloud-chip-renderer, yt-chip-view-model"
    )) {
      const text = (chip.textContent || "").trim().toLowerCase()
      if (text === "shorts") {
        markElement(chip, "shorts")
      }
    }
  }

  if (hidePlayables || hideDistractions) {
    const onHomeOrSearch =
      window.location.pathname === "/" ||
      window.location.pathname === "/results"

    const shelves = document.querySelectorAll(
      "ytd-rich-shelf-renderer, ytd-shelf-renderer, grid-shelf-view-model"
    )
    for (const shelf of shelves) {
      const title = getShelfTitle(shelf)
      if (!title) continue
      const wrapper =
        shelf.closest("ytd-rich-section-renderer") || shelf

      if (hidePlayables && PLAYABLES_TITLES.has(title)) {
        markElement(wrapper, "playables")
      } else if (
        hideDistractions &&
        onHomeOrSearch &&
        DISTRACTION_SHELF_TITLES.has(title)
      ) {
        markElement(wrapper, "distractions")
      }
    }
  }
}

function scheduleScan(): void {
  if (scanTimer !== null) return
  scanTimer = setTimeout(() => {
    scanTimer = null
    scanDynamicElements()
  }, 150)
}

function syncObserver(): void {
  const needsObserver = hideShorts || hidePlayables || hideDistractions
  if (needsObserver && !observer && document.documentElement) {
    observer = new MutationObserver(() => scheduleScan())
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    })
    scheduleScan()
  } else if (!needsObserver && observer) {
    observer.disconnect()
    observer = null
    if (scanTimer !== null) {
      clearTimeout(scanTimer)
      scanTimer = null
    }
  }
}

function applyFlags(settings: Partial<AppSettings>): void {
  const prevShorts = hideShorts
  const prevPlayables = hidePlayables
  const prevDistractions = hideDistractions

  hideShorts = Boolean(settings.hideYoutubeShorts)
  hidePlayables = Boolean(settings.hideYoutubePlayables)
  hideDistractions = Boolean(settings.hideYoutubeDistractions)

  const html = document.documentElement
  if (!html) return

  if (hideShorts || hidePlayables || hideDistractions) {
    ensureStyleInjected()
  }

  if (hideShorts) html.setAttribute(ATTR_SHORTS, "1")
  else {
    html.removeAttribute(ATTR_SHORTS)
    if (prevShorts) clearHiddenMarks("shorts")
  }

  if (hidePlayables) html.setAttribute(ATTR_PLAYABLES, "1")
  else {
    html.removeAttribute(ATTR_PLAYABLES)
    if (prevPlayables) clearHiddenMarks("playables")
  }

  if (hideDistractions) html.setAttribute(ATTR_DISTRACTIONS, "1")
  else {
    html.removeAttribute(ATTR_DISTRACTIONS)
    if (prevDistractions) clearHiddenMarks("distractions")
  }

  redirectIfShortsPage()
  syncObserver()
  if (hideShorts || hidePlayables || hideDistractions) {
    scheduleScan()
  }
}

chrome.storage.sync.get(
  {
    hideYoutubeShorts: defaultSettings.hideYoutubeShorts,
    hideYoutubePlayables: defaultSettings.hideYoutubePlayables,
    hideYoutubeDistractions: defaultSettings.hideYoutubeDistractions
  },
  (items) => {
    applyFlags(items as Partial<AppSettings>)
  }
)

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync") return
  if (
    !("hideYoutubeShorts" in changes) &&
    !("hideYoutubePlayables" in changes) &&
    !("hideYoutubeDistractions" in changes)
  ) {
    return
  }
  chrome.storage.sync.get(
    {
      hideYoutubeShorts: defaultSettings.hideYoutubeShorts,
      hideYoutubePlayables: defaultSettings.hideYoutubePlayables,
      hideYoutubeDistractions: defaultSettings.hideYoutubeDistractions
    },
    (items) => {
      applyFlags(items as Partial<AppSettings>)
    }
  )
})

window.addEventListener("yt-navigate-start", redirectIfShortsPage)
window.addEventListener("yt-navigate-finish", () => {
  redirectIfShortsPage()
  scheduleScan()
})
window.addEventListener("popstate", () => {
  redirectIfShortsPage()
  scheduleScan()
})
