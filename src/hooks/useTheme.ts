import { useEffect, useState } from "react"

import { ThemeMode } from "../lib/settings"

/**
 * Tracks effective light/dark palette and progressively applies live browser
 * theme frame colors where supported (Firefox).
 */
export function useTheme(theme: ThemeMode): boolean {
  const [systemIsDark, setSystemIsDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  )

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = (e: MediaQueryListEvent) => setSystemIsDark(e.matches)
    setSystemIsDark(mq.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    const browserGlobal = (globalThis as any).browser
    if (!browserGlobal?.theme?.getCurrent) return

    const applyBrowserColors = (browserTheme: any) => {
      if (theme !== "system") {
        document.body.style.backgroundColor = ""
        return
      }
      const frame =
        browserTheme?.colors?.frame || browserTheme?.colors?.toolbar
      document.body.style.backgroundColor = frame || ""
    }

    browserGlobal.theme.getCurrent().then(applyBrowserColors).catch(() => {})
    const listener = (updateInfo: any) => applyBrowserColors(updateInfo?.theme)
    browserGlobal.theme.onUpdated?.addListener?.(listener)

    return () => {
      browserGlobal.theme.onUpdated?.removeListener?.(listener)
      document.body.style.backgroundColor = ""
    }
  }, [theme])

  if (theme === "light") return false
  if (theme === "system") return systemIsDark
  return true
}
