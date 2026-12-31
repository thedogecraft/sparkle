import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import os from "os"
import path from "path"
import { promises as fsp } from "fs"
import { isExcludedSettingKey, filterSettings } from "../../types/settings"

vi.mock("electron-log", () => ({
  default: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
  log: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}))

const tempRoot = path.join(os.tmpdir(), `sparkle-settings-test-${Date.now()}`)

vi.mock("electron", () => ({
  app: { getPath: vi.fn(() => tempRoot) },
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  BrowserWindow: { getAllWindows: vi.fn(() => []) },
}))

const {
  flushSettingsWrites,
  getSettings,
  migrateFromLocalStorage,
  setSetting,
  removeSetting,
  clearSettings,
  resetSettingsCache,
  getSettingsFilePath,
} = await import("@main/settings")

beforeEach(async () => {
  await fsp.rm(tempRoot, { recursive: true, force: true })
  await fsp.mkdir(tempRoot, { recursive: true })
  resetSettingsCache()
})

afterEach(async () => {
  await flushSettingsWrites()
  await fsp.rm(tempRoot, { recursive: true, force: true })
})

describe("excluded setting keys", () => {
  it("excludes ph_ and seenSurvey_ keys", () => {
    expect(isExcludedSettingKey("ph_123_posthog")).toBe(true)
    expect(isExcludedSettingKey("ph_current_distinct_id")).toBe(true)
    expect(isExcludedSettingKey("seenSurvey_abc123")).toBe(true)
    expect(isExcludedSettingKey("some_seenSurvey_abc")).toBe(true)
    expect(isExcludedSettingKey("theme")).toBe(false)
    expect(isExcludedSettingKey("sparkle:user")).toBe(false)
  })

  it("filters excluded keys and non-string values", () => {
    expect(
      filterSettings({
        theme: "dark",
        ph_123_distinct_id: "user-1",
        seenSurvey_1: "true",
        count: 42,
      }),
    ).toEqual({ theme: "dark" })
  })
})

describe("settings.json migration and persistence", () => {
  it("ports localStorage entries into settings.json while excluding ph_ and seenSurvey_", async () => {
    const result = migrateFromLocalStorage({
      theme: "purple",
      "sparkle:user": "Ada",
      ph_abc_distinct_id: "anon-id",
      ph_abc_session_id: "session-id",
      seenSurvey_xyz: "true",
    })
    await flushSettingsWrites()

    expect(result.migratedKeys).toEqual(["theme", "sparkle:user"])
    const onDisk = JSON.parse(await fsp.readFile(getSettingsFilePath(), "utf8"))
    expect(onDisk).toEqual({ theme: "purple", "sparkle:user": "Ada" })
  })

  it("keeps existing settings.json values on conflict", async () => {
    migrateFromLocalStorage({ theme: "dark" })
    await flushSettingsWrites()

    const result = migrateFromLocalStorage({ theme: "light", sidebarCollapsed: "true" })
    await flushSettingsWrites()

    expect(result.settings).toEqual({ theme: "dark", sidebarCollapsed: "true" })
    expect(JSON.parse(await fsp.readFile(getSettingsFilePath(), "utf8"))).toEqual({
      theme: "dark",
      sidebarCollapsed: "true",
    })
  })

  it("persists set, remove, and clear operations in order", async () => {
    setSetting("theme", "oled")
    setSetting("sidebarCollapsed", "true")
    await flushSettingsWrites()
    expect(getSettings()).toEqual({ theme: "oled", sidebarCollapsed: "true" })

    removeSetting("sidebarCollapsed")
    await flushSettingsWrites()
    expect(JSON.parse(await fsp.readFile(getSettingsFilePath(), "utf8"))).toEqual({
      theme: "oled",
    })

    clearSettings()
    await flushSettingsWrites()
    expect(JSON.parse(await fsp.readFile(getSettingsFilePath(), "utf8"))).toEqual({})
  })

  it("never writes excluded keys to settings.json", async () => {
    setSetting("ph_123_distinct_id", "anon-id")
    setSetting("seenSurvey_1", "true")
    setSetting("theme", "light")
    await flushSettingsWrites()

    expect(JSON.parse(await fsp.readFile(getSettingsFilePath(), "utf8"))).toEqual({
      theme: "light",
    })
  })

  it("recovers from a corrupt settings.json", async () => {
    await fsp.writeFile(getSettingsFilePath(), "not valid json", "utf8")
    resetSettingsCache()

    expect(getSettings()).toEqual({})
  })
})
