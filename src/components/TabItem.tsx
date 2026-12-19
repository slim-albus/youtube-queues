import React, { useState } from "react"
import { Moon, Pause, Play, Volume2, VolumeX, X } from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import {
  cleanVideoTitle,
  cn,
  extractVideoId,
  getThumbnailUrl
} from "../lib/utils"

type Tab = chrome.tabs.Tab

const YT_FAVICON_FALLBACK = "https://www.youtube.com/favicon.ico"

interface TabItemProps {
  tab: Tab
  groupColorHex: string
  tabViewMode: TabViewMode
  showAudioIndicator: boolean
  showActiveQueueColorIndicator: boolean
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  dragOverTabId: number | null
  dragPosition: "before" | "after"
  realMemoryMb?: number
  onHoverTab?: () => void
  handleDragStart: (e: React.DragEvent, tab: Tab) => void
  handleDragOver: (e: React.DragEvent, tab: Tab) => void
  handleDragLeave: () => void
  handleDragEnd?: () => void
  handleDrop: (e: React.DragEvent, tab: Tab) => void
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
  groupColorHex,
  tabViewMode,
  showAudioIndicator,
  closeButtonBehavior,
  activeTabId,
  dragOverTabId,
  dragPosition,
  realMemoryMb,
  onHoverTab,
  handleDragStart,
  handleDragOver,
  handleDragLeave,
  handleDragEnd,
  handleDrop,
  handleGoToTab,
  handleKeyboardMove,
  closeTab,
  unloadTab,
  toggleMuteTab,
  togglePlayPauseTab,
  onContextMenu
}: TabItemProps) {
  const [thumbFailed, setThumbFailed] = useState(false)
  const [faviconFailed, setFaviconFailed] = useState(false)

  const isDragTarget = dragOverTabId === tab.id
  const isActive = activeTabId === tab.id
  const isAsleep = Boolean(tab.discarded)
  const isMuted = Boolean(tab.mutedInfo?.muted)
  const isPlaying = Boolean(tab.audible) && !isMuted
  const displayTitle = cleanVideoTitle(tab.title)
  const videoId = extractVideoId(tab.url || tab.pendingUrl)
  const showThumb = tabViewMode === "detailed" && videoId && !thumbFailed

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

  return (
    <div className="relative min-w-0" role="listitem">
      {isDragTarget && dragPosition === "before" && (
        <div
          className="absolute -top-px left-1 right-1 h-0.5 z-10 rounded-full"
          style={{ backgroundColor: groupColorHex }}
        />
      )}

      <div
        role="button"
        tabIndex={0}
        draggable
        aria-label={`${displayTitle}. ${memoryText}`}
        aria-current={isActive ? "true" : undefined}
        onDragStart={(e) => {
          e.stopPropagation()
          handleDragStart(e, tab)
        }}
        onDragOver={(e) => {
          e.stopPropagation()
          handleDragOver(e, tab)
        }}
        onDragLeave={handleDragLeave}
        onDragEnd={handleDragEnd}
        onDrop={(e) => {
          e.stopPropagation()
          handleDrop(e, tab)
        }}
        onClick={() => handleGoToTab(tab)}
        onKeyDown={handleKeyDown}
        onMouseEnter={onHoverTab}
        onContextMenu={(e) => {
          e.preventDefault()
          onContextMenu(e, tab)
        }}
        className={cn(
          "group relative flex items-center justify-between gap-2 rounded-lg transition-colors motion-reduce:transition-none cursor-pointer select-none min-w-0 overflow-hidden px-2 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isActive
            ? "bg-surface-active text-foreground"
            : "hover:bg-surface-hover"
        )}>
        {/* Left Content */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
          {tabViewMode === "detailed" ? (
            <div className="relative w-14 h-8 rounded overflow-hidden shrink-0 bg-card border border-border flex items-center justify-center">
              {showThumb ? (
                <img
                  src={getThumbnailUrl(videoId)}
                  alt=""
                  loading="lazy"
                  onError={() => setThumbFailed(true)}
                  className={cn(
                    "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                    isAsleep
                      ? "grayscale opacity-65 group-hover:opacity-90"
                      : "opacity-100"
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
              {isAsleep && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 bg-background/90 text-muted-foreground rounded px-0.5 py-px">
                  <Moon size={8} strokeWidth={2} />
                </span>
              )}
            </div>
          ) : (
            <img
              src={
                faviconFailed
                  ? YT_FAVICON_FALLBACK
                  : tab.favIconUrl || YT_FAVICON_FALLBACK
              }
              alt=""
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
              {displayTitle}
            </span>

            {tabViewMode === "detailed" && (
              <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-muted-foreground tabular-nums">
                {isAsleep ? (
                  <span className="inline-flex items-center gap-0.5">
                    <Moon size={9} strokeWidth={1.75} aria-hidden="true" />
                    Asleep
                  </span>
                ) : isPlaying ? (
                  <span className="text-foreground font-medium">
                    Playing
                  </span>
                ) : (
                  <span>{realMemoryMb ? `${realMemoryMb} MB` : "Active"}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          {!isAsleep && videoId && (
            <button
              type="button"
              onClick={(e) => togglePlayPauseTab(tab.id!, e)}
              aria-label={tab.audible ? "Pause video" : "Play video"}
              className={cn(
                "p-1 rounded-md hover:bg-background/60 text-foreground transition-all motion-reduce:transition-none focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tab.audible
                  ? "opacity-90"
                  : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto"
              )}
              title={tab.audible ? "Pause" : "Play"}>
              {tab.audible ? (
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

          {/* Unified single sleep / close action button on hover */}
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

      {isDragTarget && dragPosition === "after" && (
        <div
          className="absolute -bottom-px left-1 right-1 h-0.5 z-10 rounded-full"
          style={{ backgroundColor: groupColorHex }}
        />
      )}
    </div>
  )
}
