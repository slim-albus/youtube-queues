export type Tab = chrome.tabs.Tab
export type TabGroup = chrome.tabGroups.TabGroup

export interface Queue {
  group: TabGroup
  tabs: Tab[]
}

export type StatusFilter = "all" | "active" | "asleep" | "audio"
