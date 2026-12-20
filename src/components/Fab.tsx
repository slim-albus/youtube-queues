import { memo } from "react"
import { Check, ChevronDown, ChevronUp, Plus, X } from "lucide-react"

import { formatRam } from "../lib/utils"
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
  showScrollHelperButtons: boolean
  scrollDirection: "up" | "down" | null
  onScrollClick: () => void
  onOpenNewYoutubeTab: () => void
}

/**
 * Sticky (non-floating) bottom bar:
 * active/total ~ram | New YouTube Tab | + New Queue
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
  showScrollHelperButtons,
  scrollDirection,
  onScrollClick,
  onOpenNewYoutubeTab
}: FabProps) {
  const compactRam = formatRam(ramMb).replace(/\s+/g, "")

  return (
    <footer className="relative shrink-0 bg-background border-t border-border/60 px-2.5 py-1 z-30 flex flex-col items-end gap-1">
      {/* Contextual Scroll Mini-Button */}
      {showScrollHelperButtons && scrollDirection && !isCreatingQueue && (
        <button
          type="button"
          onClick={onScrollClick}
          aria-label={
            scrollDirection === "up" ? "Scroll to top" : "Scroll to bottom"
          }
          className="ytq-pop absolute -top-9 right-3 bg-popover hover:bg-surface-hover text-muted-foreground hover:text-foreground p-1.5 rounded-full border border-border shadow-md transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

      {isCreatingQueue ? (
        <div className="ytq-pop w-full flex items-center gap-1.5 bg-popover p-1 rounded-xl border border-border">
          <input
            autoFocus
            type="text"
            aria-label="New queue name"
            className="flex-1 min-w-0 bg-input text-[12.5px] outline-none px-2.5 py-1.5 text-foreground placeholder:text-muted-foreground rounded-lg border border-border focus:border-foreground/40 transition-colors"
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
            className="text-foreground p-1.5 hover:bg-surface-hover active:scale-95 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            className="text-muted-foreground hover:text-destructive p-1.5 hover:bg-surface-hover active:scale-95 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Cancel">
            <X size={17} strokeWidth={1.85} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="w-full flex items-center justify-between gap-2">
          {/* Larger, high-clarity stats & RAM readout */}
          <div
            className="flex items-baseline gap-2 select-none tabular-nums min-w-0 truncate"
            title={`${loadedTabs} active of ${totalTabs} total YouTube tabs • Estimated ${compactRam} RAM (~240MB per loaded video, 0MB sleeping)`}>
            <span className="text-[13px] font-semibold text-foreground leading-none">
              {loadedTabs}
              <span className="text-muted-foreground font-normal">
                /{totalTabs}
              </span>
            </span>
            <span className="text-muted-foreground/40 text-xs" aria-hidden="true">
              ·
            </span>
            <span className="text-[13.5px] font-semibold font-mono text-foreground/90 leading-none tracking-tight">
              {compactRam}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* New YouTube Tab button with YouTube icon */}
            <button
              type="button"
              onClick={onOpenNewYoutubeTab}
              aria-label="Open new YouTube tab"
              className="group p-1 rounded-full hover:bg-surface-hover active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="New YouTube tab">
              <YouTubeIcon
                size={18}
                className="opacity-90 group-hover:opacity-100 transition-opacity"
              />
            </button>

            {/* Create Queue Button */}
            <button
              type="button"
              onClick={() => setIsCreatingQueue(true)}
              aria-label="Create new queue"
              className="bg-brand hover:opacity-90 text-brand-foreground p-1 rounded-full shadow-sm transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Create New Queue">
              <Plus size={15} strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </footer>
  )
})
