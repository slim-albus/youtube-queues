import React, { useState } from "react"
import { Moon, Play, Volume2, VolumeX, X } from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import {
  cleanVideoTitle,
  cn,
  extractVideoId,
  getThumbnailUrl,
  hexToRgba
} from "../lib/utils"

type Tab = chrome.tabs.Tab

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
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export function TabItem({
  tab,
  groupColorHex,
  tabViewMode,
  showAudioIndicator,
  showActiveQueueColorIndicator,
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
  onContextMenu
}: TabItemProps) {
  const [thumbFailed, setThumbFailed] = useState(false)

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

  const activeAccentStyle =
    isActive && showActiveQueueColorIndicator
      ? {
          borderColor: hexToRgba(groupColorHex, 0.55),
          backgroundColor: hexToRgba(groupColorHex, 0.12)
        }
      : undefined

  return (
    <div className="relative" role="listitem">
      {isDragTarget && dragPosition === "before" && (
        <div
          className="absolute -top-px left-2 right-2 h-0.5 z-10 rounded-full"
          style={{ backgroundColor: groupColorHex }}
        />
      )}

      <div
        role="button"
        tabIndex={0}
        draggable
        aria-label={`${displayTitle}. ${memoryText}`}
        aria-current={isActive ? "true" : undefined}
        onDragStart={(e) => handleDragStart(e, tab)}
        onDragOver={(e) => handleDragOver(e, tab)}
        onDragLeave={handleDragLeave}
        onDragEnd={handleDragEnd}
        onDrop={(e) => handleDrop(e, tab)}
        onClick={() => handleGoToTab(tab)}
        onKeyDown={handleKeyDown}
        onMouseEnter={onHoverTab}
        onContextMenu={(e) => {
          e.preventDefault()
          onContextMenu(e, tab)
        }}
        style={activeAccentStyle}
        className={cn(
          "group relative flex items-center justify-between gap-2 rounded-md transition-colors motion-reduce:transition-none cursor-pointer select-none border border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tabViewMode === "detailed" ? "px-2 py-1.5" : "px-2 py-1.5",
          isActive
            ? showActiveQueueColorIndicator
              ? "shadow-sm"
              : "bg-surface-hover border-border"
            : "hover:bg-surface-hover/75"
        )}>
        {/* Left Content */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {tabViewMode === "detailed" ? (
            <div className="relative w-14 h-8 rounded overflow-hidden shrink-0 bg-background/80 border border-border/50 flex items-center justify-center">
              {showThumb ? (
                <img
                  src={getThumbnailUrl(videoId)}
                  alt=""
                  loading="lazy"
                  onError={() => setThumbFailed(true)}
                  className={cn(
                    "w-full h-full object-cover transition-opacity motion-reduce:transition-none",
                    isAsleep ? "grayscale opacity-60 group-hover:opacity-85" : "opacity-100"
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
                  className="absolute bottom-0.5 right-0.5 bg-popover/90 text-muted-foreground rounded px-0.5 py-px">
                  <Moon size={8} strokeWidth={2} />
                </span>
              )}
            </div>
          ) : (
            <div className="relative shrink-0 flex items-center justify-center w-4 h-4">
              {!isAsleep && showActiveQueueColorIndicator ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "w-2 h-2 rounded-full transition-transform motion-reduce:transition-none",
                    isActive ? "scale-110" : "opacity-85"
                  )}
                  style={{ backgroundColor: groupColorHex }}
                />
              ) : (
                <img
                  src={tab.favIconUrl || "https://www.youtube.com/favicon.ico"}
                  alt=""
                  className={cn(
                    "w-3.5 h-3.5 rounded-sm transition-opacity motion-reduce:transition-none",
                    isAsleep
                      ? "grayscale opacity-50 group-hover:opacity-80"
                      : "opacity-100"
                  )}
                />
              )}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <span
              className={cn(
                "block text-[12.5px] leading-snug transition-colors motion-reduce:transition-none",
                tabViewMode === "detailed" ? "line-clamp-2" : "truncate",
                isAsleep
                  ? "text-muted-foreground/80 group-hover:text-foreground"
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
                  <span className="text-emerald-500 dark:text-emerald-400 font-medium">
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
        <div className="flex items-center gap-1 shrink-0">
          {showAudioIndicator && (tab.audible || isMuted) && (
            <button
              type="button"
              onClick={(e) => toggleMuteTab(tab.id!, e)}
              aria-label={isMuted ? "Unmute tab" : "Mute tab"}
              aria-pressed={isMuted}
              className="p-1 rounded hover:bg-background/70 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={isMuted ? "Muted — Click to unmute" : "Playing — Click to mute"}>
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
                  className="text-emerald-500 dark:text-emerald-400"
                />
              )}
            </button>
          )}

          {/* Subtle sleeping indicator on compact mode when not hovered */}
          {tabViewMode === "compact" && isAsleep && (
            <Moon
              size={11}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-muted-foreground/60 group-hover:hidden group-focus-within:hidden"
            />
          )}

          {/* Unified single unload / close action button */}
          <button
            type="button"
            onClick={handleSingleButtonClick}
            aria-label={shouldUnloadFirst ? "Unload tab" : "Close tab"}
            className={cn(
              "p-1 rounded opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity motion-reduce:transition-none hover:bg-background/80 focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              shouldUnloadFirst
                ? "text-foreground"
                : "text-muted-foreground hover:text-destructive"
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
          className="absolute -bottom-px left-2 right-2 h-0.5 z-10 rounded-full"
          style={{ backgroundColor: groupColorHex }}
        />
      )}
    </div>
  )
}
