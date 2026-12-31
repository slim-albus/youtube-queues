export interface DislikeData {
  videoId: string
  likes: number
  dislikes: number
  rating: number
  fetchedAt: number
}

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{6,20}$/

export function isValidVideoId(videoId: string | null | undefined): videoId is string {
  return Boolean(videoId && VIDEO_ID_PATTERN.test(videoId))
}

/**
 * Formats integer counts compactly to match YouTube's native like/dislike pill (e.g. 1.2K, 3.4M).
 */
export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return "0"
  if (count < 1_000) return String(Math.round(count))
  if (count < 10_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K`
  if (count < 1_000_000) return `${Math.floor(count / 1_000)}K`
  if (count < 10_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  }
  if (count < 1_000_000_000) return `${Math.floor(count / 1_000_000)}M`
  return `${(count / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`
}

export function formatDislikeTooltip(likes: number, dislikes: number): string {
  const total = likes + dislikes
  const dislikeLabel = `${dislikes.toLocaleString()} dislike${dislikes === 1 ? "" : "s"}`
  if (total <= 0) return dislikeLabel
  const likeRatio = ((likes / total) * 100).toFixed(1).replace(/\.0$/, "")
  return `${dislikeLabel} · ${likeRatio}% likes`
}
