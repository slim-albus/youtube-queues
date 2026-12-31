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
import { HighlightText } from "./HighlightText"
import { YouTubeIcon } from "./YouTubeIcon"

const YT_FAVICON_FALLBACK = "https://www.youtube.com/favicon.ico"

interface TabItemProps {
  tab: Tab
  groupColorHex: string
  tabViewMode: TabViewMode
  showAudioIndicator: boolean
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  realMemoryMb?: number
  pageImageUrl?: string
  cachedTitle?: string
  videoMeta?: VideoMetadata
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
  closeButtonBehavior,
  activeTabId,
  realMemoryMb,
  pageImageUrl,
  cachedTitle,
  videoMeta,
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
      !videoMeta &&
      onRequestVideoMeta
    ) {
      onRequestVideoMeta(tab)
    }
  }, [tabViewMode, pageType, videoId, videoMeta, onRequestVideoMeta, tab])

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
  if (videoMeta?.viewCount) metaParts.push(`${videoMeta.viewCount} views`)
  if (videoMeta?.publishedText) metaParts.push(videoMeta.publishedText)
  const metaLine = metaParts.join(" · ")
  const compactRamChip = isAsleep
    ? "0 MB"
    : realMemoryMb
      ? `${realMemoryMb} MB`
      : "~240 MB"

  const renderActionButtons = (alwaysVisible = false) => (
    <div className="flex items-center gap-0.5 shrink-0">
      {!isAsleep && videoId && (
        <button
          type="button"
          onClick={(e) => togglePlayPauseTab(tab.id!, e)}
          aria-label={isVideoPlaying ? "Pause video" : "Play video"}
          className={cn(
            "p-1 rounded-md hover:bg-background/60 text-foreground transition-all motion-reduce:transition-none focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isVideoPlaying || alwaysVisible
              ? "opacity-90"
              : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto"
          )}
          title={isVideoPlaying ? "Pause" : "Play"}>
          {isVideoPlaying ? (
            <Pause size={12.5} strokeWidth={1.85} aria-hidden="true" />
          ) : (
            <Play size={12.5} strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>
      )}

      {showAudioIndicator && (tab.audible || isMuted) && (
        <button
          type="button"
          onClick={(e) => toggleMuteTab(tab.id!, e)}
          aria-label={isMuted ? "Unmute tab" : "Mute tab"}
          aria-pressed={isMuted}
          className="p-1 rounded-md hover:bg-background/60 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={
            isMuted ? "Muted — Click to unmute" : "Playing — Click to mute"
          }>
          {isMuted ? (
            <VolumeX
              size={13}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-rose-400"
            />
          ) : (
            <Volume2
              size={13}
              strokeWidth={1.75}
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
          "p-1 rounded-md transition-opacity motion-reduce:transition-none hover:bg-background/60 focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          alwaysVisible
            ? "opacity-75 hover:opacity-100"
            : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto",
          shouldUnloadFirst
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground"
        )}
        title={
          shouldUnloadFirst ? "Sleep tab (click again to close)" : "Close tab"
        }>
        {shouldUnloadFirst ? (
          <Moon size={12.5} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <X size={13} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  )

  const renderThumbnail = () => {
    const dimClass = isAsleep
      ? "grayscale opacity-60 group-hover:opacity-90"
      : "opacity-100"

    if (pageType === "video") {
      return (
        <div className="relative w-[100px] h-[56px] rounded-md overflow-hidden shrink-0 bg-card border border-border/80 flex items-center justify-center">
          {showVideoThumb ? (
            <img
              src={getThumbnailUrl(videoId)}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbFailed(true)}
              className={cn(
                "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                dimClass
              )}
            />
          ) : (
            <Play
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-muted-foreground"
            />
          )}
          {isPlaylist && (
            <span
              aria-hidden="true"
              title="Playlist"
              className="pointer-events-none absolute top-1 left-1 rounded-[3px] bg-black/80 p-[2px] text-white flex items-center justify-center">
              <ListVideo size={10} strokeWidth={2.2} />
            </span>
          )}
          {videoMeta?.duration && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 right-1 rounded-[3px] bg-black/85 px-1 py-[1px] text-[9.5px] font-semibold leading-none text-white tabular-nums">
              {videoMeta.duration}
            </span>
          )}
        </div>
      )
    }

    if (pageType === "channel") {
      return (
        <div className="relative w-[100px] h-[56px] shrink-0 rounded-md bg-card/60 border border-border/60 flex items-center justify-center">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-card border border-border flex items-center justify-center">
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
        <div className="relative w-[100px] h-[56px] rounded-md overflow-hidden shrink-0 bg-card border border-border/80 flex items-center justify-center">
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
                className="pointer-events-none absolute bottom-1 right-1 rounded-[3px] bg-black/80 px-1 py-[2px] text-white flex items-center gap-0.5 text-[9.5px] font-medium">
                <ListVideo size={10} strokeWidth={2.2} />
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

    const iconMap: Partial<Record<typeof pageType, typeof Search>> = {
      search: Search,
      subscriptions: Clapperboard,
      history: History,
      library: Library
    }
    const PageIcon = iconMap[pageType]
    if (PageIcon) {
      return (
        <div className="w-[100px] h-[56px] rounded-md shrink-0 bg-card border border-border/80 flex items-center justify-center">
          <PageIcon
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </div>
      )
    }

    return (
      <div
        className={cn(
          "relative w-[100px] h-[56px] rounded-md overflow-hidden shrink-0 bg-[#ff0000] flex items-center justify-center transition-opacity motion-reduce:transition-none",
          dimClass
        )}>
        <YouTubeIcon size={26} />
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
          "group relative rounded-xl transition-colors motion-reduce:transition-none cursor-pointer select-none min-w-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tabViewMode === "detailed"
            ? "flex flex-col gap-1.5 p-2 border"
            : "flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg",
          isBeingDragged
            ? "opacity-0"
            : tabViewMode === "detailed"
              ? isActive
                ? "bg-surface-active border-foreground/20 text-foreground"
                : "bg-card/60 border-border/60 hover:bg-surface-hover"
              : isActive
                ? "bg-surface-active text-foreground"
                : "hover:bg-surface-hover"
        )}>
        {tabViewMode === "detailed" ? (
          <>
            <div className="flex items-start gap-2.5 min-w-0">
              {renderThumbnail()}
              <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                <span
                  className={cn(
                    "block text-[12px] leading-[1.3] line-clamp-2 transition-colors motion-reduce:transition-none",
                    isAsleep
                      ? "text-muted-foreground group-hover:text-foreground"
                      : isActive
                        ? "text-foreground font-semibold"
                        : "text-foreground/95 font-medium"
                  )}
                  title={tooltipText}>
                  <HighlightText text={displayTitle} query={searchQuery} />
                </span>
                {videoMeta?.channelName && (
                  <span className="block text-[10.5px] font-medium text-muted-foreground truncate">
                    <HighlightText
                      text={videoMeta.channelName}
                      query={searchQuery}
                    />
                  </span>
                )}
                {metaLine && (
                  <span className="block text-[10px] text-muted-foreground/85 tabular-nums truncate">
                    {metaLine}
                  </span>
                )}
              </div>
            </div>

            {/* Tab metadata chips + quick actions row */}
            <div className="flex items-center justify-between gap-1.5 pt-0.5 min-w-0">
              <div className="flex items-center gap-1 min-w-0 flex-wrap">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[9.5px] font-medium tabular-nums border",
                    isAsleep
                      ? "bg-background/60 border-border/60 text-muted-foreground"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                  )}
                  title={memoryText}>
                  {isAsleep ? (
                    <Moon size={8.5} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                    />
                  )}
                  <span>{isAsleep ? "Asleep" : "Active"}</span>
                </span>

                <span className="inline-flex items-center px-1.5 py-[1px] rounded-full text-[9.5px] font-mono tabular-nums bg-background/60 border border-border/50 text-muted-foreground">
                  {compactRamChip}
                </span>

                {windowLabel && (
                  <span className="inline-flex items-center px-1.5 py-[1px] rounded-full text-[9.5px] font-semibold tabular-nums bg-background/60 border border-border/50 text-muted-foreground">
                    {windowLabel}
                  </span>
                )}
              </div>

              {renderActionButtons(true)}
            </div>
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
