import { contextBridge, ipcRenderer } from "electron"
import { electronAPI } from "@electron-toolkit/preload"
import type { SettingsInitResult, SettingsRecord } from "../types/settings"

function readLocalStorageEntries(): Record<string, string> {
  const entries: Record<string, string> = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key === null) continue
      const value = localStorage.getItem(key)
      if (value !== null) entries[key] = value
    }
  } catch (error) {
    console.error("[settings] Failed to read localStorage:", error)
  }
  return entries
}

// One-time migration: hand the renderer's localStorage to the main process,
// which writes the allowed keys into settings.json before the renderer loads.
const initResult: SettingsInitResult =
  ipcRenderer.sendSync("settings:init", readLocalStorageEntries()) ?? {
    settings: {},
    migratedKeys: [],
  }

for (const key of initResult.migratedKeys) {
  try {
    localStorage.removeItem(key)
  } catch (error) {
    console.error("[settings] Failed to remove migrated key:", key, error)
  }
}

const api = {
  initialSettings: initResult.settings as SettingsRecord,
  setSetting: (key: string, value: string): Promise<boolean> =>
    ipcRenderer.invoke("settings:set", { key, value }),
  removeSetting: (key: string): Promise<boolean> => ipcRenderer.invoke("settings:remove", key),
  clearSettings: (): Promise<boolean> => ipcRenderer.invoke("settings:clear"),
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("electron", electronAPI)
    contextBridge.exposeInMainWorld("api", api)
  } catch (error) {
    console.error(error)
  }
} else {
  ;(window as any).electron = electronAPI
  ;(window as any).api = api
}
