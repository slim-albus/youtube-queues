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

/**
 * Authentic Chrome Vertical Tabs group palette.
 * Dark mode uses Chrome's pastel pills with crisp dark ink on #1c2027.
 * Light mode uses Chrome's saturated pills with crisp high-contrast ink.
 */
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

export const colorMap: Record<string, string> = {
  grey: "#c8cdd6",
  blue: "#a8bcff",
  red: "#ff928b",
  yellow: "#fde293",
  green: "#81c995",
  pink: "#ff8bcb",
  purple: "#d7aefb",
  cyan: "#78d9ec",
  orange: "#fcad70"
}

export function getGroupHexColor(color?: string): string {
  return (color && colorMap[color]) || colorMap.grey
}

export function getGroupPalette(
  color: string | undefined,
  isDark: boolean
): GroupPalette {
  const map = isDark ? darkGroupPaletteMap : lightGroupPaletteMap
  return (color && map[color]) || map.grey
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "")
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(200, 205, 214, ${alpha})`
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function isYoutubeUrl(url?: string): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return (
      parsed.hostname === "youtube.com" ||
      parsed.hostname.endsWith(".youtube.com") ||
      parsed.hostname === "youtu.be"
    )
  } catch {
    return false
  }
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

export function debounce<T extends (...args: any[]) => void>(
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
