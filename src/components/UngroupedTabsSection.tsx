import React, { memo, useState } from "react"
import { Layers } from "lucide-react"

import { CloseButtonBehavior, TabViewMode } from "../lib/settings"
import { Tab, WindowSummary } from "../lib/types"
import { cn, extractVideoId } from "../lib/utils"
import { VideoMetadata } from "../lib/video-metadata"
import { WatchProgressEntry } from "../lib/watch-progress"
import { TabItem } from "./TabItem"

interface UngroupedTabsSectionProps {
  tabs: Tab[]
  windows: WindowSummary[]
  hasQueues: boolean
  isDraggingGroupedTab: boolean
  tabViewMode: TabViewMode
  searchQuery?: string
  showAudioIndicator: boolean
  showWatchProgress: boolean
  showGroupStraysButton: boolean
  onGroupStrays: () => void
  closeButtonBehavior: CloseButtonBehavior
  activeTabId: number | null
  draggedTabId: number | null
  dragOverTabId: number | null
  dragTabPosition: "before" | "after"
  tabMemoryMap: Record<number, number>
  pageImageMap: Record<number, string>
  videoTitleMap: Record<string, string>
  videoMetaMap: Record<string, VideoMetadata>
  watchProgressMap: Record<string, WatchProgressEntry>
  playbackStateMap: Record<number, boolean>
  fetchTabMemory: (tabId: number) => void
  fetchVideoMeta: (tab: Tab) => void
  onDropToUngroup: () => void
  onTabDragStart: (e: React.DragEvent, tab: Tab) => void
  onTabDragOver: (e: React.DragEvent, tab: Tab) => void
  onTabDragEnd: () => void
  onTabDrop: (e: React.DragEvent, tab: Tab) => void
  handleGoToTab: (tab: Tab) => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

export const UngroupedTabsSection = memo(function UngroupedTabsSection({
  tabs,
  windows,
  hasQueues,
  isDraggingGroupedTab,
  tabViewMode,
  searchQuery = "",
  showAudioIndicator,
  showWatchProgress,
  showGroupStraysButton,
  onGroupStrays,
  closeButtonBehavior,
  activeTabId,
  draggedTabId,
  dragOverTabId,
  dragTabPosition,
  tabMemoryMap,
  pageImageMap,
  videoTitleMap,
  videoMetaMap,
  watchProgressMap,
  playbackStateMap,
  fetchTabMemory,
  fetchVideoMeta,
  onDropToUngroup,
  onTabDragStart,
  onTabDragOver,
  onTabDragEnd,
  onTabDrop,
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
      aria-label="Standalone YouTube tabs"
      onDragOver={(e) => {
        if (isDraggingGroupedTab) {
          e.preventDefault()
          if (!isOverZone) setIsOverZone(true)
        }
      }}
      onDragLeave={() => {
        if (isOverZone) setIsOverZone(false)
      }}
      onDrop={(e) => {
        setIsOverZone(false)
        if (isDraggingGroupedTab) {
          e.preventDefault()
          onDropToUngroup()
        }
      }}
      className={cn(
        "min-w-0 rounded-lg transition-colors motion-reduce:transition-none",
        hasQueues ? "pt-2 mt-1 border-t border-border/60" : "pt-1.5",
        isOverZone && "bg-surface-hover/50 ring-1 ring-ring"
      )}>
      {tabs.length > 0 ? (
        <>
          {showGroupStraysButton && tabs.length >= 2 && (
            <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Ungrouped · {tabs.length}
              </span>
              <button
                type="button"
                onClick={onGroupStrays}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary/70 hover:bg-surface-hover border border-border/60 text-[10.5px] font-medium text-foreground/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Group ungrouped YouTube tabs by channel">
                <Layers size={10.5} strokeWidth={1.85} aria-hidden="true" />
                <span>Group by channel</span>
              </button>
            </div>
          )}
          <div
            role="list"
            className={cn(
              "space-y-0.5 min-w-0",
              tabViewMode === "detailed" && "space-y-1"
            )}>
            {tabs.map((tab) => {
              const videoId = extractVideoId(tab.url || tab.pendingUrl)
              const tabWin =
                windows.length > 1
                  ? windows.find((w) => w.id === tab.windowId)
                  : undefined
              return (
                <TabItem
                  key={tab.id}
                  tab={tab}
                  groupColorHex="#9aa0a6"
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
                windowLabel={tabWin ? `W${tabWin.index}` : undefined}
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
              closeTab={closeTab}
              unloadTab={unloadTab}
              toggleMuteTab={toggleMuteTab}
              togglePlayPauseTab={togglePlayPauseTab}
              onContextMenu={onContextMenu}
            />
            )
          })}
          </div>
        </>
      ) : (
        <div className="px-2 py-3 text-center text-[11px] text-muted-foreground border border-dashed border-border rounded-lg">
          Drop here to remove from queue
        </div>
      )}
    </section>
  )
})
