import { useCallback, useEffect, useRef, useState } from "react"

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastState {
  message: string
  action?: ToastAction
}

export function useToast(durationMs = 2400) {
  const [toast, setToast] = useState<ToastState | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setToast(null)
  }, [])

  const showToast = useCallback(
    (message: string, action?: ToastAction, customDurationMs?: number) => {
      setToast({ message, action })
      if (timerRef.current) clearTimeout(timerRef.current)
      const ms = customDurationMs ?? (action ? 5000 : durationMs)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        setToast(null)
      }, ms)
    },
    [durationMs]
  )

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return { toast, showToast, dismissToast }
}
