import { useEffect, useRef, RefObject } from "react"

interface UseAutoScrollOptions {
  scrollContainerRef: RefObject<HTMLElement>
  isDragging: boolean
  enabled: boolean
  onDragEndGlobal: () => void
}

/**
 * Smooth edge-proximity auto-scroll that only runs requestAnimationFrame
 * while an item is actively being dragged.
 */
export function useAutoScroll({
  scrollContainerRef,
  isDragging,
  enabled,
  onDragEndGlobal
}: UseAutoScrollOptions) {
  const speedRef = useRef<number>(0)

  const resetAutoScroll = () => {
    speedRef.current = 0
  }

  useEffect(() => {
    if (!isDragging) {
      speedRef.current = 0
      return
    }

    let animFrameId: number | null = null

    const scrollStep = () => {
      if (speedRef.current !== 0 && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop += speedRef.current
      }
      animFrameId = requestAnimationFrame(scrollStep)
    }

    animFrameId = requestAnimationFrame(scrollStep)

    const onDragOverContainer = (e: DragEvent) => {
      if (!enabled || !scrollContainerRef.current) {
        speedRef.current = 0
        return
      }
      e.preventDefault()

      const rect = scrollContainerRef.current.getBoundingClientRect()
      const edgeThreshold = 72
      const relY = e.clientY - rect.top

      if (relY < edgeThreshold) {
        const factor = (edgeThreshold - Math.max(0, relY)) / edgeThreshold
        speedRef.current = -Math.max(4, Math.round(factor * 16))
      } else if (relY > rect.height - edgeThreshold) {
        const factor =
          (Math.min(rect.height, relY) - (rect.height - edgeThreshold)) /
          edgeThreshold
        speedRef.current = Math.max(4, Math.round(factor * 16))
      } else {
        speedRef.current = 0
      }
    }

    const handleEnd = () => {
      speedRef.current = 0
      onDragEndGlobal()
    }

    window.addEventListener("dragover", onDragOverContainer)
    window.addEventListener("dragend", handleEnd)
    window.addEventListener("drop", handleEnd)

    return () => {
      speedRef.current = 0
      if (animFrameId !== null) cancelAnimationFrame(animFrameId)
      window.removeEventListener("dragover", onDragOverContainer)
      window.removeEventListener("dragend", handleEnd)
      window.removeEventListener("drop", handleEnd)
    }
  }, [isDragging, enabled, scrollContainerRef, onDragEndGlobal])

  return { resetAutoScroll }
}
