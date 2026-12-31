import { useEffect, useRef, useState } from "react"
import {
  Bookmark,
  BookmarkPlus,
  ChevronRight,
  Copy,
  CopyPlus,
  FolderInput,
  FolderMinus,
  FolderPlus,
  ListPlus,
  Moon,
  Trash2,
  User
} from "lucide-react"

import { extractPlaylistId } from "../lib/playlist"
import { Queue, Tab } from "../lib/types"
import { getGroupPalette } from "../lib/utils"

interface ContextMenuProps {
  x: number
  y: number
  tab: Tab
  channelUrl?: string
  queues: Queue[]
  isDark: boolean
  onClose: () => void
  onMoveToQueue: (tab: Tab, targetGroupId: number) => void
  onMoveToNewQueue: (tab: Tab) => void
  onRemoveFromQueue: (tab: Tab) => void
  onOpenChannelHome: (channelUrl: string, tab: Tab) => void
  onDuplicateTab: (tab: Tab) => void
  onOpenPlaylistAsQueue: (tab: Tab) => void
  onBookmarkTab: (tab: Tab) => void
  onBookmarkQueue: (queue: Queue) => void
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
  channelUrl,
  queues,
  isDark,
  onClose,
  onMoveToQueue,
  onMoveToNewQueue,
  onRemoveFromQueue,
  onOpenChannelHome,
  onDuplicateTab,
  onOpenPlaylistAsQueue,
  onBookmarkTab,
  onBookmarkQueue,
  onArchiveQueue,
  onUnloadTab,
  onUnloadAllOtherTabs,
  onCloseTab,
  onCopyUrl
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [submenuOpen, setSubmenuOpen] = useState(false)
  const [submenuPos, setSubmenuPos] = useState<{
    left: number
    top: number
  } | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (submenuOpen) {
          setSubmenuOpen(false)
        } else {
          onClose()
        }
      }
    }
    const handleResize = () => onClose()

    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    window.addEventListener("resize", handleResize)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("resize", handleResize)
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    }
  }, [onClose, submenuOpen])

  const isGrouped = tab.groupId !== chrome.tabGroups?.TAB_GROUP_ID_NONE
  const hasPlaylist = Boolean(extractPlaylistId(tab.url || tab.pendingUrl))
  const otherQueues = queues.filter((q) => q.group.id !== tab.groupId)
  const currentQueue = queues.find((q) => q.group.id === tab.groupId)

  const menuWidth = 208
  const estimatedHeight = 320
  const adjustedX = Math.max(
    8,
    Math.min(x, window.innerWidth - menuWidth - 8)
  )
  const adjustedY = Math.max(
    8,
    Math.min(y, window.innerHeight - estimatedHeight - 8)
  )

  const openSubmenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const subWidth = 176
    const subHeight = Math.min(240, 44 + otherQueues.length * 32)
    const spaceRight = window.innerWidth - rect.right
    const left =
      spaceRight >= subWidth + 10
        ? rect.right + 4
        : Math.max(8, rect.left - subWidth - 4)
    const top = Math.max(
      8,
      Math.min(rect.top - 4, window.innerHeight - subHeight - 8)
    )
    setSubmenuPos({ left, top })
    setSubmenuOpen(true)
  }

  const scheduleCloseSubmenu = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => setSubmenuOpen(false), 140)
  }

  const cancelCloseSubmenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const itemClass =
    "w-full text-left px-2.5 py-1.5 rounded-md hover:bg-surface-active flex items-center gap-2.5 text-[12px] text-popover-foreground transition-colors focus-visible:outline-none focus-visible:bg-surface-active"

  return (
    <div
      ref={menuRef}
      role="menu"
      className="ytq-pop fixed z-[100] w-[208px] bg-popover text-popover-foreground border border-border rounded-xl shadow-2xl p-1.5 select-none"
      style={{ left: `${adjustedX}px`, top: `${adjustedY}px` }}
      onClick={(e) => e.stopPropagation()}>
      {/* Queue Movement Submenu */}
      <div className="pb-1 mb-1 border-b border-border/80 space-y-0.5">
        {otherQueues.length > 0 && (
          <button
            ref={triggerRef}
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={submenuOpen}
            onMouseEnter={openSubmenu}
            onMouseLeave={scheduleCloseSubmenu}
            onClick={() =>
              submenuOpen ? setSubmenuOpen(false) : openSubmenu()
            }
            className={`${itemClass} justify-between ${submenuOpen ? "bg-surface-active" : ""}`}>
            <span className="flex items-center gap-2.5 min-w-0">
              <FolderInput
                size={14}
                strokeWidth={1.75}
                className="text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">Move to queue</span>
            </span>
            <ChevronRight
              size={13}
              strokeWidth={1.8}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
          </button>
        )}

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
      </div>

      {/* Tab & Bookmark Actions */}
      <div className="pb-1 mb-1 border-b border-border/80 space-y-0.5">
        {channelUrl && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenChannelHome(channelUrl, tab)
              onClose()
            }}
            className={itemClass}>
            <User
              size={14}
              strokeWidth={1.75}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Open channel home</span>
          </button>
        )}

        {hasPlaylist && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenPlaylistAsQueue(tab)
              onClose()
            }}
            className={itemClass}>
            <ListPlus
              size={14}
              strokeWidth={1.75}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Open playlist as queue</span>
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

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onBookmarkTab(tab)
            onClose()
          }}
          className={itemClass}>
          <Bookmark
            size={14}
            strokeWidth={1.75}
            className="text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span>Bookmark tab</span>
        </button>

        {currentQueue && (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onBookmarkQueue(currentQueue)
                onClose()
              }}
              className={itemClass}>
              <BookmarkPlus
                size={14}
                strokeWidth={1.75}
                className="text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>Bookmark whole queue</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onArchiveQueue(currentQueue)
                onClose()
              }}
              className={itemClass}>
              <FolderPlus
                size={14}
                strokeWidth={1.75}
                className="text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>Save queue to archive</span>
            </button>
          </>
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

      {/* Colored Pills Submenu for Move to Queue */}
      {submenuOpen && submenuPos && otherQueues.length > 0 && (
        <div
          role="menu"
          onMouseEnter={cancelCloseSubmenu}
          onMouseLeave={scheduleCloseSubmenu}
          style={{ left: `${submenuPos.left}px`, top: `${submenuPos.top}px` }}
          className="ytq-pop fixed z-[110] w-[176px] max-h-60 overflow-y-auto bg-popover border border-border rounded-xl shadow-2xl p-1.5 space-y-1">
          {otherQueues.map((q) => {
            const palette = getGroupPalette(q.group.color, isDark)
            return (
              <button
                key={q.group.id}
                type="button"
                role="menuitem"
                style={{
                  backgroundColor: palette.pillBg,
                  color: palette.pillText
                }}
                onClick={() => {
                  onMoveToQueue(tab, q.group.id)
                  onClose()
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[12px] font-semibold hover:brightness-95 active:brightness-90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="truncate">
                  {q.group.title || "Unnamed"}
                </span>
                <span className="text-[10.5px] opacity-75 tabular-nums shrink-0">
                  {q.tabs.length}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
