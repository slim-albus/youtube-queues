import { memo } from "react"
import {
  ArrowLeft,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  CopyMinus,
  LayoutList,
  LocateFixed,
  Moon,
  Rows3,
  Search,
  Settings,
  X
} from "lucide-react"

import { TabViewMode } from "../lib/settings"
import { StatusFilter } from "../lib/types"
import { cn } from "../lib/utils"
import { YouTubeIcon } from "./YouTubeIcon"

interface HeaderProps {
  view: "queues" | "settings"
  savedFlash: boolean
  onBackFromSettings: () => void
  onOpenSettings: () => void
  hasQueues: boolean
  hasTabs: boolean
  allCollapsed: boolean
  tabViewMode: TabViewMode
  showDeduplicateButton: boolean
  onJumpToCurrentQueue: () => void
  onToggleViewMode: () => void
  onToggleCollapseAll: () => void
  onUnloadAllOtherTabs: () => void
  onDeduplicateTabs: () => void
  searchOpen: boolean
  setSearchOpen: (open: boolean) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  statusFilter: StatusFilter
  setStatusFilter: (filter: StatusFilter) => void
}

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "asleep", label: "Asleep" },
  { value: "audio", label: "Audio" }
]

export const Header = memo(function Header({
  view,
  savedFlash,
  onBackFromSettings,
  onOpenSettings,
  hasQueues,
  hasTabs,
  allCollapsed,
  tabViewMode,
  showDeduplicateButton,
  onJumpToCurrentQueue,
  onToggleViewMode,
  onToggleCollapseAll,
  onUnloadAllOtherTabs,
  onDeduplicateTabs,
  searchOpen,
  setSearchOpen,
  searchQuery,
  setSearchQuery,
  statusFilter,
  setStatusFilter
}: HeaderProps) {
  const hasActiveFilter = searchQuery.trim().length > 0 || statusFilter !== "all"

  const handleToggleSearch = () => {
    if (searchOpen && hasActiveFilter) {
      setSearchQuery("")
      setStatusFilter("all")
    }
    setSearchOpen(!searchOpen)
  }

  if (view === "settings") {
    return (
      <header className="shrink-0 bg-background px-2.5 py-2 z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackFromSettings}
            aria-label="Back to queues"
            className="p-1.5 -ml-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Back to queues">
            <ArrowLeft size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <h1 className="text-sm font-semibold text-foreground tracking-tight truncate">
            Settings
          </h1>
        </div>

        <span
          aria-live="polite"
          className={cn(
            "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border border-border transition-opacity duration-200",
            savedFlash
              ? "opacity-100 bg-surface-active text-foreground"
              : "opacity-0 pointer-events-none"
          )}>
          <Check size={11} strokeWidth={2.25} aria-hidden="true" />
          Saved
        </span>
      </header>
    )
  }

  const iconBtnClass =
    "text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-surface-hover active:scale-95 transition-all motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

  return (
    <header className="shrink-0 bg-background px-2.5 py-2 z-20">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <YouTubeIcon size={18} className="shrink-0" />
          <h1 className="text-sm font-semibold text-foreground tracking-tight truncate">
            YouTube Queues
          </h1>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {hasQueues && (
            <>
              <button
                type="button"
                onClick={onJumpToCurrentQueue}
                aria-label="Jump to current queue"
                className={iconBtnClass}
                title="Jump to current queue">
                <LocateFixed size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onToggleCollapseAll}
                aria-label={allCollapsed ? "Expand all queues" : "Collapse all queues"}
                className={iconBtnClass}
                title={allCollapsed ? "Expand all queues" : "Collapse all queues"}>
                {allCollapsed ? (
                  <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronsDownUp size={14} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </>
          )}

          {hasTabs && showDeduplicateButton && (
            <button
              type="button"
              onClick={onDeduplicateTabs}
              aria-label="Remove duplicate video tabs"
              className={iconBtnClass}
              title="Remove duplicate video tabs">
              <CopyMinus size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}

          {hasTabs && (
            <button
              type="button"
              onClick={onUnloadAllOtherTabs}
              aria-label="Unload all inactive tabs"
              className={iconBtnClass}
              title="Unload all inactive tabs">
              <Moon size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleViewMode}
            aria-label={
              tabViewMode === "detailed"
                ? "Switch to compact view"
                : "Switch to thumbnail view"
            }
            className={iconBtnClass}
            title={
              tabViewMode === "detailed"
                ? "Compact view"
                : "Thumbnail view"
            }>
            {tabViewMode === "detailed" ? (
              <Rows3 size={14.5} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <LayoutList size={14.5} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleSearch}
            aria-label={
              searchOpen
                ? "Close search and filters"
                : "Search and filter queues"
            }
            aria-expanded={searchOpen}
            className={cn(
              iconBtnClass,
              (searchOpen || hasActiveFilter) &&
                "bg-surface-active text-foreground"
            )}
            title="Search & Filter">
            <Search size={14.5} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className={iconBtnClass}
            title="Settings">
            <Settings size={14.5} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="mt-3 mb-1 space-y-2.5 ytq-slide-down">
          <div className="relative flex items-center">
            <Search
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="absolute left-3 text-muted-foreground pointer-events-none"
            />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  if (searchQuery) {
                    setSearchQuery("")
                  } else {
                    setSearchOpen(false)
                  }
                }
              }}
              placeholder="Search videos or queues..."
              aria-label="Search videos or queues"
              className="w-full bg-card border border-border rounded-xl pl-9 pr-8 py-2 text-[12.5px] text-foreground placeholder:text-muted-foreground/80 outline-none focus:border-foreground/40 focus:bg-input transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search query"
                className="absolute right-2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X size={13} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-1.5 flex-wrap"
            role="group"
            aria-label="Filter videos by status">
            {FILTER_OPTIONS.map((opt) => {
              const isSelected = statusFilter === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  aria-pressed={isSelected}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected
                      ? "bg-foreground text-background"
                      : "bg-secondary text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                  )}>
                  {opt.label}
                </button>
              )
            })}
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setStatusFilter("all")
                }}
                className="ml-auto text-[11.5px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline px-1.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  )
})
