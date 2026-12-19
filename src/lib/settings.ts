export type ClickBehavior = "background" | "new_active" | "same_tab"
export type MiddleClickBehavior = "background" | "new_active" | "default"
export type CloseButtonBehavior = "unload_then_close" | "close"
export type StatsDisplayLocation = "fab" | "header" | "both"
export type DuplicateCheckBehavior = "focus_existing" | "allow"
export type TabViewMode = "compact" | "detailed"
export type ThemeMode = "youtube_dark" | "chrome_dark" | "light" | "system"
export type NewYoutubeTabLocation = "outside_group" | "beside_active"

export interface AppSettings {
  // Video Link Behavior
  leftClickBehavior: ClickBehavior
  ctrlClickBehavior: ClickBehavior
  middleClickBehavior: MiddleClickBehavior
  duplicateCheckBehavior: DuplicateCheckBehavior
  openExternalLinksOutsideGroup: boolean
  newYoutubeTabLocation: NewYoutubeTabLocation
  queueMixVideos: boolean
  queueChannelUploadVideos: boolean
  queuePlaylistSidebarVideos: boolean

  // Memory Management
  maxActiveTabs: number
  autoUnload: boolean
  closeButtonBehavior: CloseButtonBehavior

  // Interface & Appearance
  theme: ThemeMode
  tabViewMode: TabViewMode
  statsDisplayLocation: StatsDisplayLocation
  showAudioIndicator: boolean
  stickyQueueHeaders: boolean
  showScrollHelperButtons: boolean
  showQueueColorTint: boolean
  showActiveQueueColorIndicator: boolean
  autoScrollToActiveTab: boolean
  autoScrollOnDrag: boolean
  openBrowserGroupOnExpand: boolean
  keepBrowserGroupsCollapsed: boolean
}

export const defaultSettings: AppSettings = {
  leftClickBehavior: "background",
  ctrlClickBehavior: "same_tab",
  middleClickBehavior: "background",
  duplicateCheckBehavior: "focus_existing",
  openExternalLinksOutsideGroup: true,
  newYoutubeTabLocation: "outside_group",
  queueMixVideos: true,
  queueChannelUploadVideos: true,
  queuePlaylistSidebarVideos: true,

  maxActiveTabs: 5,
  autoUnload: true,
  closeButtonBehavior: "unload_then_close",

  theme: "youtube_dark",
  tabViewMode: "detailed",
  statsDisplayLocation: "fab",
  showAudioIndicator: true,
  stickyQueueHeaders: true,
  showScrollHelperButtons: true,
  showQueueColorTint: true,
  showActiveQueueColorIndicator: true,
  autoScrollToActiveTab: true,
  autoScrollOnDrag: true,
  openBrowserGroupOnExpand: true,
  keepBrowserGroupsCollapsed: false
}

export async function getSettings(): Promise<AppSettings> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(defaultSettings, (items) => {
      resolve({ ...defaultSettings, ...(items as Partial<AppSettings>) })
    })
  })
}

export async function updateSettings(
  updates: Partial<AppSettings>
): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.set(updates, () => {
      resolve()
    })
  })
}

export function applyThemeClass(theme: ThemeMode | string): void {
  const root = document.documentElement
  root.classList.remove(
    "dark",
    "light",
    "theme-youtube-dark",
    "theme-chrome-dark"
  )
  if (theme === "youtube_dark") {
    root.classList.add("theme-youtube-dark")
  } else if (theme === "chrome_dark" || theme === "dark") {
    root.classList.add("theme-chrome-dark")
  } else if (theme === "light") {
    root.classList.add("light")
  }
  // When "system", CSS @media (prefers-color-scheme: dark) controls variables
}
