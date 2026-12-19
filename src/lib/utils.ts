import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const colorMap: Record<string, string> = {
  grey: "#9aa0a6",
  blue: "#60a5fa",
  red: "#ef4444",
  yellow: "#facc15",
  green: "#4ade80",
  pink: "#f472b6",
  purple: "#c084fc",
  cyan: "#22d3ee",
  orange: "#fb923c"
}

export function getGroupHexColor(color?: string): string {
  return (color && colorMap[color]) || colorMap.grey
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "")
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(154, 160, 166, ${alpha})`
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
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
  return title
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s*-\s*YouTube$/i, "")
    .trim() || title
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
