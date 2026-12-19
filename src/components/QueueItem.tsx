import React, { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  ArrowUpDown,
  Bookmark,
  BookmarkPlus,
  Moon,
  MoreHorizontal,
  Pencil,
  Play,
  Trash2,
  Volume2,
  VolumeX
} from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Queue, Tab, TabGroup } from "../lib/types"
import { cn, getGroupPalette } from "../lib/utils"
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
  isDark: boolean
  editingGroupId: number | null
  editTitle: string
  activeTabId: number | null
  dragOverTabId: number | null
  dragPosition: "before" | "after"
  isDraggingTab: boolean
  draggedQueueId: number | null
  dragOverQueueId: number | null
  queueDragPosition: "before" | "after"
  isCollapsed: boolean
  stickyHeaders: boolean
  showAudioIndicator: boolean
  showQueueColorTint: boolean
  tabViewMode: TabViewMode
  searchQuery?: string
  closeButtonBehavior: CloseButtonBehavior
  tabMemoryMap: Record<number, number>
  playbackStateMap: Record<number, boolean>
  fetchTabMemory: (tabId: number) => void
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
  deleteQueue: (queue: Queue) => void
  handleQueueDragStart: (e: React.DragEvent, queue: Queue) => void
  handleQueueDragOver: (e: React.DragEvent, queue: Queue) => void
  handleQueueDragLeave: () => void
  handleQueueDragEnd: () => void
  handleQueueDrop: (e: React.DragEvent, queue: Queue) => void
  handleTabDropOnHeader: (queue: Queue) => void
  handleDragStart: (e: React.DragEvent, tab: Tab) => void
  handleDragOver: (e: React.DragEvent, tab: Tab) => void
  handleDragLeave: () => void
  handleDragEnd?: () => void
  handleDrop: (e: React.DragEvent, tab: Tab) => void
  handleGoToTab: (tab: Tab) => void
  handleKeyboardMove: (tab: Tab, direction: "up" | "down") => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export function QueueItem({
  queue,
  isDark,
  editingGroupId,
  editTitle,
  activeTabId,
  dragOverTabId,
  dragPosition,
  isDraggingTab,
  draggedQueueId,
  dragOverQueueId,
  queueDragPosition,
  isCollapsed,
  stickyHeaders,
  showAudioIndicator,
  showQueueColorTint,
  tabViewMode,
  searchQuery = "",
  closeButtonBehavior,
  tabMemoryMap,
  playbackStateMap,
  fetchTabMemory,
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
  deleteQueue,
  handleQueueDragStart,
  handleQueueDragOver,
  handleQueueDragLeave,
  handleQueueDragEnd,
  handleQueueDrop,
  handleTabDropOnHeader,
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
}: QueueItemProps) {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [tabOverHeader, setTabOverHeader] = useState(false)
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const palette = getGroupPalette(queue.group.color, isDark)
  const loadedCount = queue.tabs.filter((t) => !t.discarded).length
  const audioTabs = queue.tabs.filter((t) => t.audible || t.mutedInfo?.muted)
  const allAudioMuted =
    audioTabs.length > 0 && audioTabs.every((t) => t.mutedInfo?.muted)
  const isEditing = editingGroupId === queue.group.id
  const menuOpen = menuPos !== null
  const isQueueBeingDragged = draggedQueueId === queue.group.id
  const isQueueDropTarget =
    dragOverQueueId === queue.group.id && draggedQueueId !== queue.group.id

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        menuBtnRef.current &&
        !menuBtnRef.current.contains(target)
      ) {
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
    const menuWidth = 196
    const menuHeight = loadedCount > 0 ? 355 : 325
    const x = Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8))
    const fitsBelow = clientY + menuHeight <= window.innerHeight - 8
    const y = fitsBelow
      ? clientY
      : Math.max(8, Math.min(clientY - menuHeight, window.innerHeight - menuHeight - 8))
    setMenuPos({ x, y })
  }

  const openOverflowMenu = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (menuOpen) {
      setMenuPos(null)
      return
    }
    const rect = menuBtnRef.current?.getBoundingClientRect()
    if (!rect) return
    openMenuAt(rect.right - 196, rect.bottom + 4)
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
      className={cn(
        "relative min-w-0 scroll-mt-2 transition-opacity motion-reduce:transition-none",
        isQueueBeingDragged && "opacity-45"
      )}>
      {isQueueDropTarget && queueDragPosition === "before" && (
        <div
          className="absolute top-0 left-1 right-1 h-0.5 rounded-full z-30"
          style={{ backgroundColor: palette.line }}
        />
      )}

      {/* Opaque sticky wrapper flush with header (tight gap between pills, zero peeking) */}
      <div
        className={cn(
          stickyHeaders
            ? "sticky top-0 z-20 bg-background pt-1 pb-0.5"
            : "pt-1 pb-0.5"
        )}>
        <div
          role="button"
          tabIndex={0}
          draggable={!isEditing}
          aria-expanded={!isCollapsed}
          style={pillStyle}
          onDragStart={(e) => handleQueueDragStart(e, queue)}
          onDragOver={(e) => {
            if (isDraggingTab) {
              e.preventDefault()
              setTabOverHeader(true)
            } else {
              handleQueueDragOver(e, queue)
            }
          }}
          onDragLeave={() => {
            setTabOverHeader(false)
            handleQueueDragLeave()
          }}
          onDragEnd={() => {
            setTabOverHeader(false)
            handleQueueDragEnd()
          }}
          onDrop={(e) => {
            setTabOverHeader(false)
            if (isDraggingTab) {
              e.preventDefault()
              handleTabDropOnHeader(queue)
            } else {
              handleQueueDrop(e, queue)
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
            "px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-all motion-reduce:transition-none group/header select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0",
            showQueueColorTint
              ? "hover:brightness-95 active:brightness-90"
              : "bg-surface-active text-foreground hover:bg-surface-hover",
            tabOverHeader && "ring-2 ring-ring"
          )}>
          {/* Left: Title (no color dot in uncolored pill mode) */}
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

          {/* Right: Audio badge + Count + Hover Actions */}
          <div className="flex items-center shrink-0 gap-1">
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
                  ? `${queue.tabs.length} total (${loadedCount} active)`
                  : `${queue.tabs.length} total (all asleep)`
              }>
              {queue.tabs.length}
            </span>

            <div
              className={cn(
                "flex items-center overflow-hidden transition-all duration-150 motion-reduce:transition-none",
                menuOpen
                  ? "w-12 opacity-100"
                  : "w-0 opacity-0 pointer-events-none group-hover/header:w-12 group-hover/header:opacity-100 group-hover/header:pointer-events-auto group-focus-within/header:w-12 group-focus-within/header:opacity-100 group-focus-within/header:pointer-events-auto"
              )}>
              <button
                ref={menuBtnRef}
                type="button"
                onClick={openOverflowMenu}
                aria-label={`More actions for ${queue.group.title || "Unnamed"}`}
                aria-expanded={menuOpen}
                className={cn(
                  "p-1 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  showQueueColorTint
                    ? "hover:bg-black/15"
                    : "hover:bg-background/50"
                )}
                title="Queue actions">
                <MoreHorizontal size={14} strokeWidth={2} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  deleteQueue(queue)
                }}
                aria-label={`Delete queue ${queue.group.title || "Unnamed"}`}
                className={cn(
                  "p-1 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  showQueueColorTint
                    ? "hover:bg-black/15"
                    : "hover:bg-background/50 hover:text-destructive"
                )}
                title="Delete queue">
                <Trash2 size={13} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded tab list with smooth collapse transition & continuous vertical connector line */}
      <div className="ytq-collapse" data-collapsed={isCollapsed ? "true" : "false"}>
        <div>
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
              {queue.tabs.map((tab) => (
                <TabItem
                  key={tab.id}
                  tab={tab}
                  groupColorHex={palette.line}
                  tabViewMode={tabViewMode}
                  showAudioIndicator={showAudioIndicator}
                  closeButtonBehavior={closeButtonBehavior}
                  realMemoryMb={tabMemoryMap[tab.id!]}
                  isPlayingOverride={playbackStateMap[tab.id!]}
                  searchQuery={searchQuery}
                  onHoverTab={() => fetchTabMemory(tab.id!)}
                  activeTabId={activeTabId}
                  dragOverTabId={dragOverTabId}
                  dragPosition={dragPosition}
                  handleDragStart={handleDragStart}
                  handleDragOver={handleDragOver}
                  handleDragLeave={handleDragLeave}
                  handleDragEnd={handleDragEnd}
                  handleDrop={handleDrop}
                  handleGoToTab={handleGoToTab}
                  handleKeyboardMove={handleKeyboardMove}
                  closeTab={closeTab}
                  unloadTab={unloadTab}
                  toggleMuteTab={toggleMuteTab}
                  togglePlayPauseTab={togglePlayPauseTab}
                  onContextMenu={onContextMenu}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {isQueueDropTarget && queueDragPosition === "after" && (
        <div
          className="absolute -bottom-0.5 left-1 right-1 h-0.5 rounded-full z-30"
          style={{ backgroundColor: palette.line }}
        />
      )}

      {/* Portal queue actions menu (right-click OR ... button) */}
      {menuOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
            onClick={(e) => e.stopPropagation()}
            className="ytq-pop fixed z-[100] w-[196px] bg-popover text-popover-foreground border border-border rounded-xl shadow-2xl p-1.5 text-xs select-none">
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

            {/* Inline color swatch picker */}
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
}
