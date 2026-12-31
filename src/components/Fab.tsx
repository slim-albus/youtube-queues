import { memo } from "react"
import { AppWindow, Check, ChevronDown, ChevronUp, Plus, X } from "lucide-react"

import { WindowSummary } from "../lib/types"
import { cn, formatRam } from "../lib/utils"
import { YouTubeIcon } from "./YouTubeIcon"

interface FabProps {
  isCreatingQueue: boolean
  setIsCreatingQueue: (val: boolean) => void
  newQueueName: string
  setNewQueueName: (val: string) => void
  submitNewQueue: () => void
  totalTabs: number
  loadedTabs: number
  ramMb: number
  windows: WindowSummary[]
  onFocusWindow: (windowId: number) => void
  showScrollHelperButtons: boolean
  scrollDirection: "up" | "down" | null
  onScrollClick: () => void
  onOpenNewYoutubeTab: () => void
}

/**
 * Slim bottom status & action bar matching the card design language.
 */
export const Fab = memo(function Fab({
  isCreatingQueue,
  setIsCreatingQueue,
  newQueueName,
  setNewQueueName,
  submitNewQueue,
  totalTabs,
  loadedTabs,
  ramMb,
  windows,
  onFocusWindow,
  showScrollHelperButtons,
  scrollDirection,
  onScrollClick,
  onOpenNewYoutubeTab
}: FabProps) {
  const ramLabel = formatRam(ramMb)

  const renderWindowChips = (wrapInStrip: boolean) => {
    if (windows.length === 0) return null
    const chips = windows.map((win) => (
      <button
        key={win.id}
        type="button"
        onClick={() => onFocusWindow(win.id)}
        title={`Window ${win.index}${win.isCurrent ? " (current)" : ""} • ${win.queueCount} queue${win.queueCount === 1 ? "" : "s"} · ${win.tabCount} YouTube tab${win.tabCount === 1 ? "" : "s"} — Click to focus`}
        className={cn(
          "inline-flex items-center gap-1 px-1.5 h-5 rounded-md text-[10.5px] font-medium tabular-nums shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          win.isCurrent
            ? "bg-surface-active text-foreground"
            : win.queueCount > 0
              ? "text-foreground/75 hover:bg-surface-hover hover:text-foreground"
              : "text-muted-foreground/75 hover:bg-surface-hover hover:text-foreground"
        )}>
        <AppWindow size={10} strokeWidth={1.75} aria-hidden="true" className="opacity-70" />
        <span>W{win.index}</span>
        <span className="text-muted-foreground/80 font-normal">
          {win.queueCount}
        </span>
      </button>
    ))

    if (!wrapInStrip) return chips
    return (
      <div
        role="group"
        aria-label="Windows and queue counts"
        className="w-full flex items-center gap-0.5 overflow-x-auto pb-1 mb-0.5 border-b border-border/40">
        {chips}
      </div>
    )
  }

  return (
    <footer className="relative shrink-0 bg-background/95 backdrop-blur-sm border-t border-border/50 px-2.5 py-1.5 z-30 flex flex-col gap-0.5">
      {/* Subtle Contextual Scroll Button */}
      {showScrollHelperButtons && scrollDirection && !isCreatingQueue && (
        <button
          type="button"
          onClick={onScrollClick}
          aria-label={
            scrollDirection === "up" ? "Scroll to top" : "Scroll to bottom"
          }
          className="ytq-pop absolute -top-9 right-2.5 w-7 h-7 flex items-center justify-center bg-popover/95 backdrop-blur-sm hover:bg-surface-hover text-muted-foreground hover:text-foreground rounded-full border border-border/70 shadow-sm transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={
            scrollDirection === "up" ? "Scroll to Top" : "Scroll to Bottom"
          }>
          {scrollDirection === "up" ? (
            <ChevronUp size={14} strokeWidth={2} aria-hidden="true" />
          ) : (
            <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      )}

      {isCreatingQueue ? (
        <div className="ytq-pop w-full flex items-center gap-1">
          <input
            autoFocus
            type="text"
            aria-label="New queue name"
            className="flex-1 min-w-0 h-7 bg-input text-[12px] outline-none px-2.5 text-foreground placeholder:text-muted-foreground rounded-md border border-border focus:border-foreground/40 transition-colors"
            placeholder="Queue name or playlist URL..."
            value={newQueueName}
            onChange={(e) => setNewQueueName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                submitNewQueue()
              } else if (e.key === "Escape") {
                setIsCreatingQueue(false)
                setNewQueueName("")
              }
            }}
          />
          <button
            type="button"
            onClick={submitNewQueue}
            aria-label="Create queue"
            className="w-7 h-7 flex items-center justify-center text-foreground hover:bg-surface-hover active:scale-95 rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Create Queue">
            <Check size={15} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingQueue(false)
              setNewQueueName("")
            }}
            aria-label="Cancel creating queue"
            className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-surface-hover active:scale-95 rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Cancel">
            <X size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          {windows.length > 1 && renderWindowChips(true)}
          <div className="w-full h-7 flex items-center justify-between gap-2">
            {/* Calm inline stats + single-window indicator */}
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className="flex items-center gap-1.5 select-none tabular-nums min-w-0 truncate text-[11.5px] leading-none"
                title={`${loadedTabs} active of ${totalTabs} total YouTube tabs • Estimated ${ramLabel} RAM (~240 MB per loaded video, 0 MB sleeping)`}>
                <span className="font-semibold text-foreground/95">
                  {loadedTabs}
                  <span className="text-muted-foreground font-normal">
                    /{totalTabs}
                  </span>
                </span>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <span className="text-muted-foreground font-medium tracking-[-0.01em]">
                  {ramLabel}
                </span>
              </div>

              {windows.length === 1 && (
                <>
                  <span className="text-border text-[11px]" aria-hidden="true">
                    ·
                  </span>
                  {renderWindowChips(false)}
                </>
              )}
            </div>

            {/* Matched, understated quick actions */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onOpenNewYoutubeTab}
                aria-label="Open new YouTube tab"
                className="group w-7 h-7 flex items-center justify-center rounded-md hover:bg-surface-hover active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="New YouTube tab">
                <YouTubeIcon
                  size={16}
                  className="opacity-85 group-hover:opacity-100 transition-opacity"
                />
              </button>

              <button
                type="button"
                onClick={() => setIsCreatingQueue(true)}
                aria-label="Create new queue"
                className="w-7 h-7 flex items-center justify-center rounded-md bg-primary text-primary-foreground hover:opacity-90 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="New queue">
                <Plus size={14} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </footer>
  )
})
