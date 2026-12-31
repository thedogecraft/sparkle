import { isExcludedSettingKey, type SettingsRecord } from "../../../types/settings"

type SettingsListener = (settings: SettingsRecord) => void

let cache: SettingsRecord = { ...(window.api?.initialSettings ?? {}) }
const listeners = new Set<SettingsListener>()

function notify(): void {
  for (const listener of listeners) {
    listener({ ...cache })
  }
}

function logError(action: string, error: unknown): void {
  console.error(`[settings] Failed to ${action}:`, error)
}

// Drop-in replacement for localStorage backed by settings.json in the main process.
// Excluded keys (ph_*, seenSurvey_*) stay in the browser's localStorage for PostHog.
export const settings = {
  getItem(key: string): string | null {
    if (isExcludedSettingKey(key)) return localStorage.getItem(key)
    return Object.prototype.hasOwnProperty.call(cache, key) ? cache[key] : null
  },
  setItem(key: string, value: string): void {
    const next = String(value)
    if (isExcludedSettingKey(key)) {
      localStorage.setItem(key, next)
      return
    }
    cache[key] = next
    notify()
    window.api?.setSetting(key, next).catch((error) => logError("save setting", error))
  },
  removeItem(key: string): void {
    if (isExcludedSettingKey(key)) {
      localStorage.removeItem(key)
      return
    }
    if (!(key in cache)) return
    delete cache[key]
    notify()
    window.api?.removeSetting(key).catch((error) => logError("remove setting", error))
  },
  clear(): void {
    cache = {}
    notify()
    window.api?.clearSettings().catch((error) => logError("clear settings", error))
  },
  key(index: number): string | null {
    return Object.keys(cache)[index] ?? null
  },
  get length(): number {
    return Object.keys(cache).length
  },
  subscribe(listener: SettingsListener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  replaceAll(next: SettingsRecord): void {
    cache = { ...next }
    notify()
  },
}

window.electron?.ipcRenderer.on("settings:changed", (_event, next: SettingsRecord) => {
  if (next && typeof next === "object") settings.replaceAll(next)
})

export default settings
