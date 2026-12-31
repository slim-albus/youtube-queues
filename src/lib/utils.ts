import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export interface GroupPalette {
  pillBg: string
  pillText: string
  line: string
}

export const darkGroupPaletteMap: Record<string, GroupPalette> = {
  grey: { pillBg: "#dfe2e9", pillText: "#1c2027", line: "#c8cdd6" },
  blue: { pillBg: "#a8bcff", pillText: "#141a2b", line: "#a8bcff" },
  red: { pillBg: "#ff928b", pillText: "#2b1311", line: "#ff928b" },
  yellow: { pillBg: "#fde293", pillText: "#28210c", line: "#fde293" },
  green: { pillBg: "#81c995", pillText: "#102617", line: "#81c995" },
  pink: { pillBg: "#ff8bcb", pillText: "#2b1120", line: "#ff8bcb" },
  purple: { pillBg: "#d7aefb", pillText: "#21122e", line: "#d7aefb" },
  cyan: { pillBg: "#78d9ec", pillText: "#0e252a", line: "#78d9ec" },
  orange: { pillBg: "#fcad70", pillText: "#2c180a", line: "#fcad70" }
}

export const lightGroupPaletteMap: Record<string, GroupPalette> = {
  grey: { pillBg: "#5f6368", pillText: "#ffffff", line: "#5f6368" },
  blue: { pillBg: "#1a73e8", pillText: "#ffffff", line: "#1a73e8" },
  red: { pillBg: "#d93025", pillText: "#ffffff", line: "#d93025" },
  yellow: { pillBg: "#f9ab00", pillText: "#1c2027", line: "#f9ab00" },
  green: { pillBg: "#188038", pillText: "#ffffff", line: "#188038" },
  pink: { pillBg: "#d01884", pillText: "#ffffff", line: "#d01884" },
  purple: { pillBg: "#9334e6", pillText: "#ffffff", line: "#9334e6" },
  cyan: { pillBg: "#007b83", pillText: "#ffffff", line: "#007b83" },
  orange: { pillBg: "#e8710a", pillText: "#ffffff", line: "#e8710a" }
}

export function getGroupHexColor(color?: string): string {
  return (
    (color && darkGroupPaletteMap[color]?.line) || darkGroupPaletteMap.grey.line
  )
}

export function getGroupPalette(
  color: string | undefined,
  isDark: boolean
): GroupPalette {
  const map = isDark ? darkGroupPaletteMap : lightGroupPaletteMap
  return (color && map[color]) || map.grey
}

/**
 * Returns true if the URL is a YouTube outbound redirect link (youtube.com/redirect).
 */
export function isYoutubeRedirectUrl(url?: string): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    const isYtHost =
      parsed.hostname === "youtube.com" ||
      parsed.hostname.endsWith(".youtube.com")
    return isYtHost && parsed.pathname === "/redirect"
  } catch {
    return false
  }
}

/**
 * Extracts the validated http(s) destination URL from a YouTube redirect link's `q` param.
 */
export function extractYoutubeRedirectTarget(url?: string): string | null {
  if (!isYoutubeRedirectUrl(url) || !url) return null
  try {
    const parsed = new URL(url)
    const target = parsed.searchParams.get("q")
    if (!target) return null
    const targetUrl = new URL(target)
    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
      return null
    }
    return targetUrl.href
  } catch {
    return null
  }
}

export function isYoutubeUrl(url?: string): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    const isYtHost =
      parsed.hostname === "youtube.com" ||
      parsed.hostname.endsWith(".youtube.com") ||
      parsed.hostname === "youtu.be"
    if (!isYtHost) return false
    // Outbound redirect links (/redirect) are not YouTube destination pages
    if (parsed.hostname !== "youtu.be" && parsed.pathname === "/redirect") {
      return false
    }
    return true
  } catch {
    return false
  }
}

export type YouTubePageType =
  | "video"
  | "channel"
  | "playlist"
  | "search"
  | "subscriptions"
  | "history"
  | "library"
  | "home"

export function getYoutubePageType(url?: string): YouTubePageType {
  if (!url) return "home"
  if (extractVideoId(url)) return "video"
  try {
    const { pathname, searchParams } = new URL(url)
    if (
      pathname.startsWith("/@") ||
      pathname.startsWith("/channel/") ||
      pathname.startsWith("/c/") ||
      pathname.startsWith("/user/")
    ) {
      return "channel"
    }
    if (pathname === "/playlist" && searchParams.has("list")) {
      return "playlist"
    }
    if (pathname === "/results") return "search"
    if (pathname.startsWith("/feed/subscriptions")) return "subscriptions"
    if (pathname.startsWith("/feed/history")) return "history"
    if (
      pathname.startsWith("/feed/library") ||
      pathname.startsWith("/feed/you") ||
      pathname.startsWith("/feed/playlists")
    ) {
      return "library"
    }
  } catch {
    return "home"
  }
  return "home"
}

/**
 * Extract YouTube video ID from watch, shorts, embed, or youtu.be URLs.
 */
export function extractVideoId(url?: string): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.hostname.includes("youtube.com")) {
      if (parsed.pathname === "/watch") {
        return parsed.searchParams.get("v")
      }
      if (parsed.pathname.startsWith("/shorts/")) {
        return parsed.pathname.split("/")[2] || null
      }
      if (parsed.pathname.startsWith("/embed/")) {
        return parsed.pathname.split("/")[2] || null
      }
    } else if (parsed.hostname === "youtu.be") {
      return parsed.pathname.slice(1).split("?")[0] || null
    }
  } catch {
    return null
  }
  return null
}

/**
 * Strip YouTube notification counter prefix like "(3) " and trailing " - YouTube".
 */
export function cleanVideoTitle(title?: string): string {
  if (!title) return "Untitled video"
  return (
    title
      .replace(/^\(\d+\)\s*/, "")
      .replace(/\s*-\s*YouTube$/i, "")
      .trim() || title
  )
}

export function getThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
}

export function formatRam(mb: number): string {
  if (mb >= 1000) {
    return `~${(mb / 1000).toFixed(1)} GB`
  }
  return `~${mb} MB`
}

export function debounce<T extends (...args: never[]) => void>(
  fn: T,
  waitMs: number
): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null

  const debounced = (...args: Parameters<T>) => {
    if (timer !== null) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      timer = null
      fn(...args)
    }, waitMs)
  }

  debounced.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  return debounced
}
