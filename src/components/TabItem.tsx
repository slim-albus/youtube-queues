import React, { memo, useState } from "react"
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
  isPlayingOverride?: boolean
  searchQuery?: string
  isBeingDragged?: boolean
  dropIndicator?: "before" | "after" | null
  onHoverTab?: (tabId: number) => void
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
  isPlayingOverride,
  searchQuery = "",
  isBeingDragged = false,
  dropIndicator = null,
  onHoverTab,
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
  const displayTitle =
    isPlaceholderTitle && cachedTitle
      ? cleanVideoTitle(cachedTitle)
      : cleanVideoTitle(tab.title)
  const videoId = extractVideoId(targetUrl)
  const pageType = getYoutubePageType(targetUrl)
  const isPlaylist =
    pageType === "playlist" || Boolean(extractPlaylistId(targetUrl))
  const showVideoThumb = pageType === "video" && videoId && !thumbFailed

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

  const renderThumbnail = () => {
    const dimClass = isAsleep
      ? "grayscale opacity-60 group-hover:opacity-90"
      : "opacity-100"

    if (pageType === "video") {
      return (
        <div className="relative w-14 h-8 rounded overflow-hidden shrink-0 bg-card border border-border flex items-center justify-center">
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
              size={13}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-muted-foreground"
            />
          )}
          {isPlaylist && (
            <span
              aria-hidden="true"
              title="Playlist"
              className="pointer-events-none absolute bottom-0.5 right-0.5 rounded-[3px] bg-black/80 p-[2px] text-white flex items-center justify-center">
              <ListVideo size={9.5} strokeWidth={2.2} />
            </span>
          )}
        </div>
      )
    }

    if (pageType === "channel") {
      return (
        <div className="relative w-14 h-8 shrink-0 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-card border border-border flex items-center justify-center">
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
                size={14}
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
        <div className="relative w-14 h-8 rounded overflow-hidden shrink-0 bg-card border border-border flex items-center justify-center">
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
                className="pointer-events-none absolute bottom-0.5 right-0.5 rounded-[3px] bg-black/80 p-[2px] text-white flex items-center justify-center">
                <ListVideo size={9.5} strokeWidth={2.2} />
              </span>
            </>
          ) : (
            <ListVideo
              size={15}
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
        <div className="w-14 h-8 rounded shrink-0 bg-card border border-border flex items-center justify-center">
          <PageIcon
            size={14}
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
          "relative w-14 h-8 rounded overflow-hidden shrink-0 bg-[#ff0000] flex items-center justify-center transition-opacity motion-reduce:transition-none",
          dimClass
        )}>
        <YouTubeIcon size={20} />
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
          "group relative flex items-center justify-between gap-2 rounded-lg transition-colors motion-reduce:transition-none cursor-pointer select-none min-w-0 overflow-hidden px-2 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isBeingDragged
            ? "opacity-0"
            : isActive
              ? "bg-surface-active text-foreground"
              : "hover:bg-surface-hover"
        )}>
        {/* Left Content */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
          {tabViewMode === "detailed" ? (
            renderThumbnail()
          ) : pageType === "channel" && pageImageUrl && !pageImgFailed ? (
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
                "block text-[12.5px] leading-snug transition-colors motion-reduce:transition-none",
                tabViewMode === "detailed" ? "line-clamp-2" : "truncate",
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

        {/* Right Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          {!isAsleep && videoId && (
            <button
              type="button"
              onClick={(e) => togglePlayPauseTab(tab.id!, e)}
              aria-label={isVideoPlaying ? "Pause video" : "Play video"}
              className={cn(
                "p-1 rounded-md hover:bg-background/60 text-foreground transition-all motion-reduce:transition-none focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isVideoPlaying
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
              "p-1 rounded-md opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity motion-reduce:transition-none hover:bg-background/60 focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              shouldUnloadFirst
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
            title={
              shouldUnloadFirst
                ? "Sleep tab (click again to close)"
                : "Close tab"
            }>
            {shouldUnloadFirst ? (
              <Moon size={12.5} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <X size={13} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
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
