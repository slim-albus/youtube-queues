import { useEffect, useState } from "react"
import { Check, Settings } from "lucide-react"

import "./style.css"

import { SettingsForm } from "./components/SettingsForm"
import {
  applyThemeClass,
  AppSettings,
  defaultSettings,
  getSettings,
  updateSettings
} from "./lib/settings"

function Options() {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [savedFlash, setSavedFlash] = useState(false)
  const [restored, setRestored] = useState(false)

  useEffect(() => {
    getSettings().then((items) => {
      setSettings(items)
      applyThemeClass(items.theme)
    })
  }, [])

  const handleChange = async (updates: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...updates }
      if (updates.theme !== undefined) applyThemeClass(updates.theme)
      return next
    })
    await updateSettings(updates)
    setSavedFlash(true)
    setTimeout(() => setSavedFlash(false), 1400)
  }

  const handleRestoreDefaults = async () => {
    setSettings(defaultSettings)
    applyThemeClass(defaultSettings.theme)
    await updateSettings(defaultSettings)
    setRestored(true)
    setSavedFlash(true)
    setTimeout(() => setRestored(false), 1800)
    setTimeout(() => setSavedFlash(false), 1400)
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-6 font-sans">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-6 pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <Settings
              className="text-brand"
              size={22}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h1 className="text-lg font-bold tracking-tight">
              YouTube Queues Settings
            </h1>
          </div>
          {savedFlash && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400">
              <Check size={12} strokeWidth={2.25} aria-hidden="true" />
              Saved
            </span>
          )}
        </div>

        <SettingsForm
          settings={settings}
          onChange={handleChange}
          onRestoreDefaults={handleRestoreDefaults}
          restored={restored}
          compact={false}
        />
      </div>
    </div>
  )
}

export default Options
