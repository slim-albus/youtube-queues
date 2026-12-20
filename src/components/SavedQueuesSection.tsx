import { memo, useState } from "react"
import { Bookmark, Copy, RotateCcw, Trash2 } from "lucide-react"

import { SavedQueue } from "../lib/saved-queues"
import { cn, getGroupHexColor } from "../lib/utils"

interface SavedQueuesSectionProps {
  savedQueues: SavedQueue[]
  onRestore: (queue: SavedQueue) => void
  onCopyMarkdown: (queue: SavedQueue) => void
  onDelete: (id: string) => void
}

function formatSavedDate(ts: number): string {
  const diffDays = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(ts).toLocaleDateString()
}

export const SavedQueuesSection = memo(function SavedQueuesSection({
  savedQueues,
  onRestore,
  onCopyMarkdown,
  onDelete
}: SavedQueuesSectionProps) {
  const [expanded, setExpanded] = useState(false)

  if (savedQueues.length === 0) return null

  return (
    <section className="pt-2 border-t border-border/70">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-hover/60 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex items-center gap-1.5">
          <Bookmark size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>Saved queues</span>
        </span>
        <span className="text-[11px] tabular-nums">{savedQueues.length}</span>
      </button>

      {expanded && (
        <div className="mt-1.5 space-y-1.5">
          {savedQueues.map((sq) => {
            const colorHex = getGroupHexColor(sq.color)
            return (
              <div
                key={sq.id}
                className="group bg-card border border-border/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: colorHex }}
                    className="w-1 h-4 rounded-full shrink-0 opacity-80"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-foreground truncate">
                      {sq.title}
                    </div>
                    <div className="text-[10.5px] text-muted-foreground tabular-nums">
                      {sq.items.length} videos · {formatSavedDate(sq.savedAt)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestore(sq)}
                    aria-label={`Restore ${sq.title}`}
                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    title="Restore queue">
                    <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyMarkdown(sq)}
                    aria-label={`Copy ${sq.title} as Markdown`}
                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    title="Copy as Markdown">
                    <Copy size={13} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(sq.id)}
                    aria-label={`Delete saved queue ${sq.title}`}
                    className={cn(
                      "p-1 rounded text-muted-foreground hover:text-destructive hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    )}
                    title="Delete saved queue">
                    <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
})
