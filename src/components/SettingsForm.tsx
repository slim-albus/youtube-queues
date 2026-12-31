import { RotateCcw } from "lucide-react"

import {
  AppSettings,
  ClickBehavior,
  CloseButtonBehavior,
  DuplicateCheckBehavior,
  MiddleClickBehavior,
  NewYoutubeTabLocation,
  TabViewMode,
  ThemeMode
} from "../lib/settings"
import { cn } from "../lib/utils"

interface SettingsFormProps {
  settings: AppSettings
  onChange: (updates: Partial<AppSettings>) => void
  onRestoreDefaults?: () => void
  restored?: boolean
  compact?: boolean
}

interface ToggleRowProps {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onToggle: (next: boolean) => void
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle
}: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onToggle(!checked)}
      className={cn(
        "w-full text-left flex items-center justify-between gap-3 py-2 px-2.5 rounded-lg transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        disabled
          ? "opacity-50 cursor-not-allowed"
          : "hover:bg-surface-hover cursor-pointer"
      )}>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-medium text-foreground leading-snug">
          {label}
        </div>
        {description && (
          <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
            {description}
          </div>
        )}
      </div>

      {/* Exact pill switch geometry: 36x20px container, 2px padding, 16px knob, 16px translate */}
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex shrink-0 items-center w-9 h-5 p-0.5 rounded-full transition-colors duration-150 motion-reduce:transition-none",
          checked
            ? "bg-brand"
            : "bg-secondary ring-1 ring-inset ring-border"
        )}>
        <span
          className={cn(
            "block w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-150 motion-reduce:transition-none",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </span>
    </button>
  )
}

interface SegmentedRowProps<T extends string> {
  label: string
  description?: string
  value: T
  options: { value: T; label: string }[]
  onSelect: (value: T) => void
}

function SegmentedRow<T extends string>({
  label,
  description,
  value,
  options,
  onSelect
}: SegmentedRowProps<T>) {
  return (
    <div className="px-2.5 py-2 space-y-1.5">
      <div>
        <div className="text-[12.5px] font-medium text-foreground leading-snug">
          {label}
        </div>
        {description && (
          <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
            {description}
          </div>
        )}
      </div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex items-center bg-input border border-border rounded-lg p-0.5 gap-0.5">
        {options.map((opt) => {
          const active = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelect(opt.value)}
              className={cn(
                "flex-1 min-w-0 px-2 py-1 rounded-md text-[11px] font-medium truncate transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-surface-active text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}>
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface SectionProps {
  title: string
  children: React.ReactNode
}

function SettingsSection({ title, children }: SectionProps) {
  return (
    <section className="space-y-1.5">
      <h3 className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <div className="bg-card border border-border rounded-xl p-1 divide-y divide-border/50">
        {children}
      </div>
    </section>
  )
}

export function SettingsForm({
  settings,
  onChange,
  onRestoreDefaults,
  restored,
  compact = true
}: SettingsFormProps) {
  const clickOptions: { value: ClickBehavior; label: string }[] = [
    { value: "background", label: "Queue" },
    { value: "new_active", label: "New tab" },
    { value: "same_tab", label: "Same tab" }
  ]

  const middleClickOptions: { value: MiddleClickBehavior; label: string }[] = [
    { value: "background", label: "Queue" },
    { value: "new_active", label: "New tab" },
    { value: "default", label: "Default" }
  ]

  const duplicateOptions: { value: DuplicateCheckBehavior; label: string }[] = [
    { value: "focus_existing", label: "Focus existing" },
    { value: "allow", label: "Allow doubles" }
  ]

  const newTabLocationOptions: {
    value: NewYoutubeTabLocation
    label: string
  }[] = [
    { value: "outside_group", label: "Outside group" },
    { value: "beside_active", label: "Beside active" }
  ]

  const closeOptions: { value: CloseButtonBehavior; label: string }[] = [
    { value: "unload_then_close", label: "Sleep → Close" },
    { value: "close", label: "Close right away" }
  ]

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: "youtube_dark", label: "YT Black" },
    { value: "chrome_dark", label: "Chrome" },
    { value: "light", label: "Light" },
    { value: "system", label: "Auto" }
  ]

  const viewModeOptions: { value: TabViewMode; label: string }[] = [
    { value: "compact", label: "Compact" },
    { value: "detailed", label: "Cards" }
  ]

  return (
    <div className={cn("space-y-4", compact ? "pb-3" : "space-y-6 pb-8")}>
      <SettingsSection title="Appearance">
        <SegmentedRow
          label="Theme"
          description="Chrome doesn't expose theme colors to extensions. Auto tracks OS light/dark mode."
          value={settings.theme}
          options={themeOptions}
          onSelect={(theme) => onChange({ theme })}
        />
        <SegmentedRow
          label="Video row style"
          value={settings.tabViewMode}
          options={viewModeOptions}
          onSelect={(tabViewMode) => onChange({ tabViewMode })}
        />
        <ToggleRow
          label="Watch progress bar"
          description="Shows a subtle red bar on cards indicating how far you've watched."
          checked={settings.showWatchProgress}
          onToggle={(showWatchProgress) => onChange({ showWatchProgress })}
        />
        <ToggleRow
          label="Colored queue pills"
          description="Use Chrome Vertical Tabs pill colors on queue headers."
          checked={settings.showQueueColorTint}
          onToggle={(showQueueColorTint) => onChange({ showQueueColorTint })}
        />
        <ToggleRow
          label="Audio indicator & mute"
          description="Show speaker controls on playing tabs and queues."
          checked={settings.showAudioIndicator}
          onToggle={(showAudioIndicator) => onChange({ showAudioIndicator })}
        />
        <ToggleRow
          label="Sticky queue headers"
          checked={settings.stickyQueueHeaders}
          onToggle={(stickyQueueHeaders) => onChange({ stickyQueueHeaders })}
        />
        <ToggleRow
          label="Scroll top / bottom button"
          checked={settings.showScrollHelperButtons}
          onToggle={(showScrollHelperButtons) =>
            onChange({ showScrollHelperButtons })
          }
        />
      </SettingsSection>

      <SettingsSection title="Playback & Queue Flow">
        <ToggleRow
          label="Resume playback position"
          description="Saves timestamps locally and resumes videos where you left off."
          checked={settings.enableResumePlayback}
          onToggle={(enableResumePlayback) =>
            onChange({ enableResumePlayback })
          }
        />
        <ToggleRow
          label="Auto-advance to next video"
          description="Switches to the next video in the queue when the current one ends."
          checked={settings.autoAdvanceQueue}
          onToggle={(autoAdvanceQueue) => onChange({ autoAdvanceQueue })}
        />
        <ToggleRow
          label="Pause other videos on play"
          description="Automatically pauses other playing YouTube tabs when one starts."
          checked={settings.pauseOtherVideos}
          onToggle={(pauseOtherVideos) => onChange({ pauseOtherVideos })}
        />
      </SettingsSection>

      <SettingsSection title="Quick Actions & Safety">
        <ToggleRow
          label="Undo toast for destructive actions"
          description="Offers an Undo button after closing tabs, deleting queues, or deduplicating."
          checked={settings.enableUndoToast}
          onToggle={(enableUndoToast) => onChange({ enableUndoToast })}
        />
        <ToggleRow
          label="One-click group stray tabs"
          description="Shows a button to group ungrouped YouTube tabs by channel."
          checked={settings.enableGroupStraysButton}
          onToggle={(enableGroupStraysButton) =>
            onChange({ enableGroupStraysButton })
          }
        />
        <ToggleRow
          label="One-click deduplicate button"
          description="Shows a header button to close duplicate video tabs across queues."
          checked={settings.enableDeduplicateButton}
          onToggle={(enableDeduplicateButton) =>
            onChange({ enableDeduplicateButton })
          }
        />
      </SettingsSection>

      <SettingsSection title="Queues & Tab Groups">
        <ToggleRow
          label="Open tab group with queue"
          description="Expanding a queue in the sidebar also expands its group in Chrome."
          checked={settings.openBrowserGroupOnExpand}
          disabled={settings.keepBrowserGroupsCollapsed}
          onToggle={(openBrowserGroupOnExpand) =>
            onChange({ openBrowserGroupOnExpand })
          }
        />
        <ToggleRow
          label="Always keep groups collapsed"
          description="Keeps Chrome's tab strip compact while you browse queues here."
          checked={settings.keepBrowserGroupsCollapsed}
          onToggle={(keepBrowserGroupsCollapsed) =>
            onChange({ keepBrowserGroupsCollapsed })
          }
        />
        <ToggleRow
          label="Open non-YouTube links outside"
          description="Pulls external links opened from a queue tab out of the group."
          checked={settings.openExternalLinksOutsideGroup}
          onToggle={(openExternalLinksOutsideGroup) =>
            onChange({ openExternalLinksOutsideGroup })
          }
        />
        <SegmentedRow
          label="New YouTube tab placement"
          value={settings.newYoutubeTabLocation}
          options={newTabLocationOptions}
          onSelect={(newYoutubeTabLocation) =>
            onChange({ newYoutubeTabLocation })
          }
        />
        <ToggleRow
          label="Auto-scroll while dragging"
          checked={settings.autoScrollOnDrag}
          onToggle={(autoScrollOnDrag) => onChange({ autoScrollOnDrag })}
        />
      </SettingsSection>

      <SettingsSection title="Links & Clicks">
        <SegmentedRow
          label="Left click"
          value={settings.leftClickBehavior}
          options={clickOptions}
          onSelect={(leftClickBehavior) => onChange({ leftClickBehavior })}
        />
        <SegmentedRow
          label="Ctrl / Cmd + click"
          value={settings.ctrlClickBehavior}
          options={clickOptions}
          onSelect={(ctrlClickBehavior) => onChange({ ctrlClickBehavior })}
        />
        <SegmentedRow
          label="Middle click"
          value={settings.middleClickBehavior}
          options={middleClickOptions}
          onSelect={(middleClickBehavior) => onChange({ middleClickBehavior })}
        />
        <SegmentedRow
          label="Duplicate videos"
          value={settings.duplicateCheckBehavior}
          options={duplicateOptions}
          onSelect={(duplicateCheckBehavior) =>
            onChange({ duplicateCheckBehavior })
          }
        />
        <ToggleRow
          label="Queue Mix & Radio videos"
          checked={settings.queueMixVideos}
          onToggle={(queueMixVideos) => onChange({ queueMixVideos })}
        />
        <ToggleRow
          label="Queue channel upload lists"
          checked={settings.queueChannelUploadVideos}
          onToggle={(queueChannelUploadVideos) =>
            onChange({ queueChannelUploadVideos })
          }
        />
        <ToggleRow
          label="Queue playlist sidebar links"
          checked={settings.queuePlaylistSidebarVideos}
          onToggle={(queuePlaylistSidebarVideos) =>
            onChange({ queuePlaylistSidebarVideos })
          }
        />
      </SettingsSection>

      <SettingsSection title="Memory">
        <ToggleRow
          label="Auto-sleep background tabs"
          description="Sleeps queued tabs after title load (10s fallback)."
          checked={settings.autoUnload}
          onToggle={(autoUnload) => onChange({ autoUnload })}
        />
        <div className="px-2.5 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-foreground">
              Max active tabs
            </div>
            <div className="text-[11px] text-muted-foreground">
              Oldest loaded tabs sleep past this limit.
            </div>
          </div>
          <div className="flex items-center gap-1 bg-input border border-border rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              aria-label="Decrease max active tabs"
              onClick={() =>
                onChange({
                  maxActiveTabs: Math.max(1, settings.maxActiveTabs - 1)
                })
              }
              className="w-6 h-6 rounded-md text-foreground hover:bg-surface-active text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              −
            </button>
            <span className="w-7 text-center text-xs font-semibold tabular-nums">
              {settings.maxActiveTabs}
            </span>
            <button
              type="button"
              aria-label="Increase max active tabs"
              onClick={() =>
                onChange({
                  maxActiveTabs: Math.min(50, settings.maxActiveTabs + 1)
                })
              }
              className="w-6 h-6 rounded-md text-foreground hover:bg-surface-active text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              +
            </button>
          </div>
        </div>
        <SegmentedRow
          label="Close button action"
          value={settings.closeButtonBehavior}
          options={closeOptions}
          onSelect={(closeButtonBehavior) => onChange({ closeButtonBehavior })}
        />
      </SettingsSection>

      <SettingsSection title="Experimental">
        <ToggleRow
          label="Hide YouTube Shorts"
          description="Removes Shorts shelves, cards, nav & channel tabs, and redirects /shorts/ links to the normal player."
          checked={settings.hideYoutubeShorts}
          onToggle={(hideYoutubeShorts) => onChange({ hideYoutubeShorts })}
        />
        <ToggleRow
          label="Hide Playables"
          description="Removes Playables shelves, cards, and sidebar links across YouTube."
          checked={settings.hideYoutubePlayables}
          onToggle={(hideYoutubePlayables) =>
            onChange({ hideYoutubePlayables })
          }
        />
        <ToggleRow
          label="Hide promos & distracting shelves"
          description="Removes promo banners, merch/shopping shelves, ad slots, community posts, news & explore clutter."
          checked={settings.hideYoutubeDistractions}
          onToggle={(hideYoutubeDistractions) =>
            onChange({ hideYoutubeDistractions })
          }
        />
        <ToggleRow
          label="Return YouTube Dislike counts"
          description="Shows estimated dislikes from returnyoutubedislikeapi.com (read-only; sends video IDs only)."
          checked={settings.returnYoutubeDislikes}
          onToggle={(returnYoutubeDislikes) =>
            onChange({ returnYoutubeDislikes })
          }
        />
      </SettingsSection>

      {onRestoreDefaults && (
        <button
          type="button"
          onClick={onRestoreDefaults}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-card hover:bg-surface-hover border border-border text-xs font-medium text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>{restored ? "Defaults restored!" : "Restore default settings"}</span>
        </button>
      )}
    </div>
  )
}
