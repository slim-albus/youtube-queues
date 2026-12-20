import { cleanVideoTitle, extractVideoId } from "./utils"

export interface PlaylistVideoItem {
  videoId: string
  url: string
  title: string
}

export interface PlaylistData {
  title: string
  items: PlaylistVideoItem[]
}

const MAX_PLAYLIST_TABS = 100
export const VIDEO_TITLE_CACHE_KEY = "ytVideoTitleCache"

export function extractPlaylistId(url?: string): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (
      !parsed.hostname.includes("youtube.com") &&
      parsed.hostname !== "youtu.be"
    ) {
      return null
    }
    const listId = parsed.searchParams.get("list")
    return listId?.trim() || null
  } catch {
    return null
  }
}

export function extractPlaylistFromDocument(
  doc: Document = document
): PlaylistData | null {
  const items: PlaylistVideoItem[] = []
  const seen = new Set<string>()

  const pushVideo = (href: string | null | undefined, rawTitle?: string | null) => {
    if (!href || items.length >= MAX_PLAYLIST_TABS) return
    const videoId = extractVideoId(
      href.startsWith("http") ? href : `https://www.youtube.com${href}`
    )
    if (!videoId || seen.has(videoId)) return
    seen.add(videoId)
    items.push({
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      title: cleanVideoTitle(rawTitle || undefined)
    })
  }

  // 1. Sidebar playlist panel (on /watch?v=...&list=...)
  const panelItems = doc.querySelectorAll("ytd-playlist-panel-video-renderer")
  if (panelItems.length > 0) {
    panelItems.forEach((renderer) => {
      const link = renderer.querySelector<HTMLAnchorElement>(
        'a#wc-endpoint[href*="v="], a[href*="v="]'
      )
      const titleEl = renderer.querySelector("#video-title")
      pushVideo(link?.getAttribute("href"), titleEl?.textContent?.trim())
    })
    if (items.length > 0) {
      const panelTitle =
        doc
          .querySelector(
            "ytd-playlist-panel-renderer .title a, ytd-playlist-panel-renderer yt-formatted-string.title"
          )
          ?.textContent?.trim() || "YouTube Playlist"
      return { title: cleanVideoTitle(panelTitle), items }
    }
  }

  // 2. Full playlist page (/playlist?list=...)
  const pageItems = doc.querySelectorAll("ytd-playlist-video-renderer")
  if (pageItems.length > 0) {
    pageItems.forEach((renderer) => {
      const link = renderer.querySelector<HTMLAnchorElement>(
        'a#video-title[href*="v="], a[href*="v="]'
      )
      pushVideo(
        link?.getAttribute("href"),
        link?.getAttribute("title") || link?.textContent?.trim()
      )
    })
    if (items.length > 0) {
      const headerTitle =
        doc
          .querySelector(
            "ytd-playlist-header-renderer h1 yt-formatted-string, yt-page-header-view-model h1, #header-description .title"
          )
          ?.textContent?.trim() || cleanVideoTitle(doc.title)
      return { title: cleanVideoTitle(headerTitle), items }
    }
  }

  return null
}

function parseYtInitialData(html: string): PlaylistData | null {
  const match = html.match(
    /var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s
  )
  if (!match?.[1]) return null

  try {
    const data = JSON.parse(match[1])
    const items: PlaylistVideoItem[] = []
    const seen = new Set<string>()

    const walk = (node: unknown) => {
      if (!node || typeof node !== "object" || items.length >= MAX_PLAYLIST_TABS) {
        return
      }
      if (Array.isArray(node)) {
        for (const child of node) walk(child)
        return
      }
      const record = node as Record<string, unknown>
      const renderer = record.playlistVideoRenderer as
        | {
            videoId?: string
            title?: { runs?: { text?: string }[]; simpleText?: string }
          }
        | undefined
      if (renderer?.videoId && !seen.has(renderer.videoId)) {
        seen.add(renderer.videoId)
        const title =
          renderer.title?.simpleText ||
          renderer.title?.runs?.map((r) => r.text || "").join("") ||
          "Untitled video"
        items.push({
          videoId: renderer.videoId,
          url: `https://www.youtube.com/watch?v=${renderer.videoId}`,
          title: cleanVideoTitle(title)
        })
        return
      }
      for (const value of Object.values(record)) {
        walk(value)
      }
    }

    walk(data)
    if (items.length === 0) return null

    const metaTitle =
      data?.metadata?.playlistMetadataRenderer?.title ||
      data?.header?.playlistHeaderRenderer?.title?.simpleText ||
      data?.header?.pageHeaderRenderer?.pageTitle ||
      html.match(/<title>([^<]+)<\/title>/i)?.[1] ||
      "YouTube Playlist"

    return {
      title: cleanVideoTitle(String(metaTitle)),
      items
    }
  } catch {
    return null
  }
}

export async function fetchPlaylistVideos(
  listId: string
): Promise<PlaylistData | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`,
      { credentials: "include" }
    )
    if (!res.ok) return null
    const html = await res.text()
    const parsed = parseYtInitialData(html)
    if (parsed) return parsed

    // Regex fallback if ytInitialData format shifts
    const items: PlaylistVideoItem[] = []
    const seen = new Set<string>()
    const videoRegex = /"playlistVideoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"/g
    let m: RegExpExecArray | null
    while ((m = videoRegex.exec(html)) !== null && items.length < MAX_PLAYLIST_TABS) {
      const videoId = m[1]
      if (seen.has(videoId)) continue
      seen.add(videoId)
      items.push({
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        title: "Untitled video"
      })
    }
    if (items.length === 0) return null

    const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
    return {
      title: cleanVideoTitle(titleMatch?.[1] || "YouTube Playlist"),
      items
    }
  } catch {
    return null
  }
}
