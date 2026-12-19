import React, { useEffect, useRef, useState } from "react"
import {
  ArrowUpDown,
  Bookmark,
  Moon,
  MoreHorizontal,
  Pencil,
  Play,
  Trash2,
  Volume2,
  VolumeX
} from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { cn, getGroupHexColor, hexToRgba } from "../lib/utils"
import { TabItem } from "./TabItem"

type TabGroup = chrome.tabGroups.TabGroup
type Tab = chrome.tabs.Tab

export type QueueSortMode = "title" | "active_first" | "asleep_first" | "reverse"

interface Queue {
  group: TabGroup
  tabs: Tab[]
}

interface QueueItemProps {
  queue: Queue
  editingGroupId: number | null
  editTitle: string
  activeTabId: number | null
  dragOverTabId: number | null
  dragPosition: "before" | "after"
  isCollapsed: boolean
  stickyHeaders: boolean
  showAudioIndicator: boolean
  showQueueColorTint: boolean
  showActiveQueueColorIndicator: boolean
  tabViewMode: TabViewMode
  closeButtonBehavior: CloseButtonBehavior
  tabMemoryMap: Record<number, number>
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
  archiveQueue: (queue: Queue) => void
  deleteQueue: (queue: Queue) => void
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
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export function QueueItem({
  queue,
  editingGroupId,
  editTitle,
  activeTabId,
  dragOverTabId,
  dragPosition,
  isCollapsed,
  stickyHeaders,
  showAudioIndicator,
  showQueueColorTint,
  showActiveQueueColorIndicator,
  tabViewMode,
  closeButtonBehavior,
  tabMemoryMap,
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
  archiveQueue,
  deleteQueue,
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
}: QueueItemProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const groupColor = getGroupHexColor(queue.group.color)
  const loadedCount = queue.tabs.filter((t) => !t.discarded).length
  const audioTabs = queue.tabs.filter((t) => t.audible || t.mutedInfo?.muted)
  const allAudioMuted =
    audioTabs.length > 0 && audioTabs.every((t) => t.mutedInfo?.muted)
  const isEditing = editingGroupId === queue.group.id

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false)
    }
    document.addEventListener("mousedown", handleOutside)
    document.addEventListener("keydown", handleEsc)
    return () => {
      document.removeEventListener("mousedown", handleOutside)
      document.removeEventListener("keydown", handleEsc)
    }
  }, [menuOpen])

  const cardStyle = showQueueColorTint
    ? { borderColor: hexToRgba(groupColor, 0.28) }
    : undefined

  const headerStyle = showQueueColorTint
    ? {
        backgroundColor: hexToRgba(groupColor, 0.1),
        borderBottomColor: isCollapsed
          ? "transparent"
          : hexToRgba(groupColor, 0.22)
      }
    : undefined

  return (
    <section
      aria-label={`${queue.group.title || "Unnamed"} queue`}
      style={cardStyle}
      className="bg-card border border-border rounded-lg transition-colors motion-reduce:transition-none">
      {/* Queue Header — Chevron intentionally removed per UX preference; color bar indicates state */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!isCollapsed}
        style={headerStyle}
        onClick={() => {
          if (!isEditing) toggleCollapse(queue)
        }}
        onKeyDown={(e) => {
          if (isEditing) return
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            toggleCollapse(queue)
          }
        }}
        className={cn(
          "px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors motion-reduce:transition-none group/header focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          showQueueColorTint ? "hover:brightness-110" : "bg-card-header hover:bg-surface-hover",
          isCollapsed ? "rounded-lg" : "rounded-t-lg border-b border-border/70",
          stickyHeaders ? "sticky top-0 backdrop-blur-sm" : "relative",
          menuOpen ? "z-30" : stickyHeaders && "z-10"
        )}>
        {/* Left: Color State Bar + Title */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <span
            aria-hidden="true"
            style={{ backgroundColor: groupColor }}
            className={cn(
              "w-1 rounded-full shrink-0 transition-all motion-reduce:transition-none",
              isCollapsed ? "h-2.5 opacity-60" : "h-4 opacity-100"
            )}
          />

          {isEditing ? (
            <input
              autoFocus
              aria-label="Queue name"
              className="bg-input border border-border text-foreground px-2 py-0.5 rounded text-[13px] font-medium w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <h2 className="font-semibold text-foreground truncate text-[13px] leading-none">
              {queue.group.title || "Unnamed"}
            </h2>
          )}
        </div>

        {/* Right: Audio badge (when active) + Hover Actions + Tab Count */}
        <div className="flex items-center shrink-0 gap-1">
          {showAudioIndicator && audioTabs.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                toggleQueueMute(queue)
              }}
              aria-label={allAudioMuted ? "Unmute queue" : "Mute queue"}
              className="p-1 rounded hover:bg-background/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={allAudioMuted ? "Unmute queue" : "Mute queue"}>
              {allAudioMuted ? (
                <VolumeX size={13} strokeWidth={1.75} className="text-rose-400" aria-hidden="true" />
              ) : (
                <Volume2
                  size={13}
                  strokeWidth={1.75}
                  className="text-emerald-500 dark:text-emerald-400"
                  aria-hidden="true"
                />
              )}
            </button>
          )}

          <span
            className={cn(
              "text-[11px] font-medium tabular-nums select-none min-w-[1.25rem] text-right transition-colors",
              loadedCount > 0 ? "text-foreground/90" : "text-muted-foreground"
            )}
            title={
              loadedCount > 0
                ? `${queue.tabs.length} total (${loadedCount} active)`
                : `${queue.tabs.length} total (all asleep)`
            }>
            {queue.tabs.length}
          </span>

          {/* Overflow actions menu (revealed on hover/focus or while open) */}
          <div
            ref={menuRef}
            className={cn(
              "relative flex items-center overflow-visible transition-all duration-150 motion-reduce:transition-none",
              menuOpen
                ? "max-w-16 opacity-100"
                : "max-w-0 opacity-0 pointer-events-none group-hover/header:max-w-16 group-hover/header:opacity-100 group-hover/header:pointer-events-auto group-focus-within/header:max-w-16 group-focus-within/header:opacity-100 group-focus-within/header:pointer-events-auto"
            )}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen((prev) => !prev)
              }}
              aria-label={`More actions for ${queue.group.title || "Unnamed"}`}
              aria-expanded={menuOpen}
              className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-background/60 transition-colors ml-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Queue actions">
              <MoreHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                deleteQueue(queue)
              }}
              aria-label={`Delete queue ${queue.group.title || "Unnamed"}`}
              className="text-muted-foreground hover:text-destructive p-1 rounded hover:bg-background/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Delete queue">
              <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1 z-40 w-44 bg-popover text-popover-foreground border border-border rounded-lg shadow-xl py-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    focusQueue(queue)
                  }}
                  className="w-full text-left px-2.5 py-1.5 hover:bg-surface-hover flex items-center gap-2 transition-colors">
                  <Play size={13} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" />
                  <span>Open first video</span>
                </button>

                {loadedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      sleepQueue(queue)
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-surface-hover flex items-center gap-2 transition-colors">
                    <Moon size={13} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" />
                    <span>Sleep entire queue</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    archiveQueue(queue)
                  }}
                  className="w-full text-left px-2.5 py-1.5 hover:bg-surface-hover flex items-center gap-2 transition-colors">
                  <Bookmark size={13} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" />
                  <span>Save to archive</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    setMenuOpen(false)
                    startRename(queue.group, e)
                  }}
                  className="w-full text-left px-2.5 py-1.5 hover:bg-surface-hover flex items-center gap-2 transition-colors">
                  <Pencil size={13} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" />
                  <span>Rename queue</span>
                </button>

                <div className="my-1 border-t border-border/70" />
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
                    onClick={() => {
                      setMenuOpen(false)
                      sortQueue(queue, item.mode)
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-surface-hover transition-colors text-popover-foreground/90">
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Queue Tabs */}
      {!isCollapsed && (
        <div
          role="list"
          className={cn(
            "p-1 space-y-0.5 rounded-b-lg",
            tabViewMode === "detailed" && "space-y-1 p-1.5"
          )}>
          {queue.tabs.map((tab) => (
            <TabItem
              key={tab.id}
              tab={tab}
              groupColorHex={groupColor}
              tabViewMode={tabViewMode}
              showAudioIndicator={showAudioIndicator}
              showActiveQueueColorIndicator={showActiveQueueColorIndicator}
              closeButtonBehavior={closeButtonBehavior}
              realMemoryMb={tabMemoryMap[tab.id!]}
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
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      )}
    </section>
  )
}
