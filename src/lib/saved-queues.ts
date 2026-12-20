import { cleanVideoTitle, extractVideoId } from "./utils"

export interface SavedQueueItem {
  title: string
  url: string
  videoId: string | null
}

export interface SavedQueue {
  id: string
  title: string
  color: chrome.tabGroups.ColorEnum
  savedAt: number
  items: SavedQueueItem[]
}

const STORAGE_KEY = "savedQueues"

export async function getSavedQueues(): Promise<SavedQueue[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get({ [STORAGE_KEY]: [] }, (result) => {
      const queues = result[STORAGE_KEY]
      resolve(Array.isArray(queues) ? (queues as SavedQueue[]) : [])
    })
  })
}

async function setSavedQueues(queues: SavedQueue[]): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: queues }, () => {
      resolve()
    })
  })
}

export async function saveQueueToStorage(
  group: chrome.tabGroups.TabGroup,
  tabs: chrome.tabs.Tab[]
): Promise<SavedQueue> {
  const existing = await getSavedQueues()
  const items: SavedQueueItem[] = tabs
    .map((tab) => {
      const url = tab.url || tab.pendingUrl || ""
      if (!url) return null
      return {
        title: cleanVideoTitle(tab.title),
        url,
        videoId: extractVideoId(url)
      }
    })
    .filter((item): item is SavedQueueItem => item !== null)

  const newQueue: SavedQueue = {
    id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: group.title || "Unnamed Queue",
    color: group.color || "grey",
    savedAt: Date.now(),
    items
  }

  await setSavedQueues([newQueue, ...existing])
  return newQueue
}

export async function deleteSavedQueue(id: string): Promise<SavedQueue[]> {
  const existing = await getSavedQueues()
  const next = existing.filter((q) => q.id !== id)
  await setSavedQueues(next)
  return next
}

export function exportQueueAsMarkdown(queue: SavedQueue): string {
  const header = `## ${queue.title} (${queue.items.length} videos)\n`
  const lines = queue.items.map(
    (item, idx) => `${idx + 1}. [${item.title}](${item.url})`
  )
  return `${header}\n${lines.join("\n")}\n`
}
