import React, { memo, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  AppWindow,
  ArrowUpDown,
  Bookmark,
  BookmarkPlus,
  ExternalLink,
  Moon,
  Pencil,
  Play,
  Trash2,
  Volume2,
  VolumeX
} from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Queue, Tab, TabGroup, WindowSummary } from "../lib/types"
import { cn, extractVideoId, getGroupPalette } from "../lib/utils"
import { VideoMetadata } from "../lib/video-metadata"
import { WatchProgressEntry } from "../lib/watch-progress"
import { HighlightText } from "./HighlightText"
import { TabItem } from "./TabItem"

export type QueueSortMode = "title" | "active_first" | "asleep_first" | "reverse"

const GROUP_COLORS: chrome.tabGroups.ColorEnum[] = [
  "grey",
  "blue",
  "red",
  "yellow",
  "green",
  "pink",
  "purple",
  "cyan",
  "orange"
]

interface QueueItemProps {
  queue: Queue
  windows: WindowSummary[]
  isDark: boolean
  editingGroupId: number | null
  editTitle: string
  activeTabId: number | null
  draggedTabId: number | null
  dragOverTabId: number | null
  dragTabPosition: "before" | "after"
  isDraggingTab: boolean
  isDraggingQueue: boolean
  isQueueBeingDragged: boolean
  queueDropIndicator: "before" | "after" | null
  isCollapsed: boolean
  stickyHeaders: boolean
  showAudioIndicator: boolean
  showWatchProgress: boolean
  showQueueColorTint: boolean
  tabViewMode: TabViewMode
  searchQuery?: string
  closeButtonBehavior: CloseButtonBehavior
  tabMemoryMap: Record<number, number>
  pageImageMap: Record<number, string>
  videoTitleMap: Record<string, string>
  videoMetaMap: Record<string, VideoMetadata>
  watchProgressMap: Record<string, WatchProgressEntry>
  playbackStateMap: Record<number, boolean>
  fetchTabMemory: (tabId: number) => void
  fetchVideoMeta: (tab: Tab) => void
  setEditTitle: (val: string) => void
  startRename: (group: TabGroup, e: React.MouseEvent) => void
  saveRename: (groupId: number) => void
  cancelRename: () => void
  toggleCollapse: (queue: Queue) => void
  focusQueue: (queue: Queue) => void
  sleepQueue: (queue: Queue) => void
  toggleQueueMute: (queue: Queue) => void
  sortQueue: (queue: Queue, mode: QueueSortMode) => void
  changeQueueColor: (queue: Queue, color: chrome.tabGroups.ColorEnum) => void
  bookmarkWholeQueue: (queue: Queue) => void
  archiveQueue: (queue: Queue) => void
  moveQueueToWindow: (queue: Queue, windowId: number) => void
  moveQueueToNewWindow: (queue: Queue) => void
  deleteQueue: (queue: Queue) => void
  onQueueDragStart: (e: React.DragEvent, queue: Queue) => void
  onQueueDragOver: (e: React.DragEvent, queue: Queue) => void
  onQueueDragEnd: () => void
  onQueueDrop: (e: React.DragEvent, queue: Queue) => void
  onTabDropOnHeader: (queue: Queue) => void
  onTabDragStart: (e: React.DragEvent, tab: Tab) => void
  onTabDragOver: (e: React.DragEvent, tab: Tab) => void
  onTabDragEnd: () => void
  onTabDrop: (e: React.DragEvent, tab: Tab) => void
  handleGoToTab: (tab: Tab) => void
  handleKeyboardMove: (tab: Tab, direction: "up" | "down") => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export const QueueItem = memo(function QueueItem({
  queue,
  windows,
  isDark,
  editingGroupId,
  editTitle,
  activeTabId,
  draggedTabId,
  dragOverTabId,
  dragTabPosition,
  isDraggingTab,
  isDraggingQueue,
  isQueueBeingDragged,
  queueDropIndicator,
  isCollapsed,
  stickyHeaders,
  showAudioIndicator,
  showWatchProgress,
  showQueueColorTint,
  tabViewMode,
  searchQuery = "",
  closeButtonBehavior,
  tabMemoryMap,
  pageImageMap,
  videoTitleMap,
  videoMetaMap,
  watchProgressMap,
  playbackStateMap,
  fetchTabMemory,
  fetchVideoMeta,
  setEditTitle,
  startRename,
  saveRename,
  cancelRename,
  toggleCollapse,
  focusQueue,
  sleepQueue,
  toggleQueueMute,
  sortQueue,
  changeQueueColor,
  bookmarkWholeQueue,
  archiveQueue,
  moveQueueToWindow,
  moveQueueToNewWindow,
  deleteQueue,
  onQueueDragStart,
  onQueueDragOver,
  onQueueDragEnd,
  onQueueDrop,
  onTabDropOnHeader,
  onTabDragStart,
  onTabDragOver,
  onTabDragEnd,
  onTabDrop,
  handleGoToTab,
  handleKeyboardMove,
  closeTab,
  unloadTab,
  toggleMuteTab,
  togglePlayPauseTab,
  onContextMenu
}: QueueItemProps) {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [tabOverHeader, setTabOverHeader] = useState(false)
  const [renderContent, setRenderContent] = useState(!isCollapsed)
  const menuRef = useRef<HTMLDivElement>(null)

  // Unmount collapsed queue tabs after the 200ms collapse transition completes
  // so collapsed queues keep 0 TabItem DOM nodes and 0 decoded thumbnail images.
  useEffect(() => {
    if (!isCollapsed) {
      setRenderContent(true)
      return
    }
    const timer = setTimeout(() => setRenderContent(false), 210)
    return () => clearTimeout(timer)
  }, [isCollapsed])

  const palette = getGroupPalette(queue.group.color, isDark)
  const queueWindow = useMemo(
    () => windows.find((w) => w.id === queue.group.windowId),
    [windows, queue.group.windowId]
  )
  const otherWindows = useMemo(
    () => windows.filter((w) => w.id !== queue.group.windowId),
    [windows, queue.group.windowId]
  )
  const showWindowBadge = windows.length > 1 && queueWindow !== undefined
  const { loadedCount, audioTabs, allAudioMuted } = useMemo(() => {
    let loaded = 0
    const audio: Tab[] = []
    let mutedCount = 0
    for (const t of queue.tabs) {
      if (!t.discarded) loaded++
      if (t.audible || t.mutedInfo?.muted) {
        audio.push(t)
        if (t.mutedInfo?.muted) mutedCount++
      }
    }
    return {
      loadedCount: loaded,
      audioTabs: audio,
      allAudioMuted: audio.length > 0 && mutedCount === audio.length
    }
  }, [queue.tabs])
  const isEditing = editingGroupId === queue.group.id
  const menuOpen = menuPos !== null

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuPos(null)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuPos(null)
    }
    const handleResize = () => setMenuPos(null)

    document.addEventListener("mousedown", handleOutside)
    document.addEventListener("keydown", handleEsc)
    window.addEventListener("resize", handleResize)
    return () => {
      document.removeEventListener("mousedown", handleOutside)
      document.removeEventListener("keydown", handleEsc)
      window.removeEventListener("resize", handleResize)
    }
  }, [menuOpen])

  const openMenuAt = (clientX: number, clientY: number) => {
    const menuWidth = 204
    const extraWinRows = otherWindows.length + 1
    const menuHeight = (loadedCount > 0 ? 395 : 365) + extraWinRows * 28
    const x = Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8))
    const fitsBelow = clientY + menuHeight <= window.innerHeight - 8
    const y = fitsBelow
      ? clientY
      : Math.max(
          8,
          Math.min(clientY - menuHeight, window.innerHeight - menuHeight - 8)
        )
    setMenuPos({ x, y })
  }

  const handleHeaderContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openMenuAt(e.clientX, e.clientY)
  }

  const pillStyle = showQueueColorTint
    ? {
        backgroundColor: palette.pillBg,
        color: palette.pillText
      }
    : undefined

  return (
    <section
      data-queue-id={queue.group.id}
      aria-label={`${queue.group.title || "Unnamed"} queue`}
      onDragOver={(e) => {
        if (isDraggingQueue) {
          e.stopPropagation()
          if (!isQueueBeingDragged) onQueueDragOver(e, queue)
        }
      }}
      onDrop={(e) => {
        if (isDraggingQueue) {
          e.stopPropagation()
          if (!isQueueBeingDragged) onQueueDrop(e, queue)
        }
      }}
      className={cn(
        "ytq-queue relative min-w-0 scroll-mt-2",
        isQueueBeingDragged && "opacity-0"
      )}>
      {queueDropIndicator === "before" && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: palette.line }}
          className="pointer-events-none absolute top-0 left-1 right-1 h-0.5 rounded-full z-30"
        />
      )}

      {/* Opaque sticky pill wrapper — zero layout jump, right-click for actions */}
      <div
        className={cn(
          stickyHeaders && !isDraggingQueue
            ? "sticky top-0 z-20 bg-background pt-1 pb-0.5"
            : "pt-1 pb-0.5"
        )}>
        <div
          role="button"
          tabIndex={0}
          draggable={!isEditing}
          aria-expanded={!isCollapsed}
          style={pillStyle}
          onDragStart={(e) => onQueueDragStart(e, queue)}
          onDragOver={(e) => {
            if (isDraggingTab) {
              e.preventDefault()
              e.stopPropagation()
              if (!tabOverHeader) setTabOverHeader(true)
            }
          }}
          onDragLeave={() => {
            if (tabOverHeader) setTabOverHeader(false)
          }}
          onDragEnd={() => {
            setTabOverHeader(false)
            onQueueDragEnd()
          }}
          onDrop={(e) => {
            setTabOverHeader(false)
            if (isDraggingTab) {
              e.preventDefault()
              e.stopPropagation()
              onTabDropOnHeader(queue)
            }
          }}
          onClick={() => {
            if (!isEditing) toggleCollapse(queue)
          }}
          onContextMenu={handleHeaderContextMenu}
          onKeyDown={(e) => {
            if (isEditing) return
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              toggleCollapse(queue)
            }
          }}
          className={cn(
            "px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-all motion-reduce:transition-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0",
            showQueueColorTint
              ? "hover:brightness-95 active:brightness-90"
              : "bg-surface-active text-foreground hover:bg-surface-hover",
            tabOverHeader && "ring-2 ring-ring"
          )}>
          {/* Left: Title */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {isEditing ? (
              <input
                autoFocus
                aria-label="Queue name"
                className="bg-input border border-border text-foreground px-2 py-0.5 rounded text-[12.5px] font-medium w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => saveRename(queue.group.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    saveRename(queue.group.id)
                  } else if (e.key === "Escape") {
                    cancelRename()
                  }
                }}
              />
            ) : (
              <h2 className="font-semibold truncate text-[12.5px] leading-tight tracking-[0.005em]">
                <HighlightText
                  text={queue.group.title || "Unnamed"}
                  query={searchQuery}
                  markClassName={
                    showQueueColorTint
                      ? "bg-black/20 rounded-[3px] px-0.5"
                      : "bg-brand/30 text-foreground rounded-[3px] px-0.5"
                  }
                />
              </h2>
            )}
          </div>

          {/* Right: Window badge + Audio badge + Tab count */}
          <div className="flex items-center shrink-0 gap-1.5">
            {showWindowBadge && (
              <span
                className="text-[9.5px] font-bold tabular-nums px-1 py-[1px] rounded bg-black/15 opacity-80 leading-none"
                title={`Window ${queueWindow.index}`}>
                W{queueWindow.index}
              </span>
            )}

            {showAudioIndicator && audioTabs.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleQueueMute(queue)
                }}
                aria-label={allAudioMuted ? "Unmute queue" : "Mute queue"}
                className="p-0.5 rounded hover:bg-black/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={allAudioMuted ? "Unmute queue" : "Mute queue"}>
                {allAudioMuted ? (
                  <VolumeX size={13} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Volume2 size={13} strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            )}

            <span
              className="text-[11px] font-semibold tabular-nums opacity-75 min-w-[1.1rem] text-right"
              title={
                loadedCount > 0
                  ? `${queue.tabs.length} total (${loadedCount} active) • Right-click for queue menu`
                  : `${queue.tabs.length} total (all asleep) • Right-click for queue menu`
              }>
              {queue.tabs.length}
            </span>
          </div>
        </div>
      </div>

      {/* Expanded tab list with smooth collapse transition & deferred unmount */}
      <div
        className="ytq-collapse"
        data-collapsed={isCollapsed ? "true" : "false"}>
        <div>
          {renderContent && (
            <div className="relative pl-3 pt-0.5 pb-1 min-w-0">
              <span
                aria-hidden="true"
                style={{ backgroundColor: palette.line }}
                className="absolute left-1 top-0.5 bottom-1.5 w-[2.5px] rounded-full opacity-90"
              />

              <div
                role="list"
                className={cn(
                  "space-y-0.5 min-w-0",
                  tabViewMode === "detailed" && "space-y-1"
                )}>
                {queue.tabs.map((tab) => {
                  const videoId = extractVideoId(tab.url || tab.pendingUrl)
                  return (
                    <TabItem
                      key={tab.id}
                      tab={tab}
                      groupColorHex={palette.line}
                      tabViewMode={tabViewMode}
                      showAudioIndicator={showAudioIndicator}
                      showWatchProgress={showWatchProgress}
                      closeButtonBehavior={closeButtonBehavior}
                      realMemoryMb={tabMemoryMap[tab.id!]}
                      pageImageUrl={pageImageMap[tab.id!]}
                      cachedTitle={videoId ? videoTitleMap[videoId] : undefined}
                      videoMeta={videoId ? videoMetaMap[videoId] : undefined}
                      watchProgress={
                        videoId ? watchProgressMap[videoId] : undefined
                      }
                      windowLabel={
                        showWindowBadge ? `W${queueWindow.index}` : undefined
                      }
                      isPlayingOverride={playbackStateMap[tab.id!]}
                      searchQuery={searchQuery}
                      isBeingDragged={draggedTabId === tab.id}
                      dropIndicator={
                        dragOverTabId === tab.id && draggedTabId !== tab.id
                          ? dragTabPosition
                          : null
                      }
                      onHoverTab={fetchTabMemory}
                      onRequestVideoMeta={fetchVideoMeta}
                      activeTabId={activeTabId}
                      onDragStart={onTabDragStart}
                      onDragOver={onTabDragOver}
                      onDragEnd={onTabDragEnd}
                      onDrop={onTabDrop}
                      handleGoToTab={handleGoToTab}
                      handleKeyboardMove={handleKeyboardMove}
                      closeTab={closeTab}
                      unloadTab={unloadTab}
                      toggleMuteTab={toggleMuteTab}
                      togglePlayPauseTab={togglePlayPauseTab}
                      onContextMenu={onContextMenu}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {queueDropIndicator === "after" && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: palette.line }}
          className="pointer-events-none absolute bottom-0 left-1 right-1 h-0.5 rounded-full z-30"
        />
      )}

      {/* Portal queue actions menu (right-click on pill) */}
      {menuOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
            onClick={(e) => e.stopPropagation()}
            className="ytq-pop fixed z-[100] w-[204px] max-h-[calc(100vh-16px)] overflow-y-auto bg-popover text-popover-foreground border border-border rounded-xl shadow-2xl p-1.5 text-xs select-none">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuPos(null)
                focusQueue(queue)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:bg-surface-active">
              <Play
                size={13}
                strokeWidth={1.75}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <span>Open first video</span>
            </button>

            {loadedCount > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null)
                  sleepQueue(queue)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:bg-surface-active">
                <Moon
                  size={13}
                  strokeWidth={1.75}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
                <span>Sleep entire queue</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuPos(null)
                bookmarkWholeQueue(queue)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:bg-surface-active">
              <BookmarkPlus
                size={13}
                strokeWidth={1.75}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <span>Bookmark whole queue</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuPos(null)
                archiveQueue(queue)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:bg-surface-active">
              <Bookmark
                size={13}
                strokeWidth={1.75}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <span>Save to archive</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                setMenuPos(null)
                startRename(queue.group, e)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:bg-surface-active">
              <Pencil
                size={13}
                strokeWidth={1.75}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <span>Rename queue</span>
            </button>

            <div className="my-1.5 mx-1 border-t border-border/80" />
            <div className="px-2 pb-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                Color
              </div>
              <div className="flex items-center justify-between gap-1 flex-wrap">
                {GROUP_COLORS.map((colorName) => {
                  const swatch = getGroupPalette(colorName, isDark).pillBg
                  const isCurrent = queue.group.color === colorName
                  return (
                    <button
                      key={colorName}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      aria-label={`Set queue color to ${colorName}`}
                      title={colorName}
                      style={{ backgroundColor: swatch }}
                      onClick={() => {
                        setMenuPos(null)
                        changeQueueColor(queue, colorName)
                      }}
                      className={cn(
                        "w-4 h-4 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isCurrent &&
                          "ring-2 ring-foreground ring-offset-1 ring-offset-popover scale-105"
                      )}
                    />
                  )
                })}
              </div>
            </div>

            <div className="my-1 mx-1 border-t border-border/80" />
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ArrowUpDown size={10} strokeWidth={1.75} aria-hidden="true" />
              <span>Sort</span>
            </div>

            {(
              [
                { mode: "title", label: "Title (A–Z)" },
                { mode: "active_first", label: "Active first" },
                { mode: "asleep_first", label: "Asleep first" },
                { mode: "reverse", label: "Reverse order" }
              ] as const
            ).map((item) => (
              <button
                key={item.mode}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null)
                  sortQueue(queue, item.mode)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active transition-colors text-popover-foreground focus-visible:outline-none focus-visible:bg-surface-active">
                {item.label}
              </button>
            ))}

            <div className="my-1 mx-1 border-t border-border/80" />
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <AppWindow size={10} strokeWidth={1.75} aria-hidden="true" />
              <span>Move to window</span>
            </div>

            {otherWindows.map((win) => (
              <button
                key={win.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null)
                  moveQueueToWindow(queue, win.id)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center justify-between gap-2 transition-colors text-popover-foreground focus-visible:outline-none focus-visible:bg-surface-active">
                <span className="truncate">
                  Window {win.index}
                  {win.isCurrent ? " (current)" : ""}
                </span>
                <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">
                  {win.queueCount}
                </span>
              </button>
            ))}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuPos(null)
                moveQueueToNewWindow(queue)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2 transition-colors text-popover-foreground focus-visible:outline-none focus-visible:bg-surface-active">
              <ExternalLink
                size={12}
                strokeWidth={1.75}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <span>New window</span>
            </button>

            <div className="my-1 mx-1 border-t border-border/80" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuPos(null)
                deleteQueue(queue)
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-destructive/15 flex items-center gap-2 text-destructive transition-colors focus-visible:outline-none focus-visible:bg-destructive/15">
              <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Delete queue</span>
            </button>
          </div>,
          document.body
        )}
    </section>
  )
})
