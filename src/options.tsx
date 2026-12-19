import { useEffect, useState } from "react"
import { AlertCircle, Check, RotateCcw, Save, Settings } from "lucide-react"

import "./style.css"

import {
  applyThemeClass,
  AppSettings,
  ClickBehavior,
  CloseButtonBehavior,
  defaultSettings,
  DuplicateCheckBehavior,
  getSettings,
  MiddleClickBehavior,
  StatsDisplayLocation,
  TabViewMode,
  ThemeMode,
  updateSettings
} from "./lib/settings"

interface ToggleRowProps {
  id: string
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange
}: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col">
        <label htmlFor={id} className="font-medium text-sm text-foreground cursor-pointer">
          {label}
        </label>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>
      <label className="relative inline-flex items-center cursor-pointer shrink-0">
        <input
          id={id}
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="w-10 h-5 bg-input border border-border rounded-full peer peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-foreground/90 after:rounded-full after:h-4 after:w-4 after:transition-all motion-reduce:after:transition-none peer-checked:bg-brand peer-checked:border-brand" />
      </label>
    </div>
  )
}

function Options() {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [originalSettings, setOriginalSettings] =
    useState<AppSettings>(defaultSettings)
  const [saved, setSaved] = useState(false)
  const [restored, setRestored] = useState(false)

  useEffect(() => {
    getSettings().then((items) => {
      setSettings(items)
      setOriginalSettings(items)
      applyThemeClass(items.theme)
    })
  }, [])

  // Preview theme changes live
  useEffect(() => {
    applyThemeClass(settings.theme)
  }, [settings.theme])

  const isDirty = JSON.stringify(settings) !== JSON.stringify(originalSettings)

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isDirty])

  const handleSave = async () => {
    await updateSettings(settings)
    setOriginalSettings(settings)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleRestoreDefaults = async () => {
    setSettings(defaultSettings)
    await updateSettings(defaultSettings)
    setOriginalSettings(defaultSettings)
    setRestored(true)
    setTimeout(() => setRestored(false), 2000)
  }

  const ClickOptions: { value: ClickBehavior; label: string }[] = [
    { value: "background", label: "Open in Background (Queue it)" },
    { value: "new_active", label: "Open in New Tab & Switch to it" },
    { value: "same_tab", label: "Open in Current Tab (Default YouTube)" }
  ]

  const MiddleClickOptions: { value: MiddleClickBehavior; label: string }[] = [
    { value: "background", label: "Open in Background (Queue it)" },
    { value: "new_active", label: "Open in New Tab & Switch to it" },
    { value: "default", label: "Default browser behavior" }
  ]

  const CloseOptions: { value: CloseButtonBehavior; label: string }[] = [
    {
      value: "unload_then_close",
      label: "First click sleeps (if loaded), second click closes"
    },
    { value: "close", label: "Always close immediately on click" }
  ]

  const StatsOptions: { value: StatsDisplayLocation; label: string }[] = [
    { value: "fab", label: "In Bottom Bar (Clean Header)" },
    { value: "header", label: "In Top Header" },
    { value: "both", label: "In Both Header & Bottom Bar" }
  ]

  const DuplicateOptions: { value: DuplicateCheckBehavior; label: string }[] = [
    {
      value: "focus_existing",
      label: "Switch to existing tab (Prevent duplicates & save RAM)"
    },
    { value: "allow", label: "Open anyway (Allow duplicates)" }
  ]

  const ThemeOptions: { value: ThemeMode; label: string }[] = [
    { value: "system", label: "Auto-match Chrome dark/light mode" },
    { value: "dark", label: "Dark (Chrome Vertical Tabs)" },
    { value: "light", label: "Light (Chrome Light)" }
  ]

  const ViewModeOptions: { value: TabViewMode; label: string }[] = [
    { value: "compact", label: "Compact rows (More videos visible)" },
    { value: "detailed", label: "Detailed cards (16:9 thumbnails & status)" }
  ]

  const selectClass =
    "bg-input border border-border rounded-lg p-2.5 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-sm"

  return (
    <div className="min-h-screen bg-background text-foreground p-8 font-sans">
      <div className="max-w-2xl mx-auto pb-16">
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Settings className="text-brand" size={26} strokeWidth={1.75} aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight">
              YouTube Queues Settings
            </h1>
          </div>
          {isDirty && (
            <div className="flex items-center gap-1.5 text-xs text-amber-500 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full">
              <AlertCircle size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Unsaved changes</span>
            </div>
          )}
        </div>

        <div className="space-y-8">
          {/* Section 1: Video Link Behavior */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Video Link Behavior
              </h2>
              <p className="text-sm text-muted-foreground">
                Control how clicks on YouTube video thumbnails and playlist links
                are routed.
              </p>
            </div>

            <div className="bg-card p-5 rounded-xl border border-border space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="leftClick" className="font-medium text-sm">
                  Normal Click (Left Click)
                </label>
                <select
                  id="leftClick"
                  className={selectClass}
                  value={settings.leftClickBehavior}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      leftClickBehavior: e.target.value as ClickBehavior
                    })
                  }>
                  {ClickOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="ctrlClick" className="font-medium text-sm">
                  Ctrl + Click / Cmd + Click
                </label>
                <select
                  id="ctrlClick"
                  className={selectClass}
                  value={settings.ctrlClickBehavior}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      ctrlClickBehavior: e.target.value as ClickBehavior
                    })
                  }>
                  {ClickOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="middleClick" className="font-medium text-sm">
                  Middle Click
                </label>
                <select
                  id="middleClick"
                  className={selectClass}
                  value={settings.middleClickBehavior}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      middleClickBehavior: e.target.value as MiddleClickBehavior
                    })
                  }>
                  {MiddleClickOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="duplicateCheck" className="font-medium text-sm">
                  Duplicate Video Check
                </label>
                <select
                  id="duplicateCheck"
                  className={selectClass}
                  value={settings.duplicateCheckBehavior}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      duplicateCheckBehavior: e.target
                        .value as DuplicateCheckBehavior
                    })
                  }>
                  {DuplicateOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-border/70 space-y-4">
                <ToggleRow
                  id="queueMix"
                  label="Queue YouTube Mix & Radio Videos"
                  description="Queue auto-generated Mixes instead of replacing the current tab."
                  checked={settings.queueMixVideos}
                  onChange={(checked) =>
                    setSettings({ ...settings, queueMixVideos: checked })
                  }
                />
                <ToggleRow
                  id="queueChannel"
                  label="Queue Videos from Same Channel"
                  description="Queue channel upload list videos instead of opening in the current tab."
                  checked={settings.queueChannelUploadVideos}
                  onChange={(checked) =>
                    setSettings({
                      ...settings,
                      queueChannelUploadVideos: checked
                    })
                  }
                />
                <ToggleRow
                  id="queuePlaylist"
                  label="Queue Videos from Playlist Sidebar"
                  description="Clicking video cards in YouTube's playlist sidebar queues them in the background."
                  checked={settings.queuePlaylistSidebarVideos}
                  onChange={(checked) =>
                    setSettings({
                      ...settings,
                      queuePlaylistSidebarVideos: checked
                    })
                  }
                />
              </div>
            </div>
          </section>

          {/* Section 2: Memory Management */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Memory Management
              </h2>
              <p className="text-sm text-muted-foreground">
                Tune background tab sleeping and single-click tab unload
                behavior.
              </p>
            </div>

            <div className="bg-card p-5 rounded-xl border border-border space-y-5">
              <ToggleRow
                id="autoUnload"
                label="Instant Background Sleep"
                description="Put background tabs to sleep once their title loads (with a 10s fallback)."
                checked={settings.autoUnload}
                onChange={(checked) =>
                  setSettings({ ...settings, autoUnload: checked })
                }
              />

              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <label htmlFor="maxActiveTabs" className="font-medium text-sm">
                    Max Active Tabs Limit
                  </label>
                  <span className="text-xs text-muted-foreground">
                    Oldest loaded YouTube tabs are automatically put to sleep
                    beyond this limit.
                  </span>
                </div>
                <input
                  id="maxActiveTabs"
                  type="number"
                  min={1}
                  max={50}
                  className="bg-input border border-border rounded-lg p-2 w-20 text-center text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-sm"
                  value={settings.maxActiveTabs}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxActiveTabs: Math.max(
                        1,
                        Math.min(50, parseInt(e.target.value, 10) || 5)
                      )
                    })
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5 pt-3 border-t border-border/70">
                <label htmlFor="closeBehavior" className="font-medium text-sm">
                  Tab Sleep / Close Button Behavior
                </label>
                <select
                  id="closeBehavior"
                  className={selectClass}
                  value={settings.closeButtonBehavior}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      closeButtonBehavior: e.target.value as CloseButtonBehavior
                    })
                  }>
                  {CloseOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Section 3: Interface & Appearance */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Interface & Appearance
              </h2>
              <p className="text-sm text-muted-foreground">
                Match your browser frame, switch card density, and tune sidebar
                visuals.
              </p>
            </div>

            <div className="bg-card p-5 rounded-xl border border-border space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="theme" className="font-medium text-sm">
                    Theme
                  </label>
                  <select
                    id="theme"
                    className={selectClass}
                    value={settings.theme}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        theme: e.target.value as ThemeMode
                      })
                    }>
                    {ThemeOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="viewMode" className="font-medium text-sm">
                    Video Row Density
                  </label>
                  <select
                    id="viewMode"
                    className={selectClass}
                    value={settings.tabViewMode}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tabViewMode: e.target.value as TabViewMode
                      })
                    }>
                    {ViewModeOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="statsLocation" className="font-medium text-sm">
                  Stats & RAM Display Location
                </label>
                <select
                  id="statsLocation"
                  className={selectClass}
                  value={settings.statsDisplayLocation}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      statsDisplayLocation: e.target
                        .value as StatsDisplayLocation
                    })
                  }>
                  {StatsOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-border/70 space-y-4">
                <ToggleRow
                  id="queueColorTint"
                  label="Colored Queue Pill Headers"
                  description="Use solid Chrome Vertical Tabs pill colors for queue headers."
                  checked={settings.showQueueColorTint}
                  onChange={(checked) =>
                    setSettings({ ...settings, showQueueColorTint: checked })
                  }
                />
                <ToggleRow
                  id="activeQueueColor"
                  label="Queue-Colored Active Indicator"
                  description="Use the queue's color for loaded/active tab indicators."
                  checked={settings.showActiveQueueColorIndicator}
                  onChange={(checked) =>
                    setSettings({
                      ...settings,
                      showActiveQueueColorIndicator: checked
                    })
                  }
                />
                <ToggleRow
                  id="audioIndicator"
                  label="Audio Playing Indicator & 1-Click Mute"
                  description="Display speaker controls on playing tabs and queues."
                  checked={settings.showAudioIndicator}
                  onChange={(checked) =>
                    setSettings({ ...settings, showAudioIndicator: checked })
                  }
                />
                <ToggleRow
                  id="stickyHeaders"
                  label="Sticky Queue Headers"
                  description="Pin queue titles to the top while scrolling through long queues."
                  checked={settings.stickyQueueHeaders}
                  onChange={(checked) =>
                    setSettings({ ...settings, stickyQueueHeaders: checked })
                  }
                />
                <ToggleRow
                  id="scrollHelper"
                  label="Contextual Scroll Button"
                  description="Show a compact scroll-to-top / bottom button in the bottom bar."
                  checked={settings.showScrollHelperButtons}
                  onChange={(checked) =>
                    setSettings({
                      ...settings,
                      showScrollHelperButtons: checked
                    })
                  }
                />
              </div>
            </div>
          </section>

          {/* Section 4: Navigation & Tab Groups */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Navigation & Tab Groups
              </h2>
              <p className="text-sm text-muted-foreground">
                Manage auto-scrolling behaviors and browser tab group
                synchronization.
              </p>
            </div>

            <div className="bg-card p-5 rounded-xl border border-border space-y-4">
              <ToggleRow
                id="autoScrollDrag"
                label="Auto-Scroll on Drag"
                description="Smoothly scroll the list when dragging tabs near the top or bottom edge."
                checked={settings.autoScrollOnDrag}
                onChange={(checked) =>
                  setSettings({ ...settings, autoScrollOnDrag: checked })
                }
              />
              <ToggleRow
                id="keepCollapsed"
                label="Keep Browser Tab Groups Collapsed"
                description="Keep Chrome's top tab strip groups collapsed while browsing queues in the sidebar."
                checked={settings.keepBrowserGroupsCollapsed}
                onChange={(checked) =>
                  setSettings({
                    ...settings,
                    keepBrowserGroupsCollapsed: checked
                  })
                }
              />
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="mt-10 flex items-center justify-between pt-6 border-t border-border">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="flex items-center gap-2 bg-card hover:bg-surface-hover text-muted-foreground hover:text-foreground font-medium py-2.5 px-5 rounded-full transition-colors border border-border active:scale-95 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
            {restored ? "Defaults Restored!" : "Restore Defaults"}
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-2 bg-primary hover:opacity-90 text-primary-foreground font-semibold py-2.5 px-6 rounded-full transition-all active:scale-95 shadow-sm text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {saved ? (
              <Check size={16} strokeWidth={2} className="text-emerald-500" aria-hidden="true" />
            ) : (
              <Save size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
            {saved ? "Saved!" : "Save Settings"}
          </button>
        </div>
      </div>
    </div>
  )
}

export default Options
