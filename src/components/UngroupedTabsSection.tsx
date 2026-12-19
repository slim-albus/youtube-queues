import React, { Fragment } from "react"

import { TabDropTarget } from "../hooks/usePointerDrag"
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
  draggedTabId: number | null
  draggedTabHeight: number
  tabTarget: TabDropTarget | null
  tabMemoryMap: Record<number, number>
  pageImageMap: Record<number, string>
  playbackStateMap: Record<number, boolean>
  fetchTabMemory: (tabId: number) => void
  onPointerDownTabDrag: (e: React.PointerEvent, tab: Tab) => void
  shouldSuppressClick: () => boolean
  handleGoToTab: (tab: Tab) => void
  closeTab: (tabId: number, e: React.MouseEvent) => void
  unloadTab: (tabId: number, e: React.MouseEvent) => void
  toggleMuteTab: (tabId: number, e: React.MouseEvent) => void
  togglePlayPauseTab: (tabId: number, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tab: Tab) => void
}

function DropSpacer({ height }: { height: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ height: `${height}px` }}
      className="rounded-lg transition-[height] duration-150 ease-out motion-reduce:transition-none shrink-0"
    />
  )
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
  tabTarget,
  tabMemoryMap,
  pageImageMap,
  playbackStateMap,
  fetchTabMemory,
  onPointerDownTabDrag,
  shouldSuppressClick,
  handleGoToTab,
  closeTab,
  unloadTab,
  toggleMuteTab,
  togglePlayPauseTab,
  onContextMenu
}: UngroupedTabsSectionProps) {
  const visibleTabs =
    draggedTabId !== null ? tabs.filter((t) => t.id !== draggedTabId) : tabs

  if (visibleTabs.length === 0 && !isDraggingGroupedTab) return null

  const isUngroupTargeted = tabTarget?.kind === "ungroup"
  const spacerHeight = draggedTabHeight || (tabViewMode === "detailed" ? 44 : 32)

  return (
    <section
      data-drag-ungroup-zone="true"
      aria-label="Standalone YouTube tabs"
      className={cn(
        "min-w-0 rounded-lg transition-colors motion-reduce:transition-none",
        hasQueues ? "pt-2 mt-1 border-t border-border/60" : "pt-1.5",
        isUngroupTargeted && "bg-surface-hover/50 ring-1 ring-ring"
      )}>
      {visibleTabs.length > 0 ? (
        <div
          role="list"
          className={cn(
            "space-y-0.5 min-w-0",
            tabViewMode === "detailed" && "space-y-1"
          )}>
          {visibleTabs.map((tab) => {
            const showBefore =
              tabTarget?.kind === "tab" &&
              tabTarget.tabId === tab.id &&
              tabTarget.position === "before"
            const showAfter =
              tabTarget?.kind === "tab" &&
              tabTarget.tabId === tab.id &&
              tabTarget.position === "after"

            return (
              <Fragment key={tab.id}>
                {showBefore && <DropSpacer height={spacerHeight} />}
                <TabItem
                  tab={tab}
                  tabViewMode={tabViewMode}
                  showAudioIndicator={showAudioIndicator}
                  closeButtonBehavior={closeButtonBehavior}
                  realMemoryMb={tabMemoryMap[tab.id!]}
                  pageImageUrl={pageImageMap[tab.id!]}
                  isPlayingOverride={playbackStateMap[tab.id!]}
                  searchQuery={searchQuery}
                  onHoverTab={() => fetchTabMemory(tab.id!)}
                  activeTabId={activeTabId}
                  onPointerDownDrag={onPointerDownTabDrag}
                  shouldSuppressClick={shouldSuppressClick}
                  handleGoToTab={handleGoToTab}
                  closeTab={closeTab}
                  unloadTab={unloadTab}
                  toggleMuteTab={toggleMuteTab}
                  togglePlayPauseTab={togglePlayPauseTab}
                  onContextMenu={onContextMenu}
                />
                {showAfter && <DropSpacer height={spacerHeight} />}
              </Fragment>
            )
          })}
        </div>
      ) : (
        <div className="px-2 py-3 text-center text-[11px] text-muted-foreground border border-dashed border-border rounded-lg">
          Drop here to remove from queue
        </div>
      )}
    </section>
  )
}
