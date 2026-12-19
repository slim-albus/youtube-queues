import { useEffect, useRef } from "react"
import {
  ArrowRight,
  Bookmark,
  Copy,
  CopyPlus,
  FolderMinus,
  FolderPlus,
  Moon,
  Trash2
} from "lucide-react"

import { getGroupHexColor } from "../lib/utils"

type Tab = chrome.tabs.Tab
type TabGroup = chrome.tabGroups.TabGroup

interface Queue {
  group: TabGroup
  tabs: Tab[]
}

interface ContextMenuProps {
  x: number
  y: number
  tab: Tab
  queues: Queue[]
  onClose: () => void
  onMoveToQueue: (tab: Tab, targetGroupId: number) => void
  onMoveToNewQueue: (tab: Tab) => void
  onRemoveFromQueue: (tab: Tab) => void
  onDuplicateTab: (tab: Tab) => void
  onArchiveQueue: (queue: Queue) => void
  onUnloadTab: (tabId: number) => void
  onUnloadAllOtherTabs: () => void
  onCloseTab: (tabId: number) => void
  onCopyUrl: (url: string) => void
}

export function ContextMenu({
  x,
  y,
  tab,
  queues,
  onClose,
  onMoveToQueue,
  onMoveToNewQueue,
  onRemoveFromQueue,
  onDuplicateTab,
  onArchiveQueue,
  onUnloadTab,
  onUnloadAllOtherTabs,
  onCloseTab,
  onCopyUrl
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    const handleResize = () => onClose()

    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    window.addEventListener("resize", handleResize)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("resize", handleResize)
    }
  }, [onClose])

  const isGrouped = tab.groupId !== chrome.tabGroups?.TAB_GROUP_ID_NONE
  const otherQueues = queues.filter((q) => q.group.id !== tab.groupId)
  const currentQueue = queues.find((q) => q.group.id === tab.groupId)

  const menuWidth = 212
  const estimatedHeight = Math.min(
    360,
    220 + Math.min(otherQueues.length, 5) * 28
  )
  const adjustedX = Math.max(
    8,
    Math.min(x, window.innerWidth - menuWidth - 8)
  )
  const adjustedY = Math.max(
    8,
    Math.min(y, window.innerHeight - estimatedHeight - 8)
  )

  const itemClass =
    "w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2.5 text-[12px] text-popover-foreground transition-colors focus-visible:outline-none focus-visible:bg-surface-active"

  return (
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-[100] w-[212px] bg-popover text-popover-foreground border border-border rounded-xl shadow-2xl p-1.5 select-none"
      style={{ left: `${adjustedX}px`, top: `${adjustedY}px` }}
      onClick={(e) => e.stopPropagation()}>
      {/* Move to Queue */}
      {otherQueues.length > 0 && (
        <div className="pb-1 mb-1 border-b border-border/80">
          <div className="px-2.5 py-1 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
            Move to queue
          </div>
          <div className="max-h-36 overflow-y-auto space-y-0.5">
            {otherQueues.map((q) => {
              const color = getGroupHexColor(q.group.color)
              return (
                <button
                  key={q.group.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMoveToQueue(tab, q.group.id)
                    onClose()
                  }}
                  className={itemClass}>
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate flex-1">
                    {q.group.title || "Unnamed"}
                  </span>
                  <ArrowRight
                    size={12}
                    strokeWidth={1.75}
                    className="text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Organization & Tab Actions */}
      <div className="pb-1 mb-1 border-b border-border/80 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onMoveToNewQueue(tab)
            onClose()
          }}
          className={itemClass}>
          <FolderPlus
            size={14}
            strokeWidth={1.75}
            className="text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span>Move to new queue</span>
        </button>

        {isGrouped && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRemoveFromQueue(tab)
              onClose()
            }}
            className={itemClass}>
            <FolderMinus
              size={14}
              strokeWidth={1.75}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Remove from queue</span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onDuplicateTab(tab)
            onClose()
          }}
          className={itemClass}>
          <CopyPlus
            size={14}
            strokeWidth={1.75}
            className="text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span>Duplicate tab</span>
        </button>

        {currentQueue && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onArchiveQueue(currentQueue)
              onClose()
            }}
            className={itemClass}>
            <Bookmark
              size={14}
              strokeWidth={1.75}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Save queue to archive</span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            const url = tab.url || tab.pendingUrl
            if (url) onCopyUrl(url)
            onClose()
          }}
          className={itemClass}>
          <Copy
            size={14}
            strokeWidth={1.75}
            className="text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span>Copy URL</span>
        </button>
      </div>

      {/* Memory */}
      <div className="pb-1 mb-1 border-b border-border/80 space-y-0.5">
        {!tab.discarded && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUnloadTab(tab.id!)
              onClose()
            }}
            className={itemClass}>
            <Moon
              size={14}
              strokeWidth={1.75}
              className="text-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Sleep tab</span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onUnloadAllOtherTabs()
            onClose()
          }}
          className={itemClass}>
          <Moon
            size={14}
            strokeWidth={1.75}
            className="text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span className="text-muted-foreground">Sleep all other tabs</span>
        </button>
      </div>

      {/* Danger */}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCloseTab(tab.id!)
          onClose()
        }}
        className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-destructive/15 flex items-center gap-2.5 text-[12px] text-destructive transition-colors focus-visible:outline-none focus-visible:bg-destructive/15">
        <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>Close tab</span>
      </button>
    </div>
  )
}
