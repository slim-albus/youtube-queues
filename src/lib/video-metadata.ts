export interface VideoMetadata {
  videoId: string
  title?: string
  channelName?: string
  channelUrl?: string
  viewCount?: string
  publishedText?: string
  duration?: string
  fetchedAt: number
}

export const VIDEO_META_CACHE_KEY = "ytVideoMetaCache"
export const VIDEO_META_CACHE_MAX = 600
export const VIDEO_META_TTL_MS = 7 * 24 * 60 * 60 * 1000

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

export function formatCompactViews(raw: number | string | undefined): string | undefined {
  if (raw === undefined || raw === null) return undefined
  const text = String(raw).trim()
  if (!text) return undefined

  // Already compact like "1.2M views" or "14K"
  if (/[kmb]/i.test(text)) {
    return text.replace(/\s*views?$/i, "").trim()
  }

  const digits = text.replace(/[^\d]/g, "")
  if (!digits) return undefined
  const n = Number(digits)
  if (!Number.isFinite(n) || n < 0) return undefined
  if (n < 1_000) return String(n)
  if (n < 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`
  if (n < 1_000_000) return `${Math.floor(n / 1_000)}K`
  if (n < 10_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  if (n < 1_000_000_000) return `${Math.floor(n / 1_000_000)}M`
  return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`
}

export function formatDurationSeconds(seconds: number): string | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  }
  return `${m}:${String(s).padStart(2, "0")}`
}

export function parseIsoDuration(iso: string | undefined): string | undefined {
  if (!iso) return undefined
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i)
  if (!match) return undefined
  const h = Number(match[1] || 0)
  const m = Number(match[2] || 0)
  const s = Number(match[3] || 0)
  return formatDurationSeconds(h * 3600 + m * 60 + s)
}

export function formatRelativeDate(dateStr: string | undefined): string | undefined {
  if (!dateStr) return undefined
  const trimmed = dateStr.trim()
  if (!trimmed) return undefined
  if (/ago|today|yesterday|streamed|premiered/i.test(trimmed)) {
    return trimmed
  }

  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) return trimmed

  const diffMs = Date.now() - parsed
  if (diffMs < 0) return new Date(parsed).toLocaleDateString()
  const days = Math.floor(diffMs / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "1d ago"
  if (days < 7) return `${days}d ago`
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  const years = Math.floor(days / 365)
  return `${years}y ago`
}

function matchMetaAttr(html: string, attr: string, value: string): string | undefined {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const re1 = new RegExp(
    `<(?:meta|link)[^>]+${attr}=["']${escaped}["'][^>]+(?:content|href)=["']([^"']+)["']`,
    "i"
  )
  const m1 = html.match(re1)
  if (m1?.[1]) return decodeHtmlEntities(m1[1].trim())
  const re2 = new RegExp(
    `<(?:meta|link)[^>]+(?:content|href)=["']([^"']+)["'][^>]+${attr}=["']${escaped}["']`,
    "i"
  )
  const m2 = html.match(re2)
  return m2?.[1] ? decodeHtmlEntities(m2[1].trim()) : undefined
}

function matchJsonString(html: string, key: string): string | undefined {
  const re = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`)
  const m = html.match(re)
  if (!m?.[1]) return undefined
  try {
    return JSON.parse(`"${m[1]}"`) as string
  } catch {
    return decodeHtmlEntities(m[1])
  }
}

function normalizeChannelUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const parsed = new URL(raw, "https://www.youtube.com")
    if (
      parsed.hostname !== "youtube.com" &&
      !parsed.hostname.endsWith(".youtube.com")
    ) {
      return undefined
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined
    }
    return parsed.href
  } catch {
    return undefined
  }
}

export function parseVideoMetadataFromHtml(
  videoId: string,
  html: string
): VideoMetadata | null {
  const title =
    matchMetaAttr(html, "property", "og:title") ||
    matchMetaAttr(html, "name", "title")

  const authorBlock = html.match(
    /<span[^>]+itemprop=["']author["'][\s\S]{0,600}?<link[^>]+itemprop=["']name["'][^>]+content=["']([^"']+)["']/i
  )
  const authorUrlBlock = html.match(
    /<span[^>]+itemprop=["']author["'][\s\S]{0,600}?<link[^>]+itemprop=["']url["'][^>]+href=["']([^"']+)["']/i
  )
  const channelName =
    (authorBlock?.[1] ? decodeHtmlEntities(authorBlock[1].trim()) : undefined) ||
    matchJsonString(html, "ownerChannelName") ||
    matchJsonString(html, "author")
  const rawChannelUrl =
    (authorUrlBlock?.[1]
      ? decodeHtmlEntities(authorUrlBlock[1].trim())
      : undefined) || matchJsonString(html, "ownerProfileUrl")
  const channelUrl = normalizeChannelUrl(rawChannelUrl)

  const rawViews =
    matchMetaAttr(html, "itemprop", "interactionCount") ||
    matchJsonString(html, "viewCount")
  const viewCount = formatCompactViews(rawViews)

  const rawDate =
    matchMetaAttr(html, "itemprop", "datePublished") ||
    matchMetaAttr(html, "itemprop", "uploadDate") ||
    matchJsonString(html, "publishDate") ||
    matchJsonString(html, "uploadDate")
  const publishedText = formatRelativeDate(rawDate)

  const isoDuration = matchMetaAttr(html, "itemprop", "duration")
  const lengthSecondsRaw = matchJsonString(html, "lengthSeconds")
  const duration =
    parseIsoDuration(isoDuration) ||
    (lengthSecondsRaw ? formatDurationSeconds(Number(lengthSecondsRaw)) : undefined)

  if (!channelName && !viewCount && !publishedText && !duration && !title) {
    return null
  }

  return {
    videoId,
    title,
    channelName,
    channelUrl,
    viewCount,
    publishedText,
    duration,
    fetchedAt: Date.now()
  }
}

export function extractVideoMetadataFromDocument(
  doc: Document,
  videoId: string
): VideoMetadata | null {
  const metaContent = (selector: string): string | undefined => {
    const el = doc.querySelector(selector)
    if (!el) return undefined
    const val = el.getAttribute("content") || el.getAttribute("href")
    return val?.trim() || undefined
  }

  const title =
    metaContent('meta[property="og:title"]') ||
    doc
      .querySelector("ytd-watch-metadata h1 yt-formatted-string, h1.title yt-formatted-string")
      ?.textContent?.trim() ||
    undefined

  const channelLinkEl = doc.querySelector<HTMLAnchorElement>(
    "ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a, #upload-info #channel-name a"
  )
  const channelName =
    channelLinkEl?.textContent?.trim() ||
    metaContent('span[itemprop="author"] link[itemprop="name"]') ||
    undefined
  const channelUrl = normalizeChannelUrl(
    channelLinkEl?.href ||
      metaContent('span[itemprop="author"] link[itemprop="url"]')
  )

  const viewText =
    metaContent('meta[itemprop="interactionCount"]') ||
    doc
      .querySelector(
        "#info-strings yt-formatted-string, ytd-watch-info-text #info span"
      )
      ?.textContent?.trim() ||
    undefined
  const viewCount = formatCompactViews(viewText)

  const rawDate =
    metaContent('meta[itemprop="datePublished"]') ||
    metaContent('meta[itemprop="uploadDate"]')
  const publishedText = formatRelativeDate(rawDate)

  const videoEl =
    doc.querySelector<HTMLVideoElement>("video.html5-main-video") ||
    doc.querySelector<HTMLVideoElement>("video")
  const duration =
    (videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0
      ? formatDurationSeconds(videoEl.duration)
      : undefined) || parseIsoDuration(metaContent('meta[itemprop="duration"]'))

  if (!channelName && !viewCount && !publishedText && !duration) {
    return null
  }

  return {
    videoId,
    title,
    channelName,
    channelUrl,
    viewCount,
    publishedText,
    duration,
    fetchedAt: Date.now()
  }
}

export function pruneVideoMetaCache(
  cache: Record<string, VideoMetadata>
): Record<string, VideoMetadata> {
  const entries = Object.entries(cache)
  if (entries.length <= VIDEO_META_CACHE_MAX) return cache
  entries.sort((a, b) => (b[1].fetchedAt || 0) - (a[1].fetchedAt || 0))
  const next: Record<string, VideoMetadata> = {}
  for (let i = 0; i < VIDEO_META_CACHE_MAX; i++) {
    next[entries[i][0]] = entries[i][1]
  }
  return next
}
