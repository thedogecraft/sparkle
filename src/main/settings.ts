import { app, BrowserWindow, ipcMain } from "electron"
import fs from "fs"
import fsp from "fs/promises"
import path from "path"
import log from "electron-log"
import {
  filterSettings,
  isExcludedSettingKey,
  type SettingsInitResult,
  type SettingsRecord,
} from "../types/settings"

export type { SettingsInitResult, SettingsRecord }

let cache: SettingsRecord | null = null
let writeQueue: Promise<void> = Promise.resolve()

export function getSettingsFilePath(): string {
  return path.join(app.getPath("userData"), "settings.json")
}

export function resetSettingsCache(): void {
  cache = null
}

export function flushSettingsWrites(): Promise<void> {
  return writeQueue
}

export function getSettings(): SettingsRecord {
  if (cache) return cache

  let settings: SettingsRecord = {}
  try {
    const raw = fs.readFileSync(getSettingsFilePath(), "utf8")
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      settings = filterSettings(parsed)
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      log.error("[settings] Failed to read settings.json:", err)
    }
  }

  cache = settings
  return settings
}

export function getSetting(key: string): string | undefined {
  return getSettings()[key]
}

function broadcastSettings(settings: SettingsRecord): void {
  if (typeof BrowserWindow?.getAllWindows !== "function") return
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send("settings:changed", { ...settings })
    }
  }
}

function persistSettings(settings: SettingsRecord): Promise<void> {
  const content = JSON.stringify(settings, null, 2) + "\n"
  const filePath = getSettingsFilePath()
  writeQueue = writeQueue
    .then(async () => {
      await fsp.mkdir(path.dirname(filePath), { recursive: true })
      await fsp.writeFile(filePath, content, "utf8")
      broadcastSettings(settings)
    })
    .catch((err) => {
      log.error("[settings] Failed to write settings.json:", err)
    })
  return writeQueue
}

export function setSetting(key: string, value: string): void {
  if (isExcludedSettingKey(key)) return
  const settings = getSettings()
  settings[key] = String(value)
  persistSettings(settings)
}

export function removeSetting(key: string): void {
  if (isExcludedSettingKey(key)) return
  const settings = getSettings()
  if (!(key in settings)) return
  delete settings[key]
  persistSettings(settings)
}

export function clearSettings(): void {
  const settings: SettingsRecord = {}
  cache = settings
  persistSettings(settings)
}

export function migrateFromLocalStorage(entries: Record<string, unknown>): SettingsInitResult {
  const current = getSettings()
  const incoming = filterSettings(entries)
  // settings.json is authoritative if the same key exists in both places.
  const merged: SettingsRecord = { ...incoming, ...current }
  cache = merged

  const fileExists = fs.existsSync(getSettingsFilePath())
  if (Object.keys(incoming).length > 0 || !fileExists) {
    persistSettings(merged)
  }

  return {
    settings: { ...merged },
    migratedKeys: Object.keys(incoming),
  }
}

export function setupSettingsHandlers(): void {
  ipcMain.on("settings:init", (event, entries: Record<string, unknown> = {}) => {
    event.returnValue = migrateFromLocalStorage(entries)
  })

  ipcMain.handle("settings:get", () => ({ ...getSettings() }))

  ipcMain.handle("settings:set", (_event, payload: { key: string; value: string }) => {
    if (!payload || typeof payload.key !== "string") return false
    setSetting(payload.key, String(payload.value))
    return true
  })

  ipcMain.handle("settings:remove", (_event, key: string) => {
    if (typeof key !== "string") return false
    removeSetting(key)
    return true
  })

  ipcMain.handle("settings:clear", () => {
    clearSettings()
    return true
  })
}

setupSettingsHandlers()
