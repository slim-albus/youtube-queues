import React, { memo, useEffect, useState } from "react"
import {
  Clapperboard,
  History,
  Library,
  ListVideo,
  Moon,
  Pause,
  Play,
  Search,
  User,
  Volume2,
  VolumeX,
  X
} from "lucide-react"

import { extractPlaylistId } from "../lib/playlist"
import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Tab } from "../lib/types"
import {
  cleanVideoTitle,
  cn,
  extractVideoId,
  getThumbnailUrl,
  getYoutubePageType
} from "../lib/utils"
import { VideoMetadata } from "../lib/video-metadata"
import { WATCHED_THRESHOLD_PERCENT, WatchProgressEntry } from "../lib/watch-progress"
import { HighlightText } from "./HighlightText"
import { YouTubeIcon } from "./YouTubeIcon"

const YT_FAVICON_FALLBACK = "https://www.youtube.com/favicon.ico"

interface TabItemProps {
  tab: Tab
  groupColorHex: string
  tabViewMode: TabViewMode
  showAudioIndicator: boolean
  showWatchProgress?: boolean
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  realMemoryMb?: number
  pageImageUrl?: string
  cachedTitle?: string
  videoMeta?: VideoMetadata
  watchProgress?: WatchProgressEntry
  windowLabel?: string
  isPlayingOverride?: boolean
  searchQuery?: string
  isBeingDragged?: boolean
  dropIndicator?: "before" | "after" | null
  onHoverTab?: (tabId: number) => void
  onRequestVideoMeta?: (tab: Tab) => void
  onDragStart: (e: React.DragEvent, tab: Tab) => void
  onDragOver: (e: React.DragEvent, tab: Tab) => void
  onDragEnd: () => void
  onDrop: (e: React.DragEvent, tab: Tab) => void
  handleGoToTab: (tab: Tab) => void
  handleKeyboardMove?: (tab: Tab, direction: "up" | "down") => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export const TabItem = memo(function TabItem({
  tab,
  groupColorHex,
  tabViewMode,
  showAudioIndicator,
  showWatchProgress = true,
  closeButtonBehavior,
  activeTabId,
  realMemoryMb,
  pageImageUrl,
  cachedTitle,
  videoMeta,
  watchProgress,
  windowLabel,
  isPlayingOverride,
  searchQuery = "",
  isBeingDragged = false,
  dropIndicator = null,
  onHoverTab,
  onRequestVideoMeta,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  handleGoToTab,
  handleKeyboardMove,
  closeTab,
  unloadTab,
  toggleMuteTab,
  togglePlayPauseTab,
  onContextMenu
}: TabItemProps) {
  const [thumbFailed, setThumbFailed] = useState(false)
  const [pageImgFailed, setPageImgFailed] = useState(false)
  const [faviconFailed, setFaviconFailed] = useState(false)

  const targetUrl = tab.url || tab.pendingUrl
  const isActive = activeTabId === tab.id
  const isAsleep = Boolean(tab.discarded)
  const isMuted = Boolean(tab.mutedInfo?.muted)
  const isVideoPlaying =
    isPlayingOverride !== undefined ? isPlayingOverride : Boolean(tab.audible)
  const rawTitle = (tab.title || "").trim()
  const isPlaceholderTitle =
    !rawTitle ||
    rawTitle === "YouTube" ||
    /^https?:\/\//i.test(rawTitle) ||
    /^(www\.)?youtube\.com\b/i.test(rawTitle)
  const fallbackTitle = cachedTitle || videoMeta?.title
  const displayTitle =
    isPlaceholderTitle && fallbackTitle
      ? cleanVideoTitle(fallbackTitle)
      : cleanVideoTitle(tab.title)
  const videoId = extractVideoId(targetUrl)
  const pageType = getYoutubePageType(targetUrl)
  const isPlaylist =
    pageType === "playlist" || Boolean(extractPlaylistId(targetUrl))
  const showVideoThumb = pageType === "video" && videoId && !thumbFailed

  // Lazily load rich metadata only for visible detailed-mode video cards
  useEffect(() => {
    if (
      tabViewMode === "detailed" &&
      pageType === "video" &&
      videoId &&
      (!videoMeta || (!videoMeta.channelUrl && videoMeta.channelName)) &&
      onRequestVideoMeta
    ) {
      onRequestVideoMeta(tab)
    }
    // Depend on primitive fields so unrelated tab object churn doesn't re-trigger
  }, [
    tabViewMode,
    pageType,
    videoId,
    videoMeta?.videoId,
    videoMeta?.channelUrl,
    tab.id,
    tab.discarded,
    onRequestVideoMeta
  ])

  const memoryText = isAsleep
    ? "Asleep (0 MB RAM)"
    : realMemoryMb
      ? `${realMemoryMb} MB RAM (Active)`
      : "~240 MB RAM (Active)"
  const tooltipText = isPlaylist
    ? `${displayTitle} • Playlist • ${memoryText}`
    : `${displayTitle} • ${memoryText}`

  const shouldUnloadFirst =
    !isAsleep && closeButtonBehavior === "unload_then_close"

  const handleSingleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (shouldUnloadFirst) {
      unloadTab(tab.id!, e)
    } else {
      closeTab(tab.id!, e)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      handleGoToTab(tab)
    } else if (e.altKey && e.key === "ArrowUp" && handleKeyboardMove) {
      e.preventDefault()
      handleKeyboardMove(tab, "up")
    } else if (e.altKey && e.key === "ArrowDown" && handleKeyboardMove) {
      e.preventDefault()
      handleKeyboardMove(tab, "down")
    }
  }

  const metaParts: string[] = []
  if (pageType === "video") {
    if (videoMeta?.viewCount) metaParts.push(`${videoMeta.viewCount} views`)
    if (videoMeta?.publishedText) metaParts.push(videoMeta.publishedText)
  } else if (pageType === "home") {
    metaParts.push("Home feed")
  } else if (pageType === "search") {
    metaParts.push("Search results")
  } else if (pageType === "subscriptions") {
    metaParts.push("Subscriptions")
  } else if (pageType === "history") {
    metaParts.push("Watch history")
  } else if (pageType === "library") {
    metaParts.push("Library")
  } else if (pageType === "channel") {
    metaParts.push("Channel")
  } else if (pageType === "playlist") {
    metaParts.push("Playlist")
  }
  const isWatched = Boolean(
    showWatchProgress &&
      watchProgress &&
      watchProgress.percent >= WATCHED_THRESHOLD_PERCENT
  )
  const progressPct =
    showWatchProgress && watchProgress && watchProgress.percent >= 2
      ? Math.min(100, isWatched ? 100 : watchProgress.percent)
      : 0
  if (isWatched) metaParts.push("Watched")
  const metaLine = metaParts.join(" · ")
  const compactRamChip = isAsleep
    ? "0 MB"
    : realMemoryMb
      ? `${realMemoryMb} MB`
      : "~240 MB"
  const activeRamLabel =
    !isAsleep && realMemoryMb ? `${realMemoryMb} MB` : ""

  const renderActionButtons = (overlay = false) => (
    <div
      className={cn(
        "flex items-center gap-0.5 shrink-0",
        overlay &&
          "absolute top-1.5 right-1.5 z-10 rounded-md bg-popover/95 backdrop-blur-sm border border-border/70 shadow-sm p-0.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity motion-reduce:transition-none"
      )}>
      {!isAsleep && videoId && (
        <button
          type="button"
          onClick={(e) => togglePlayPauseTab(tab.id!, e)}
          aria-label={isVideoPlaying ? "Pause video" : "Play video"}
          className={cn(
            "p-1 rounded hover:bg-surface-active text-foreground transition-all motion-reduce:transition-none focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            !overlay &&
              (isVideoPlaying
                ? "opacity-90"
                : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto")
          )}
          title={isVideoPlaying ? "Pause" : "Play"}>
          {isVideoPlaying ? (
            <Pause size={12.5} strokeWidth={1.9} aria-hidden="true" />
          ) : (
            <Play size={12.5} strokeWidth={1.9} aria-hidden="true" />
          )}
        </button>
      )}

      {showAudioIndicator && (tab.audible || isMuted) && (
        <button
          type="button"
          onClick={(e) => toggleMuteTab(tab.id!, e)}
          aria-label={isMuted ? "Unmute tab" : "Mute tab"}
          aria-pressed={isMuted}
          className="p-1 rounded hover:bg-surface-active transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={
            isMuted ? "Muted — Click to unmute" : "Playing — Click to mute"
          }>
          {isMuted ? (
            <VolumeX
              size={12.5}
              strokeWidth={1.85}
              aria-hidden="true"
              className="text-rose-400"
            />
          ) : (
            <Volume2
              size={12.5}
              strokeWidth={1.85}
              aria-hidden="true"
              className="text-foreground"
            />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={handleSingleButtonClick}
        aria-label={shouldUnloadFirst ? "Unload tab" : "Close tab"}
        className={cn(
          "p-1 rounded transition-opacity motion-reduce:transition-none hover:bg-surface-active focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          !overlay &&
            "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto",
          shouldUnloadFirst
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground"
        )}
        title={
          shouldUnloadFirst ? "Sleep tab (click again to close)" : "Close tab"
        }>
        {shouldUnloadFirst ? (
          <Moon size={12.5} strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <X size={12.5} strokeWidth={1.85} aria-hidden="true" />
        )}
      </button>
    </div>
  )

  const renderThumbnail = () => {
    const dimClass = isAsleep
      ? "grayscale opacity-60 group-hover:grayscale-0 group-hover:opacity-95"
      : "opacity-100"

    if (pageType === "video") {
      return (
        <div className="relative w-[96px] h-[54px] rounded-[7px] overflow-hidden shrink-0 bg-secondary/70 ring-1 ring-inset ring-black/10 dark:ring-white/10 flex items-center justify-center">
          {showVideoThumb ? (
            <img
              src={getThumbnailUrl(videoId)}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbFailed(true)}
              className={cn(
                "w-full h-full object-cover transition-opacity duration-150 motion-reduce:transition-none",
                dimClass
              )}
            />
          ) : (
            <Play
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-muted-foreground"
            />
          )}
          {isPlaylist && (
            <span
              aria-hidden="true"
              title="Playlist"
              className="pointer-events-none absolute top-1 left-1 rounded-[3px] bg-black/75 p-[2px] text-white flex items-center justify-center">
              <ListVideo size={9.5} strokeWidth={2.2} />
            </span>
          )}
          {videoMeta?.duration && (
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute right-1 rounded-[3px] bg-black/80 px-1 py-[1px] text-[9.5px] font-semibold leading-[1.15] text-white tabular-nums tracking-[0.01em]",
                progressPct > 0 ? "bottom-[5px]" : "bottom-1"
              )}>
              {videoMeta.duration}
            </span>
          )}
          {progressPct > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-black/45">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-brand rounded-r-full transition-[width] duration-200"
              />
            </div>
          )}
        </div>
      )
    }

    if (pageType === "channel") {
      return (
        <div className="relative w-[96px] h-[54px] shrink-0 rounded-[7px] bg-secondary/50 ring-1 ring-inset ring-black/10 dark:ring-white/10 flex items-center justify-center">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-card ring-1 ring-border flex items-center justify-center">
            {pageImageUrl && !pageImgFailed ? (
              <img
                src={pageImageUrl}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setPageImgFailed(true)}
                className={cn(
                  "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                  dimClass
                )}
              />
            ) : (
              <User
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
                className="text-muted-foreground"
              />
            )}
          </div>
        </div>
      )
    }

    if (pageType === "playlist") {
      return (
        <div className="relative w-[96px] h-[54px] rounded-[7px] overflow-hidden shrink-0 bg-secondary/70 ring-1 ring-inset ring-black/10 dark:ring-white/10 flex items-center justify-center">
          {pageImageUrl && !pageImgFailed ? (
            <>
              <img
                src={pageImageUrl}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setPageImgFailed(true)}
                className={cn(
                  "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                  dimClass
                )}
              />
              <span
                aria-hidden="true"
                title="Playlist"
                className="pointer-events-none absolute bottom-1 right-1 rounded-[3px] bg-black/80 px-1 py-[1px] text-white flex items-center gap-0.5 text-[9.5px] font-medium">
                <ListVideo size={9.5} strokeWidth={2.2} />
                <span>List</span>
              </span>
            </>
          ) : (
            <ListVideo
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-muted-foreground"
            />
          )}
        </div>
      )
    }

    const pageCardMeta: Partial<
      Record<typeof pageType, { icon: typeof Search; label: string; tint: string }>
    > = {
      search: {
        icon: Search,
        label: "SEARCH",
        tint: "from-sky-500/15 via-secondary/80 to-card text-sky-400/90"
      },
      subscriptions: {
        icon: Clapperboard,
        label: "SUBS",
        tint: "from-rose-500/15 via-secondary/80 to-card text-rose-400/90"
      },
      history: {
        icon: History,
        label: "HISTORY",
        tint: "from-amber-500/15 via-secondary/80 to-card text-amber-400/90"
      },
      library: {
        icon: Library,
        label: "LIBRARY",
        tint: "from-violet-500/15 via-secondary/80 to-card text-violet-400/90"
      }
    }
    const meta = pageCardMeta[pageType]
    if (meta) {
      const PageIcon = meta.icon
      return (
        <div
          className={cn(
            "w-[96px] h-[54px] rounded-[7px] shrink-0 bg-gradient-to-br ring-1 ring-inset ring-black/10 dark:ring-white/10 flex flex-col items-center justify-center gap-1 transition-opacity motion-reduce:transition-none",
            meta.tint,
            dimClass
          )}>
          <PageIcon size={16} strokeWidth={1.85} aria-hidden="true" />
          <span className="text-[8.5px] font-bold tracking-[0.12em] opacity-80 leading-none">
            {meta.label}
          </span>
        </div>
      )
    }

    return (
      <div
        className={cn(
          "relative w-[96px] h-[54px] rounded-[7px] overflow-hidden shrink-0 bg-gradient-to-br from-[#ff0000]/18 via-secondary/85 to-card ring-1 ring-inset ring-black/10 dark:ring-white/10 flex flex-col items-center justify-center gap-1 transition-opacity motion-reduce:transition-none",
          dimClass
        )}>
        <YouTubeIcon size={22} />
        <span className="text-[8.5px] font-bold tracking-[0.12em] text-foreground/65 leading-none">
          HOME
        </span>
      </div>
    )
  }

  return (
    <div
      role="listitem"
      onDragOver={(e) => {
        // Let queue drags bubble up to QueueItem so reordering works over expanded queues
        if (e.dataTransfer.types.includes("application/x-ytq-queue")) return
        e.stopPropagation()
        onDragOver(e, tab)
      }}
      onDrop={(e) => {
        if (e.dataTransfer.types.includes("application/x-ytq-queue")) return
        e.stopPropagation()
        onDrop(e, tab)
      }}
      className={cn(
        "ytq-tab-row relative min-w-0",
        tabViewMode === "compact" && "ytq-tab-row-compact"
      )}>
      {dropIndicator === "before" && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: groupColorHex }}
          className="pointer-events-none absolute top-0 left-1 right-1 h-0.5 rounded-full z-20"
        />
      )}

      <div
        role="button"
        tabIndex={0}
        draggable
        aria-label={`${displayTitle}.${isPlaylist ? " Playlist." : ""} ${memoryText}`}
        aria-current={isActive ? "true" : undefined}
        onDragStart={(e) => {
          e.stopPropagation()
          onDragStart(e, tab)
        }}
        onDragEnd={onDragEnd}
        onClick={() => handleGoToTab(tab)}
        onKeyDown={handleKeyDown}
        onMouseEnter={() => {
          if (onHoverTab && tab.id !== undefined) onHoverTab(tab.id)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          onContextMenu(e, tab)
        }}
        className={cn(
          "group relative rounded-lg transition-colors motion-reduce:transition-none cursor-pointer select-none min-w-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tabViewMode === "detailed"
            ? "flex items-start gap-2.5 px-1.5 py-1.5"
            : "flex items-center justify-between gap-2 px-2 py-1.5",
          isBeingDragged
            ? "opacity-0"
            : isActive
              ? "bg-surface-active text-foreground"
              : "hover:bg-surface-hover"
        )}>
        {tabViewMode === "detailed" ? (
          <>
            {renderThumbnail()}

            <div
              className={cn(
                "min-w-0 flex-1 flex flex-col min-h-[54px] py-[1px]",
                pageType === "video" ? "justify-between" : "justify-center gap-1"
              )}>
              <div className="min-w-0">
                <span
                  className={cn(
                    "block text-[12.5px] leading-[1.28] tracking-[-0.008em] line-clamp-2 transition-colors motion-reduce:transition-none",
                    isAsleep
                      ? "text-foreground/70 group-hover:text-foreground font-normal"
                      : isActive
                        ? "text-foreground font-semibold"
                        : "text-foreground/95 font-medium"
                  )}
                  title={tooltipText}>
                  <HighlightText text={displayTitle} query={searchQuery} />
                </span>
                {videoMeta?.channelName && (
                  <span className="block text-[11px] font-normal text-muted-foreground leading-[1.25] truncate mt-[2px]">
                    <HighlightText
                      text={videoMeta.channelName}
                      query={searchQuery}
                    />
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-[10.5px] text-muted-foreground/80 leading-tight tabular-nums truncate">
                  {metaLine || (isAsleep ? "Asleep" : compactRamChip)}
                </span>

                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground/80">
                  {showAudioIndicator && isMuted && (
                    <VolumeX
                      size={11}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="text-rose-400"
                    />
                  )}
                  {showAudioIndicator && tab.audible && !isMuted && (
                    <Volume2
                      size={11}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="text-foreground"
                    />
                  )}
                  {windowLabel && (
                    <span className="text-[9.5px] font-semibold tabular-nums opacity-75">
                      {windowLabel}
                    </span>
                  )}
                  {isAsleep ? (
                    <Moon
                      size={10.5}
                      strokeWidth={1.85}
                      aria-hidden="true"
                      className="opacity-65"
                    />
                  ) : (
                    activeRamLabel && (
                      <span
                        title={memoryText}
                        className="text-[9.5px] font-mono tabular-nums text-muted-foreground/75">
                        {activeRamLabel}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            {renderActionButtons(true)}
          </>
        ) : (
          <>
            {/* Compact Left Content */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
              {pageType === "channel" && pageImageUrl && !pageImgFailed ? (
                <img
                  src={pageImageUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setPageImgFailed(true)}
                  className={cn(
                    "w-4 h-4 shrink-0 rounded-full object-cover transition-opacity motion-reduce:transition-none",
                    isAsleep
                      ? "grayscale opacity-50 group-hover:opacity-85"
                      : "opacity-100"
                  )}
                />
              ) : (
                <img
                  src={
                    faviconFailed
                      ? YT_FAVICON_FALLBACK
                      : tab.favIconUrl || YT_FAVICON_FALLBACK
                  }
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={() => setFaviconFailed(true)}
                  className={cn(
                    "w-4 h-4 shrink-0 rounded-[3px] transition-opacity motion-reduce:transition-none",
                    isAsleep
                      ? "grayscale opacity-50 group-hover:opacity-85"
                      : "opacity-100"
                  )}
                />
              )}

              <div className="min-w-0 flex-1 overflow-hidden">
                <span
                  className={cn(
                    "block text-[12.5px] leading-snug truncate transition-colors motion-reduce:transition-none",
                    isAsleep
                      ? "text-muted-foreground group-hover:text-foreground"
                      : isActive
                        ? "text-foreground font-medium"
                        : "text-foreground/95"
                  )}
                  title={tooltipText}>
                  <HighlightText text={displayTitle} query={searchQuery} />
                </span>
              </div>
            </div>

            {renderActionButtons(false)}
          </>
        )}
      </div>

      {dropIndicator === "after" && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: groupColorHex }}
          className="pointer-events-none absolute bottom-0 left-1 right-1 h-0.5 rounded-full z-20"
        />
      )}
    </div>
  )
})
