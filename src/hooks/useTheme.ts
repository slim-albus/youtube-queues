import { useEffect, useState } from "react"

import { ThemeMode } from "../lib/settings"

interface FirefoxTheme {
  colors?: {
    frame?: string
    toolbar?: string
  }
}

interface FirefoxThemeEvent {
  addListener?: (cb: (info: { theme?: FirefoxTheme }) => void) => void
  removeListener?: (cb: (info: { theme?: FirefoxTheme }) => void) => void
}

interface FirefoxBrowserGlobal {
  theme?: {
    getCurrent?: () => Promise<FirefoxTheme>
    onUpdated?: FirefoxThemeEvent
  }
}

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
    const browserTheme = (
      globalThis as unknown as { browser?: FirefoxBrowserGlobal }
    ).browser?.theme
    if (!browserTheme?.getCurrent) return

    const applyBrowserColors = (current?: FirefoxTheme) => {
      if (theme !== "system") {
        document.body.style.backgroundColor = ""
        return
      }
      document.body.style.backgroundColor =
        current?.colors?.frame || current?.colors?.toolbar || ""
    }

    browserTheme.getCurrent().then(applyBrowserColors).catch(() => {})
    const listener = (info: { theme?: FirefoxTheme }) =>
      applyBrowserColors(info.theme)
    browserTheme.onUpdated?.addListener?.(listener)

    return () => {
      browserTheme.onUpdated?.removeListener?.(listener)
      document.body.style.backgroundColor = ""
    }
  }, [theme])

  if (theme === "light") return false
  if (theme === "system") return systemIsDark
  return true
}
