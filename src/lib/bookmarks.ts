import { cleanVideoTitle } from "./utils"

const ROOT_FOLDER_TITLE = "YouTube Queues"

async function getOrCreateRootFolder(): Promise<string> {
  const existing = await chrome.bookmarks.search({ title: ROOT_FOLDER_TITLE })
  const folder = existing.find((node) => !node.url)
  if (folder?.id) return folder.id

  const tree = await chrome.bookmarks.getTree()
  const rootChildren = tree[0]?.children || []
  // Prefer Other Bookmarks (index 1 in Chrome) or fallback to first available root folder
  const parent = rootChildren[1] || rootChildren[0]
  const created = await chrome.bookmarks.create({
    parentId: parent?.id,
    title: ROOT_FOLDER_TITLE
  })
  return created.id
}

export async function bookmarkTab(tab: chrome.tabs.Tab): Promise<boolean> {
  const url = tab.url || tab.pendingUrl
  if (!url) return false

  const parentId = await getOrCreateRootFolder()
  await chrome.bookmarks.create({
    parentId,
    title: cleanVideoTitle(tab.title),
    url
  })
  return true
}

export async function bookmarkQueue(
  group: chrome.tabGroups.TabGroup,
  tabs: chrome.tabs.Tab[]
): Promise<number> {
  const rootId = await getOrCreateRootFolder()
  const folderTitle = group.title || "Unnamed Queue"
  const folder = await chrome.bookmarks.create({
    parentId: rootId,
    title: folderTitle
  })

  let count = 0
  for (const tab of tabs) {
    const url = tab.url || tab.pendingUrl
    if (!url) continue
    await chrome.bookmarks.create({
      parentId: folder.id,
      title: cleanVideoTitle(tab.title),
      url
    })
    count++
  }
  return count
}
