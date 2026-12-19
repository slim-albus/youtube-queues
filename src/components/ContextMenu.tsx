import { useEffect, useRef } from "react"
import {
  ArrowRight,
  Bookmark,
  Copy,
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

    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [onClose])

  const menuWidth = 200
  const menuHeight = 270
  const adjustedX = Math.min(x, window.innerWidth - menuWidth - 8)
  const adjustedY = Math.min(y, window.innerHeight - menuHeight - 8)

  const otherQueues = queues.filter((q) => q.group.id !== tab.groupId)
  const currentQueue = queues.find((q) => q.group.id === tab.groupId)

  return (
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-[100] bg-popover text-popover-foreground border border-border rounded-lg shadow-2xl py-1 text-xs w-48 select-none"
      style={{
        left: `${Math.max(8, adjustedX)}px`,
        top: `${Math.max(8, adjustedY)}px`
      }}
      onClick={(e) => e.stopPropagation()}>
      {otherQueues.length > 0 && (
        <div className="px-1 py-0.5 border-b border-border/70">
          <div className="px-2 py-1 text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
            Move to queue
          </div>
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
                className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate flex-1">
                  {q.group.title || "Unnamed"}
                </span>
                <ArrowRight
                  size={12}
                  strokeWidth={1.75}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            )
          })}
        </div>
      )}

      <div className="px-1 py-0.5 border-b border-border/70">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onMoveToNewQueue(tab)
            onClose()
          }}
          className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <FolderPlus
            size={13}
            strokeWidth={1.75}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <span>Move to new queue</span>
        </button>

        {currentQueue && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onArchiveQueue(currentQueue)
              onClose()
            }}
            className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Bookmark
              size={13}
              strokeWidth={1.75}
              className="text-muted-foreground"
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
          className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Copy
            size={13}
            strokeWidth={1.75}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <span>Copy URL</span>
        </button>
      </div>

      <div className="px-1 py-0.5 border-b border-border/70">
        {!tab.discarded && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUnloadTab(tab.id!)
              onClose()
            }}
            className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Moon
              size={13}
              strokeWidth={1.75}
              className="text-foreground"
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
          className="w-full text-left px-2 py-1.5 hover:bg-surface-hover rounded flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Moon size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>Sleep all other tabs</span>
        </button>
      </div>

      <div className="px-1 py-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCloseTab(tab.id!)
            onClose()
          }}
          className="w-full text-left px-2 py-1.5 hover:bg-destructive/15 rounded flex items-center gap-2 text-destructive transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>Close tab</span>
        </button>
      </div>
    </div>
  )
}
