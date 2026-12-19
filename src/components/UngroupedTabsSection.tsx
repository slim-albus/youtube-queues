import React, { useState } from "react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Tab } from "../lib/types"
import { cn } from "../lib/utils"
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
  dragOverTabId: number | null
  dragPosition: "before" | "after"
  tabMemoryMap: Record<number, number>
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
  dragOverTabId,
  dragPosition,
  tabMemoryMap,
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

  return (
    <section
      aria-label="Ungrouped YouTube tabs"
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
      {(hasQueues || isDraggingGroupedTab) && (
        <div className="px-2 pb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground select-none">
          <span>Ungrouped</span>
          {tabs.length > 0 && (
            <span className="tabular-nums font-medium">{tabs.length}</span>
          )}
        </div>
      )}

      {tabs.length > 0 ? (
        <div
          role="list"
          className={cn(
            "space-y-0.5 min-w-0",
            tabViewMode === "detailed" && "space-y-1"
          )}>
          {tabs.map((tab) => (
            <TabItem
              key={tab.id}
              tab={tab}
              groupColorHex="#9aa0a6"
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
