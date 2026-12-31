export type Tab = chrome.tabs.Tab
export type TabGroup = chrome.tabGroups.TabGroup

export interface Queue {
  group: TabGroup
  tabs: Tab[]
}

export interface WindowSummary {
  id: number
  index: number
  isCurrent: boolean
  isFocused: boolean
  queueCount: number
  tabCount: number
}

export type StatusFilter = "all" | "active" | "asleep" | "audio"
