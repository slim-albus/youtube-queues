import { RefObject, useCallback, useEffect, useRef, useState } from "react"

import { Queue, Tab } from "../lib/types"

export type TabDropTarget =
  | { kind: "tab"; tabId: number; groupId: number; position: "before" | "after" }
  | { kind: "queue-header"; groupId: number }
  | { kind: "ungroup" }

export interface QueueDropTarget {
  groupId: number
  position: "before" | "after"
}

export interface ActiveDragState {
  kind: "tab" | "queue"
  tab?: Tab
  queue?: Queue
  startRect: { left: number; top: number; width: number; height: number }
  deltaY: number
  deltaX: number
  tabTarget: TabDropTarget | null
  queueTarget: QueueDropTarget | null
}

interface SnapshotSlot {
  id: number
  groupId: number
  kind: "tab" | "queue-header" | "queue"
  top: number
  bottom: number
  midY: number
}

interface PendingDrag {
  kind: "tab" | "queue"
  tab?: Tab
  queue?: Queue
  startX: number
  startY: number
  lastClientY: number
  startRect: { left: number; top: number; width: number; height: number }
  started: boolean
  slots: SnapshotSlot[]
  ungroupRect: { top: number; bottom: number } | null
}

interface UsePointerDragOptions {
  scrollContainerRef: RefObject<HTMLElement>
  autoScrollEnabled: boolean
  onCommitTabDrop: (tab: Tab, target: TabDropTarget) => void
  onCommitQueueDrop: (queue: Queue, target: QueueDropTarget) => void
}

const DRAG_THRESHOLD_PX = 6

export function usePointerDrag({
  scrollContainerRef,
  autoScrollEnabled,
  onCommitTabDrop,
  onCommitQueueDrop
}: UsePointerDragOptions) {
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null)
  const pendingRef = useRef<PendingDrag | null>(null)
  const justDraggedRef = useRef(false)
  const onCommitTabRef = useRef(onCommitTabDrop)
  const onCommitQueueRef = useRef(onCommitQueueDrop)
  const autoScrollEnabledRef = useRef(autoScrollEnabled)

  useEffect(() => {
    onCommitTabRef.current = onCommitTabDrop
  }, [onCommitTabDrop])

  useEffect(() => {
    onCommitQueueRef.current = onCommitQueueDrop
  }, [onCommitQueueDrop])

  useEffect(() => {
    autoScrollEnabledRef.current = autoScrollEnabled
  }, [autoScrollEnabled])

  const shouldSuppressClick = useCallback(() => justDraggedRef.current, [])

  const computeHitTarget = useCallback(
    (
      pending: PendingDrag,
      clientY: number
    ): {
      tabTarget: TabDropTarget | null
      queueTarget: QueueDropTarget | null
    } => {
      const container = scrollContainerRef.current
      if (!container) return { tabTarget: null, queueTarget: null }
      const cRect = container.getBoundingClientRect()
      const contentY = clientY - cRect.top + container.scrollTop

      if (pending.kind === "queue") {
        const qSlots = pending.slots
        if (qSlots.length === 0) return { tabTarget: null, queueTarget: null }
        for (const slot of qSlots) {
          if (contentY < slot.midY) {
            return {
              tabTarget: null,
              queueTarget: { groupId: slot.id, position: "before" }
            }
          }
        }
        const last = qSlots[qSlots.length - 1]
        return {
          tabTarget: null,
          queueTarget: { groupId: last.id, position: "after" }
        }
      }

      // Tab dragging: check collapsed queue header pill directly first
      for (const slot of pending.slots) {
        if (
          slot.kind === "queue-header" &&
          contentY >= slot.top &&
          contentY <= slot.bottom
        ) {
          return {
            tabTarget: { kind: "queue-header", groupId: slot.groupId },
            queueTarget: null
          }
        }
      }

      // Check tab slots
      const tabSlots = pending.slots.filter((s) => s.kind === "tab")
      for (const slot of tabSlots) {
        if (contentY < slot.midY) {
          return {
            tabTarget: {
              kind: "tab",
              tabId: slot.id,
              groupId: slot.groupId,
              position: "before"
            },
            queueTarget: null
          }
        }
      }

      // Below all tabs: ungroup zone if dragging a grouped tab
      if (
        pending.tab &&
        pending.tab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE &&
        pending.ungroupRect &&
        contentY >= pending.ungroupRect.top - 16
      ) {
        return { tabTarget: { kind: "ungroup" }, queueTarget: null }
      }

      if (tabSlots.length > 0) {
        const last = tabSlots[tabSlots.length - 1]
        return {
          tabTarget: {
            kind: "tab",
            tabId: last.id,
            groupId: last.groupId,
            position: "after"
          },
          queueTarget: null
        }
      }

      return { tabTarget: null, queueTarget: null }
    },
    [scrollContainerRef]
  )

  const captureSlots = useCallback(
    (pending: PendingDrag) => {
      const container = scrollContainerRef.current
      if (!container) return
      const cRect = container.getBoundingClientRect()
      const scrollTop = container.scrollTop
      const removedTop = pending.startRect.top - cRect.top + scrollTop
      const removedHeight = pending.startRect.height

      const adjustTop = (val: number) =>
        val > removedTop + 1 ? val - removedHeight : val

      const slots: SnapshotSlot[] = []

      if (pending.kind === "queue") {
        const draggedId = pending.queue?.group.id
        const sections = container.querySelectorAll<HTMLElement>(
          "[data-drag-queue-id]"
        )
        sections.forEach((el) => {
          const id = Number(el.dataset.dragQueueId)
          if (!id || id === draggedId) return
          const r = el.getBoundingClientRect()
          const top = adjustTop(r.top - cRect.top + scrollTop)
          const bottom = top + r.height
          slots.push({
            id,
            groupId: id,
            kind: "queue",
            top,
            bottom,
            midY: top + r.height / 2
          })
        })
        slots.sort((a, b) => a.top - b.top)
        pending.slots = slots
        pending.ungroupRect = null
        return
      }

      const draggedTabId = pending.tab?.id
      const headerEls = container.querySelectorAll<HTMLElement>(
        "[data-drag-queue-header]"
      )
      headerEls.forEach((el) => {
        const groupId = Number(el.dataset.dragQueueHeader)
        if (!groupId) return
        const r = el.getBoundingClientRect()
        const top = adjustTop(r.top - cRect.top + scrollTop)
        slots.push({
          id: groupId,
          groupId,
          kind: "queue-header",
          top,
          bottom: top + r.height,
          midY: top + r.height / 2
        })
      })

      const tabEls =
        container.querySelectorAll<HTMLElement>("[data-drag-tab-id]")
      tabEls.forEach((el) => {
        const id = Number(el.dataset.dragTabId)
        const groupId = Number(el.dataset.dragTabGroupId)
        if (!id || id === draggedTabId) return
        const r = el.getBoundingClientRect()
        const top = adjustTop(r.top - cRect.top + scrollTop)
        slots.push({
          id,
          groupId: Number.isNaN(groupId)
            ? chrome.tabGroups.TAB_GROUP_ID_NONE
            : groupId,
          kind: "tab",
          top,
          bottom: top + r.height,
          midY: top + r.height / 2
        })
      })

      slots.sort((a, b) => a.top - b.top)
      pending.slots = slots

      const ungroupEl = container.querySelector<HTMLElement>(
        "[data-drag-ungroup-zone]"
      )
      if (ungroupEl) {
        const r = ungroupEl.getBoundingClientRect()
        const top = adjustTop(r.top - cRect.top + scrollTop)
        pending.ungroupRect = { top, bottom: top + r.height }
      } else {
        pending.ungroupRect = null
      }
    },
    [scrollContainerRef]
  )

  const beginDragListeners = useCallback(
    (initialPending: PendingDrag) => {
      pendingRef.current = initialPending
      let rafId: number | null = null

      const finish = (commit: boolean) => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId)
          rafId = null
        }
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("keydown", onKeyDown)
        document.body.style.userSelect = ""
        document.body.style.cursor = ""

        const pending = pendingRef.current
        pendingRef.current = null

        if (pending?.started) {
          justDraggedRef.current = true
          setTimeout(() => {
            justDraggedRef.current = false
          }, 0)

          if (commit) {
            const { tabTarget, queueTarget } = computeHitTarget(
              pending,
              pending.lastClientY
            )
            if (pending.kind === "tab" && pending.tab && tabTarget) {
              onCommitTabRef.current(pending.tab, tabTarget)
            } else if (
              pending.kind === "queue" &&
              pending.queue &&
              queueTarget
            ) {
              onCommitQueueRef.current(pending.queue, queueTarget)
            }
          }
        }
        setActiveDrag(null)
      }

      const startAutoScrollLoop = () => {
        if (rafId !== null) return
        const tick = () => {
          const pending = pendingRef.current
          const container = scrollContainerRef.current
          if (!pending || !pending.started || !container) {
            rafId = null
            return
          }

          if (autoScrollEnabledRef.current) {
            const rect = container.getBoundingClientRect()
            const edge = 68
            const relY = pending.lastClientY - rect.top
            let speed = 0
            if (relY < edge) {
              const factor = (edge - Math.max(0, relY)) / edge
              speed = -Math.max(3, Math.round(factor * 14))
            } else if (relY > rect.height - edge) {
              const factor =
                (Math.min(rect.height, relY) - (rect.height - edge)) / edge
              speed = Math.max(3, Math.round(factor * 14))
            }

            if (speed !== 0) {
              const prevTop = container.scrollTop
              container.scrollTop += speed
              if (container.scrollTop !== prevTop) {
                const { tabTarget, queueTarget } = computeHitTarget(
                  pending,
                  pending.lastClientY
                )
                setActiveDrag((prev) =>
                  prev ? { ...prev, tabTarget, queueTarget } : prev
                )
              }
            }
          }

          rafId = requestAnimationFrame(tick)
        }
        rafId = requestAnimationFrame(tick)
      }

      const onMove = (e: PointerEvent) => {
        const pending = pendingRef.current
        if (!pending) return

        const dx = e.clientX - pending.startX
        const dy = e.clientY - pending.startY
        pending.lastClientY = e.clientY

        if (!pending.started) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          pending.started = true
          window.getSelection()?.removeAllRanges()
          document.body.style.userSelect = "none"
          document.body.style.cursor = "grabbing"
          captureSlots(pending)
          startAutoScrollLoop()
        }

        e.preventDefault()
        const { tabTarget, queueTarget } = computeHitTarget(pending, e.clientY)
        setActiveDrag({
          kind: pending.kind,
          tab: pending.tab,
          queue: pending.queue,
          startRect: pending.startRect,
          deltaX: dx,
          deltaY: dy,
          tabTarget,
          queueTarget
        })
      }

      const onUp = () => finish(true)
      const onCancel = () => finish(false)
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") finish(false)
      }

      window.addEventListener("pointermove", onMove, { passive: false })
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onCancel)
      window.addEventListener("keydown", onKeyDown)
    },
    [captureSlots, computeHitTarget, scrollContainerRef]
  )

  const startTabDrag = useCallback(
    (e: React.PointerEvent, tab: Tab) => {
      if (e.button !== 0) return
      if ((e.target as HTMLElement).closest("button, input, a")) return
      const el = e.currentTarget as HTMLElement
      const r = el.getBoundingClientRect()
      beginDragListeners({
        kind: "tab",
        tab,
        startX: e.clientX,
        startY: e.clientY,
        lastClientY: e.clientY,
        startRect: { left: r.left, top: r.top, width: r.width, height: r.height },
        started: false,
        slots: [],
        ungroupRect: null
      })
    },
    [beginDragListeners]
  )

  const startQueueDrag = useCallback(
    (e: React.PointerEvent, queue: Queue) => {
      if (e.button !== 0) return
      if ((e.target as HTMLElement).closest("button, input, a")) return
      const el = e.currentTarget as HTMLElement
      const section = el.closest<HTMLElement>("[data-drag-queue-id]")
      const r = (section || el).getBoundingClientRect()
      beginDragListeners({
        kind: "queue",
        queue,
        startX: e.clientX,
        startY: e.clientY,
        lastClientY: e.clientY,
        startRect: { left: r.left, top: r.top, width: r.width, height: r.height },
        started: false,
        slots: [],
        ungroupRect: null
      })
    },
    [beginDragListeners]
  )

  return {
    activeDrag,
    startTabDrag,
    startQueueDrag,
    shouldSuppressClick
  }
}
