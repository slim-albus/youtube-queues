import { ArrowLeft, Check, Search, Settings, X } from "lucide-react"

import { StatsDisplayLocation } from "../lib/settings"
import { cn } from "../lib/utils"

export type StatusFilter = "all" | "active" | "asleep" | "audio"

interface HeaderProps {
  view: "queues" | "settings"
  savedFlash: boolean
  onBackFromSettings: () => void
  onOpenSettings: () => void
  totalTabs: number
  loadedTabs: number
  statsDisplayLocation: StatsDisplayLocation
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

export function Header({
  view,
  savedFlash,
  onBackFromSettings,
  onOpenSettings,
  totalTabs,
  loadedTabs,
  statsDisplayLocation,
  searchOpen,
  setSearchOpen,
  searchQuery,
  setSearchQuery,
  statusFilter,
  setStatusFilter
}: HeaderProps) {
  const showStatsInHeader =
    statsDisplayLocation === "header" || statsDisplayLocation === "both"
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
      <header className="shrink-0 bg-background border-b border-border px-2.5 py-2 z-20 flex items-center justify-between gap-2">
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
            "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full transition-opacity duration-200",
            savedFlash
              ? "opacity-100 bg-emerald-500/15 text-emerald-500 dark:text-emerald-400"
              : "opacity-0 pointer-events-none"
          )}>
          <Check size={11} strokeWidth={2.25} aria-hidden="true" />
          Saved
        </span>
      </header>
    )
  }

  return (
    <header className="shrink-0 bg-background border-b border-border px-2.5 py-2 z-20">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="text-brand shrink-0">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>

          {showStatsInHeader ? (
            <div className="flex items-baseline gap-1.5 min-w-0 tabular-nums">
              <h1 className="text-sm font-semibold text-foreground truncate">
                {totalTabs} videos
              </h1>
              <span className="text-xs font-medium text-emerald-500 dark:text-emerald-400">
                {loadedTabs} active
              </span>
            </div>
          ) : (
            <h1 className="text-sm font-semibold text-foreground tracking-tight truncate">
              YouTube Queues
            </h1>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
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
              "p-1.5 rounded-lg transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              searchOpen || hasActiveFilter
                ? "bg-surface-active text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-surface-hover"
            )}
            title="Search & Filter">
            <Search size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-surface-hover transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Settings">
            <Settings size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="mt-2 space-y-1.5">
          <div className="relative flex items-center">
            <Search
              size={13}
              strokeWidth={1.75}
              aria-hidden="true"
              className="absolute left-2.5 text-muted-foreground pointer-events-none"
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
              placeholder="Filter videos by title..."
              aria-label="Filter videos by title"
              className="w-full bg-input border border-border rounded-lg pl-7 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search query"
                className="absolute right-1.5 p-0.5 rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X size={12} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-1 flex-wrap"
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
                    "px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
                className="ml-auto text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
