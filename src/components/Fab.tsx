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
 * Clean docked bottom toolbar inspired by Chrome Vertical Tabs.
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

  return (
    <footer className="shrink-0 bg-background border-t border-border px-2.5 py-2 z-30">
      {isCreatingQueue ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="text"
            aria-label="New queue name"
            className="flex-1 min-w-0 bg-input border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Create queue">
            <Check size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingQueue(false)
              setNewQueueName("")
            }}
            aria-label="Cancel creating queue"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-secondary hover:bg-surface-active text-muted-foreground hover:text-foreground transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Cancel">
            <X size={15} strokeWidth={1.85} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          {/* Left: Clean compact stats pill */}
          {showStatsInFab ? (
            <div
              className="flex items-center gap-1.5 bg-card border border-border/80 rounded-lg px-2 py-1 text-[11px] tabular-nums select-none min-w-0 truncate"
              title={`${totalTabs} YouTube tabs • ${loadedTabs} active • Estimated ${formatRam(ramMb)} RAM`}>
              <span className="font-semibold text-foreground">{totalTabs}</span>
              <span className="text-muted-foreground/60" aria-hidden="true">
                /
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-500 dark:text-emerald-400">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                />
                {loadedTabs}
              </span>
              <span className="text-muted-foreground/60" aria-hidden="true">
                ·
              </span>
              <span className="text-muted-foreground truncate">
                {formatRam(ramMb)}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCreatingQueue(true)}
              className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-lg bg-surface-active hover:bg-surface-hover text-foreground text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              <span>New queue</span>
            </button>
          )}

          {/* Right: Consistent action toolbar */}
          <div className="flex items-center gap-1 shrink-0">
            {showScrollHelperButtons && scrollDirection && (
              <button
                type="button"
                onClick={onScrollClick}
                aria-label={
                  scrollDirection === "up"
                    ? "Scroll to top"
                    : "Scroll to bottom"
                }
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={
                  scrollDirection === "up"
                    ? "Scroll to top"
                    : "Scroll to bottom"
                }>
                {scrollDirection === "up" ? (
                  <ChevronUp size={15} strokeWidth={1.85} aria-hidden="true" />
                ) : (
                  <ChevronDown size={15} strokeWidth={1.85} aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNewYoutubeTab}
              aria-label="Open new YouTube tab"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="New YouTube tab">
              <SquarePlus size={15} strokeWidth={1.8} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onUnloadAllOtherTabs}
              aria-label="Sleep all inactive tabs"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Sleep all inactive tabs">
              <Moon size={15} strokeWidth={1.8} aria-hidden="true" />
            </button>

            {showStatsInFab && (
              <button
                type="button"
                onClick={() => setIsCreatingQueue(true)}
                aria-label="Create new queue"
                className="h-7 px-2 inline-flex items-center justify-center gap-1 rounded-lg bg-surface-active hover:bg-brand hover:text-brand-foreground text-foreground text-[11.5px] font-medium transition-colors active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Create new queue">
                <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>Queue</span>
              </button>
            )}
          </div>
        </div>
      )}
    </footer>
  )
}
