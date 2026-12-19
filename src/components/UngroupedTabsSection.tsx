import React, { useState } from "react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Tab } from "../lib/types"
import { cn, computeDragShift } from "../lib/utils"
import { TabItem } from "./TabItem"

interface UngroupedTabsSectionProps {
  tabs: Tab[]
  hasQueues: boolean
  isDraggingGroupedTab: boolean
  tabViewMode: TabViewMode
  searchQuery?: string
  showAudioIndicator: boolean
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  draggedTabId: number | null
  draggedTabHeight: number
  dragOverTabId: number | null
  dragPosition: "before" | "after"
  tabMemoryMap: Record<number, number>
  pageImageMap: Record<number, string>
  playbackStateMap: Record<number, boolean>
  fetchTabMemory: (tabId: number) => void
  onDropToUngroup: () => void
  handleDragStart: (e: React.DragEvent, tab: Tab) => void
  handleDragOver: (e: React.DragEvent, tab: Tab) => void
  handleDragLeave: () => void
  handleDragEnd?: () => void
  handleDrop: (e: React.DragEvent, tab: Tab) => void
  handleGoToTab: (tab: Tab) => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export function UngroupedTabsSection({
  tabs,
  hasQueues,
  isDraggingGroupedTab,
  tabViewMode,
  searchQuery = "",
  showAudioIndicator,
  closeButtonBehavior,
  activeTabId,
  draggedTabId,
  draggedTabHeight,
  dragOverTabId,
  dragPosition,
  tabMemoryMap,
  pageImageMap,
  playbackStateMap,
  fetchTabMemory,
  onDropToUngroup,
  handleDragStart,
  handleDragOver,
  handleDragLeave,
  handleDragEnd,
  handleDrop,
  handleGoToTab,
  closeTab,
  unloadTab,
  toggleMuteTab,
  togglePlayPauseTab,
  onContextMenu
}: UngroupedTabsSectionProps) {
  const [isOverZone, setIsOverZone] = useState(false)

  if (tabs.length === 0 && !isDraggingGroupedTab) return null

  const gapPx = tabViewMode === "detailed" ? 4 : 2
  const shiftStep =
    (draggedTabHeight || (tabViewMode === "detailed" ? 44 : 30)) + gapPx

  return (
    <section
      aria-label="Standalone YouTube tabs"
      onDragOver={(e) => {
        if (isDraggingGroupedTab) {
          e.preventDefault()
          setIsOverZone(true)
        }
      }}
      onDragLeave={() => setIsOverZone(false)}
      onDrop={(e) => {
        if (isDraggingGroupedTab) {
          e.preventDefault()
          setIsOverZone(false)
          onDropToUngroup()
        }
      }}
      className={cn(
        "min-w-0 rounded-lg transition-colors motion-reduce:transition-none",
        hasQueues ? "pt-2 mt-1 border-t border-border/60" : "pt-1.5",
        isOverZone && "bg-surface-hover/60 ring-1 ring-ring"
      )}>
      {tabs.length > 0 ? (
        <div
          role="list"
          className={cn(
            "space-y-0.5 min-w-0",
            tabViewMode === "detailed" && "space-y-1"
          )}>
          {tabs.map((tab, idx) => (
            <TabItem
              key={tab.id}
              tab={tab}
              tabViewMode={tabViewMode}
              showAudioIndicator={showAudioIndicator}
              closeButtonBehavior={closeButtonBehavior}
              realMemoryMb={tabMemoryMap[tab.id!]}
              pageImageUrl={pageImageMap[tab.id!]}
              isPlayingOverride={playbackStateMap[tab.id!]}
              searchQuery={searchQuery}
              shiftPx={computeDragShift(
                tabs.map((t) => t.id),
                idx,
                draggedTabId,
                dragOverTabId,
                dragPosition,
                shiftStep
              )}
              isBeingDragged={draggedTabId === tab.id}
              onHoverTab={() => fetchTabMemory(tab.id!)}
              activeTabId={activeTabId}
              handleDragStart={handleDragStart}
              handleDragOver={handleDragOver}
              handleDragLeave={handleDragLeave}
              handleDragEnd={handleDragEnd}
              handleDrop={handleDrop}
              handleGoToTab={handleGoToTab}
              closeTab={closeTab}
              unloadTab={unloadTab}
              toggleMuteTab={toggleMuteTab}
              togglePlayPauseTab={togglePlayPauseTab}
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      ) : (
        <div className="px-2 py-3 text-center text-[11px] text-muted-foreground border border-dashed border-border rounded-lg">
          Drop here to remove from queue
        </div>
      )}
    </section>
  )
}
