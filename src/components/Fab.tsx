import { Check, ChevronDown, ChevronUp, Moon, Plus, X } from "lucide-react"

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
  onUnloadAllOtherTabs: () => void
}

/**
 * Docked bottom status and action bar matching the Chrome side panel frame.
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
  onUnloadAllOtherTabs
}: FabProps) {
  const showStatsInFab =
    statsDisplayLocation === "fab" || statsDisplayLocation === "both"

  return (
    <footer className="shrink-0 bg-background border-t border-border/80 px-2.5 py-2 z-30">
      {isCreatingQueue ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="text"
            aria-label="New queue name"
            className="flex-1 min-w-0 bg-input border border-border rounded-md px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="New queue name..."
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
            className="p-1.5 rounded-md bg-emerald-600/90 hover:bg-emerald-600 text-white transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Create queue">
            <Check size={15} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingQueue(false)
              setNewQueueName("")
            }}
            aria-label="Cancel creating queue"
            className="p-1.5 rounded-md bg-secondary hover:bg-surface-hover text-muted-foreground hover:text-foreground transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Cancel">
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          {/* Left: Compact tabular stats */}
          {showStatsInFab ? (
            <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground tabular-nums select-none min-w-0 truncate">
              <span className="font-semibold text-foreground">
                {totalTabs} vids
              </span>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
              <span className="text-emerald-500 dark:text-emerald-400 font-medium">
                {loadedTabs} active
              </span>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
              <span className="text-muted-foreground">{formatRam(ramMb)}</span>
            </div>
          ) : (
            <span className="text-[11.5px] text-muted-foreground select-none">
              Ready
            </span>
          )}

          {/* Right: Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {showScrollHelperButtons && scrollDirection && (
              <button
                type="button"
                onClick={onScrollClick}
                aria-label={
                  scrollDirection === "up" ? "Scroll to top" : "Scroll to bottom"
                }
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={
                  scrollDirection === "up" ? "Scroll to top" : "Scroll to bottom"
                }>
                {scrollDirection === "up" ? (
                  <ChevronUp size={15} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onUnloadAllOtherTabs}
              aria-label="Sleep all inactive tabs"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Sleep all inactive tabs">
              <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setIsCreatingQueue(true)}
              aria-label="Create new queue"
              className="inline-flex items-center justify-center bg-brand hover:opacity-90 text-brand-foreground p-1.5 rounded-md shadow-sm transition-all active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
              title="Create new queue">
              <Plus size={15} strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </footer>
  )
}
