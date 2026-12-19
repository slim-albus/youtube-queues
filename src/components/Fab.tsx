import {
  Check,
  ChevronDown,
  ChevronUp,
  Moon,
  Plus,
  SquarePlus,
  X
} from "lucide-react"

import { StatsDisplayLocation } from "../lib/settings"
import { formatRam } from "../lib/utils"

interface FabProps {
  isCreatingQueue: boolean
  setIsCreatingQueue: (val: boolean) => void
  newQueueName: string
  setNewQueueName: (val: string) => void
  submitNewQueue: () => void
  totalTabs: number
  loadedTabs: number
  ramMb: number
  statsDisplayLocation: StatsDisplayLocation
  showScrollHelperButtons: boolean
  scrollDirection: "up" | "down" | null
  onScrollClick: () => void
  onOpenNewYoutubeTab: () => void
  onUnloadAllOtherTabs: () => void
}

/**
 * Sticky (non-floating) bottom bar preserving the original HUD pill layout:
 * active/total ~ram | New YT tab | Sleep all | + New Queue
 */
export function Fab({
  isCreatingQueue,
  setIsCreatingQueue,
  newQueueName,
  setNewQueueName,
  submitNewQueue,
  totalTabs,
  loadedTabs,
  ramMb,
  statsDisplayLocation,
  showScrollHelperButtons,
  scrollDirection,
  onScrollClick,
  onOpenNewYoutubeTab,
  onUnloadAllOtherTabs
}: FabProps) {
  const showStatsInFab =
    statsDisplayLocation === "fab" || statsDisplayLocation === "both"

  const compactRam = formatRam(ramMb).replace(/\s+/g, "")

  return (
    <footer className="relative shrink-0 bg-background border-t border-border px-2.5 py-2 z-30 flex flex-col items-end gap-1.5">
      {/* Contextual Scroll Mini-Button */}
      {showScrollHelperButtons && scrollDirection && !isCreatingQueue && (
        <button
          type="button"
          onClick={onScrollClick}
          aria-label={
            scrollDirection === "up" ? "Scroll to top" : "Scroll to bottom"
          }
          className="absolute -top-9 right-3 bg-popover hover:bg-surface-hover text-muted-foreground hover:text-foreground p-1.5 rounded-full border border-border shadow-md transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={
            scrollDirection === "up" ? "Scroll to Top" : "Scroll to Bottom"
          }>
          {scrollDirection === "up" ? (
            <ChevronUp size={15} strokeWidth={1.85} aria-hidden="true" />
          ) : (
            <ChevronDown size={15} strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>
      )}

      {/* Creating Queue Input Form */}
      {isCreatingQueue ? (
        <div className="w-full flex items-center gap-1 bg-popover p-1 rounded-xl border border-border">
          <input
            autoFocus
            type="text"
            aria-label="New queue name"
            className="flex-1 min-w-0 bg-input text-xs outline-none px-2.5 py-1.5 text-foreground placeholder:text-muted-foreground rounded-lg border border-border focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="Queue name..."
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
            className="text-foreground p-1.5 hover:bg-surface-hover rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Create Queue">
            <Check size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingQueue(false)
              setNewQueueName("")
            }}
            aria-label="Cancel creating queue"
            className="text-muted-foreground hover:text-destructive p-1.5 hover:bg-surface-hover rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Cancel">
            <X size={17} strokeWidth={1.85} aria-hidden="true" />
          </button>
        </div>
      ) : (
        /* Docked sticky bar with original pill layout */
        <div className="w-full flex items-center justify-between gap-2">
          {showStatsInFab ? (
            <div
              className="flex items-center gap-1.5 text-xs text-muted-foreground select-none tabular-nums min-w-0 truncate"
              title={`${loadedTabs} active of ${totalTabs} total • Estimated ${compactRam} RAM`}>
              <span className="font-semibold text-foreground">
                {loadedTabs}/{totalTabs}
              </span>
              <span className="font-mono text-[11px]">{compactRam}</span>
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1 shrink-0">
            {/* New YouTube Tab Quick Action */}
            <button
              type="button"
              onClick={onOpenNewYoutubeTab}
              aria-label="Open new YouTube tab"
              className="text-muted-foreground hover:text-foreground p-1.5 rounded-full hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="New YouTube tab">
              <SquarePlus size={15} strokeWidth={1.8} aria-hidden="true" />
            </button>

            {/* Unload All Tabs Quick Action */}
            <button
              type="button"
              onClick={onUnloadAllOtherTabs}
              aria-label="Unload all tabs"
              className="text-muted-foreground hover:text-foreground p-1.5 rounded-full hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Unload all tabs">
              <Moon size={15} strokeWidth={1.8} aria-hidden="true" />
            </button>

            {/* Create Queue Button */}
            <button
              type="button"
              onClick={() => setIsCreatingQueue(true)}
              aria-label="Create new queue"
              className="bg-brand hover:opacity-90 text-brand-foreground p-1.5 rounded-full shadow-sm transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Create New Queue">
              <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </footer>
  )
}
