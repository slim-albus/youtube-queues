import React, { useState } from "react"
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
  tabViewMode: TabViewMode
  showAudioIndicator: boolean
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  realMemoryMb?: number
  pageImageUrl?: string
  isPlayingOverride?: boolean
  searchQuery?: string
  isOverlay?: boolean
  onHoverTab?: () => void
  onPointerDownDrag?: (e: React.PointerEvent, tab: Tab) => void
  shouldSuppressClick?: () => boolean
  handleGoToTab: (tab: Tab) => void
  handleKeyboardMove?: (tab: Tab, direction: "up" | "down") => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export function TabItem({
  tab,
  tabViewMode,
  showAudioIndicator,
  closeButtonBehavior,
  activeTabId,
  realMemoryMb,
  pageImageUrl,
  isPlayingOverride,
  searchQuery = "",
  isOverlay = false,
  onHoverTab,
  onPointerDownDrag,
  shouldSuppressClick,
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
  const displayTitle = cleanVideoTitle(tab.title)
  const videoId = extractVideoId(targetUrl)
  const pageType = getYoutubePageType(targetUrl)
  const showVideoThumb = pageType === "video" && videoId && !thumbFailed

  const memoryText = isAsleep
    ? "Asleep (0 MB RAM)"
    : realMemoryMb
      ? `${realMemoryMb} MB RAM (Active)`
      : "~240 MB RAM (Active)"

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
              draggable={false}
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
                draggable={false}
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
            <img
              src={pageImageUrl}
              alt=""
              loading="lazy"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setPageImgFailed(true)}
              className={cn(
                "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                dimClass
              )}
            />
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

    if (pageType === "search") {
      return (
        <div className="w-14 h-8 rounded shrink-0 bg-card border border-border flex items-center justify-center">
          <Search
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </div>
      )
    }

    if (pageType === "subscriptions") {
      return (
        <div className="w-14 h-8 rounded shrink-0 bg-card border border-border flex items-center justify-center">
          <Clapperboard
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </div>
      )
    }

    if (pageType === "history") {
      return (
        <div className="w-14 h-8 rounded shrink-0 bg-card border border-border flex items-center justify-center">
          <History
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </div>
      )
    }

    if (pageType === "library") {
      return (
        <div className="w-14 h-8 rounded shrink-0 bg-card border border-border flex items-center justify-center">
          <Library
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
      role={isOverlay ? undefined : "listitem"}
      data-drag-tab-id={isOverlay ? undefined : tab.id}
      data-drag-tab-group-id={isOverlay ? undefined : tab.groupId}
      className="relative min-w-0">
      <div
        role={isOverlay ? undefined : "button"}
        tabIndex={isOverlay ? undefined : 0}
        aria-label={`${displayTitle}. ${memoryText}`}
        aria-current={isActive ? "true" : undefined}
        onPointerDown={
          isOverlay || !onPointerDownDrag
            ? undefined
            : (e) => onPointerDownDrag(e, tab)
        }
        onClick={
          isOverlay
            ? undefined
            : () => {
                if (shouldSuppressClick?.()) return
                handleGoToTab(tab)
              }
        }
        onKeyDown={isOverlay ? undefined : handleKeyDown}
        onMouseEnter={isOverlay ? undefined : onHoverTab}
        onContextMenu={
          isOverlay
            ? undefined
            : (e) => {
                e.preventDefault()
                onContextMenu(e, tab)
              }
        }
        className={cn(
          "group relative flex items-center justify-between gap-2 rounded-lg transition-colors motion-reduce:transition-none cursor-pointer select-none min-w-0 overflow-hidden px-2 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring touch-none",
          isOverlay
            ? "bg-popover border border-border shadow-2xl scale-[1.02] cursor-grabbing"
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
              draggable={false}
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
              draggable={false}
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
              title={`${displayTitle} • ${memoryText}`}>
              <HighlightText text={displayTitle} query={searchQuery} />
            </span>
          </div>
        </div>

        {/* Right Controls */}
        {!isOverlay && (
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
        )}
      </div>
    </div>
  )
}
