export interface WatchProgressEntry {
  currentTime: number
  duration: number
  percent: number
  updatedAt: number
}

export const WATCH_PROGRESS_CACHE_KEY = "ytWatchProgress"
export const WATCH_PROGRESS_MAX = 500
export const WATCHED_THRESHOLD_PERCENT = 90

export function normalizeWatchProgress(
  currentTime: number,
  duration: number
): WatchProgressEntry | null {
  if (
    !Number.isFinite(currentTime) ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {
    return null
  }
  const clamped = Math.max(0, Math.min(currentTime, duration))
  const percent = Math.round((clamped / duration) * 1000) / 10
  return {
    currentTime: Math.floor(clamped),
    duration: Math.floor(duration),
    percent,
    updatedAt: Date.now()
  }
}

export function shouldResumePlayback(entry?: WatchProgressEntry): boolean {
  if (!entry) return false
  return entry.currentTime >= 5 && entry.percent < 95
}

export function pruneWatchProgressMap(
  map: Record<string, WatchProgressEntry>
): Record<string, WatchProgressEntry> {
  const entries = Object.entries(map)
  if (entries.length <= WATCH_PROGRESS_MAX) return map
  entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
  const next: Record<string, WatchProgressEntry> = {}
  for (let i = 0; i < WATCH_PROGRESS_MAX; i++) {
    next[entries[i][0]] = entries[i][1]
  }
  return next
}
